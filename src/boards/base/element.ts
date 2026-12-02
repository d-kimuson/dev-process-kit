import { LitElement, html, nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { ContextMenuGroup, ContextMenuRequest } from '../../core/context-menu/types';
import type { DetailIntent } from '../../core/panel/model';
import type { BoundSettingsSection, ViewApi } from '../../core/shell/contracts';
import type {
  ActionInput,
  ActionTarget,
  BatchDispatchOutcome,
  CommentTargetOption,
  DispatchOutcome,
  DraftAction,
  ViewDefinition,
} from '../../core/types';
import type { ViewportAlign, ViewportBox, ViewportController, ViewState } from './viewport';

import { CommentPopoverController, reviewCommentMenuGroup } from '../../components/comment-composer/controller';
import { defineDialogPanel, type DpkDialogPanel } from '../../components/dialog-panel/index';
import { defineTagFilter } from '../../components/tag-filter/index';
import { defineTooltip } from '../../components/tooltip/index';
import { COMMENT_ACTION } from '../../core/action';
import { toTagMatch } from '../../core/board-model';
import { contextMenuMessages } from '../../core/context-menu/messages';
import { DraftController } from '../../core/controller';
import { diagramBoardDefinition, type DiagramBoardState } from '../../core/diagram-board';
import { settingsRootOf } from '../../core/element';
import { elementActionsFor, type ComponentSnapshot, type ElementActionResult } from '../../core/element-actions';
import { type Locale } from '../../core/i18n';
import { inSidePanel } from '../../core/layouts/panel/index';
import { LocaleController } from '../../core/locale-controller';
import { pageHostOf, pageNameOf } from '../../core/page/host';
import { resolvePageTarget } from '../../core/page/page-target';
import {
  panelHostOf,
  type PanelDetail,
  type PanelHost,
  type PanelSectionHandle,
  type PanelSectionSpec,
} from '../../core/panel/host';
import { defaultStorageKey } from '../../core/persistence';
import { createViewApi, snapshotOf, type ViewFacadeSource } from '../../core/shell/api';
import { requestDraftSync } from '../../core/sync/request';
import { toTarget } from '../../core/target';
import { watchShortenedLabels } from '../../core/tooltip/watch';
import { observeJsonChild } from '../../lib/dom/base-data';
import {
  applyPositionOverrides,
  fixedLayout,
  layeredLayout,
  type LayoutEdgeSpec,
  type LayoutNodeSpec,
  type LayoutOptions,
  type LayoutPoint,
  type LayoutResult,
  type PlacedNode,
} from '../../lib/layout/layered';
import { defineDetailFields, type CanvasDetail } from './detail-fields';
import { beginGroupDrag, beginNodeDrag, IDLE_DRAG, updateDrag, type DragGesture } from './drag-gesture';
import { diagramMessages, type DiagramMessages } from './messages';
import {
  classNames,
  EMPTY_REACH,
  EMPTY_TAG_STATE,
  stateOf,
  tagCounts,
  tagStateMatches,
  type DiagramData,
  type DiagramEdgeInput,
  type DiagramNodeInput,
  type DiagramSelection,
  type ElementActionRequest,
  type ElementState,
  type GraphSelection,
  type Reach,
  type SelectionRef,
  type TagState,
} from './model';
import { PositionController } from './position-controller';
import { chromeStyles, diagramStyles } from './styles';

export type DiagramViewport = Pick<
  ViewportController,
  'apply' | 'fit' | 'fitTo' | 'fitWidth' | 'reset' | 'zoom' | 'view'
>;

/** `full` draws the board's shell; `none` draws only the figure, for a diagram embedded in prose. */
export type BoardChrome = 'full' | 'none';

const CHROME_CONVERTER = {
  fromAttribute: (value: string | null): BoardChrome => (value === 'none' ? 'none' : 'full'),
  toAttribute: (value: BoardChrome): string => value,
};

/** Space a chrome-less figure keeps around its drawn bounds; its panel adds the rest. */
export const CHROMELESS_FIGURE_PADDING = 12;

/** The pipeline carries every template's payload shape alike, so this narrows by checking, never by asserting. */
export const isActionPayload = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

export abstract class BoardChromeBase<D, S extends SelectionRef = GraphSelection> extends LitElement {
  static override styles: CSSResultGroup = chromeStyles;
  static override properties = {
    data: { attribute: false },
    id: { type: String, reflect: true },
    heading: { type: String },
    chrome: { type: String, reflect: true, converter: CHROME_CONVERTER },
  };

  /** Set as a property; the JSON child is the HTML-side path. */
  declare data: D | null;
  /**
   * The board's name: the page switcher and the review list read it, and it is
   * the accessible name of a chromeless figure. The board draws no title of
   * its own, so nothing here appears in its control row.
   */
  declare heading: string | null;
  declare chrome: BoardChrome;

  #authored: D | null = null;
  #items: D | null = null;
  #elementActions: readonly DraftAction[] = [];
  #elementResults: readonly ElementActionResult[] = [];
  #dataError: string | null = null;
  #tags: TagState = EMPTY_TAG_STATE;
  #selection: S | null = null;
  #panelHost: PanelHost | null = null;
  #withdrawDetail: (() => void) | null = null;
  readonly #sections = new Map<string, PanelSectionHandle>();
  #stopJsonChild: (() => void) | null = null;
  /** Releases the label tooltips this board listens for; see `watchShortenedLabels`. */
  #stopLabels: (() => void) | null = null;
  #targetSignature = '';
  readonly #commentPopover = new CommentPopoverController(this);
  readonly #i18n = new LocaleController(this, () => {
    this.#targetSignature = '';
  });
  /** Forwards to the page when hosted (`board !== null`); owns real persistence standalone. */
  #boardController: DraftController<DiagramBoardState> | null = null;
  #boardApi: ViewApi<DiagramBoardState> | null = null;

  constructor() {
    super();
    this.id = this.getAttribute('id') ?? '';
    this.data = null;
    this.heading = null;
    this.chrome = CHROME_CONVERTER.fromAttribute(this.getAttribute('chrome'));
  }

  override connectedCallback(): void {
    // The shell is made of these; a page that registers only this element still gets them.
    defineDialogPanel();
    defineTagFilter();
    defineTooltip();
    super.connectedCallback();
    this.#targetSignature = '';
    this.#stopLabels?.();
    this.#stopLabels = watchShortenedLabels(this);
    this.requestUpdate();
    this.#stopJsonChild = observeJsonChild(
      this,
      (input) => this.parseData(input),
      (result) => {
        if (result.ok) this.#applyData(result.value);
        else this.#failData(result.error);
      },
    );
    // A board's children are its own; an enclosing page's provider scan must
    // not also treat this element as a flat, directly-owned component.
    if (this.board !== null) this.#ensureBoardController();
    this.#boardController?.reopen();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopLabels?.();
    this.#stopLabels = null;
    this.#stopJsonChild?.();
    this.#stopJsonChild = null;
    this.#withdrawDetail?.();
    this.#withdrawDetail = null;
    this.#withdrawSections();
    this.#panelHost = null;
    // A shared draft's session ends with the element, unless it was only moved.
    queueMicrotask(() => {
      if (!this.isConnected) this.#boardController?.close();
    });
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('data') && this.data !== null) this.#applyData(this.data);
  }

  protected override updated(): void {
    this.#syncTargets();
    this.#commentPopover.sync(this.renderRoot.querySelector<HTMLElement>('.comment-pop'));
    this.#syncPanel();
  }

  /** The owner may upgrade after the board, so the panel is looked up on every render. */
  #syncPanel(): void {
    const sections = this.panelSections();
    const host = this.providesPanelDetail || sections.length > 0 ? panelHostOf(this) : null;
    if (host !== this.#panelHost) {
      this.#withdrawDetail?.();
      this.#withdrawSections();
      this.#panelHost = host;
      this.#withdrawDetail = host !== null && this.providesPanelDetail ? host.provideDetail(this) : null;
      if (host !== null) this.#syncSections(host, sections);
      if (host !== null && this.providesPanelDetail && this.#selection !== null)
        host.showDetail(this, this.#detailOf(this.#selection), 'select');
      return;
    }
    if (host === null) return;
    this.#syncSections(host, sections);
    if (this.providesPanelDetail) host.showDetail(this, this.#detailOf(this.#selection), 'refresh');
  }

  #syncSections(host: PanelHost, sections: readonly PanelSectionSpec[]): void {
    const names = sections.map((section) => section.name);
    const current = [...this.#sections.keys()];
    if (names.length === current.length && names.every((name, index) => name === current[index])) {
      for (const section of sections) this.#sections.get(section.name)?.update(section);
      if (sections.length > 0) host.invalidate(this);
      return;
    }
    this.#withdrawSections();
    for (const section of sections) this.#sections.set(section.name, host.addSection(this, section));
  }

  #withdrawSections(): void {
    for (const handle of this.#sections.values()) handle.withdraw();
    this.#sections.clear();
  }

  #detailOf(selection: S | null): PanelDetail | null {
    return selection === null ? null : this.panelDetail(selection);
  }

  #syncTargets(): void {
    const signature = JSON.stringify([this.commentTargets, this.#elementResults]);
    if (signature !== this.#targetSignature) {
      this.#targetSignature = signature;
      this.dispatchEvent(new CustomEvent('dpk-comment-targets-change', { bubbles: true, composed: true }));
    }
  }

  /** Full-data targets: filtering or folding the view never makes a comment stale. */
  get commentTargets(): readonly CommentTargetOption[] {
    if (!this.id || this.#dataError !== null) return [];
    // A board the author named is told apart by that name; only an unnamed one
    // needs its id beside the kind of board it is.
    const group = this.heading ?? `${this.defaultHeading()} · ${this.id}`;
    return this.commentItems().map((item) => ({ ...item, group }));
  }

  protected commentItems(): readonly CommentTargetOption[] {
    return [];
  }

  /**
   * Falls back to `board`, then the tag name: an id-less diagram-as-board would
   * otherwise produce an empty segment that `providerOf` rejects as not a
   * component reference at all.
   */
  #providerId(): string {
    return this.id !== '' ? this.id : (this.board ?? this.tagName.toLowerCase());
  }

  protected commentRef(kind: string, ...ids: readonly string[]): string {
    return `element:${[this.#providerId(), kind, ...ids].map((id) => encodeURIComponent(id)).join('/')}`;
  }

  get elementActions(): readonly DraftAction[] {
    return this.#elementActions;
  }

  set elementActions(actions: readonly DraftAction[]) {
    this.#elementActions = actions;
    this.#replay();
  }

  get elementActionResults(): readonly ElementActionResult[] {
    return this.#elementResults;
  }

  /** `null` outside a `<dpk-page>`. */
  get board(): string | null {
    return pageNameOf(this);
  }

  /** The page's `BoardLayout.template`; override for a stable name. */
  protected boardName(): string {
    const tag = this.tagName.toLowerCase();
    return tag.startsWith('dpk-board-') ? tag.slice('dpk-board-'.length) : tag;
  }

  protected boardLabel(): string {
    return this.heading ?? this.defaultHeading();
  }

  protected boardAddable(): boolean {
    return false;
  }

  /** Read fresh: a page reads this directly, so it must carry the current targets and results. */
  get definition(): ViewDefinition<DiagramBoardState> {
    return diagramBoardDefinition({
      name: this.boardName(),
      label: this.boardLabel(),
      addable: this.boardAddable(),
      commentTargets: () => this.commentTargets,
      elementActionResults: () => this.elementActionResults,
    });
  }

  get controller(): DraftController<DiagramBoardState> {
    return this.#ensureBoardController();
  }

  /** `null` before its controller exists. */
  get componentSnapshot(): ComponentSnapshot | null {
    return this.#boardController?.componentSnapshot ?? null;
  }

  get api(): ViewApi<DiagramBoardState> {
    this.#boardApi ??= createViewApi(this.#boardFacadeSource(), this);
    return this.#boardApi;
  }

  #ensureBoardController(): DraftController<DiagramBoardState> {
    if (this.#boardController) return this.#boardController;
    const hosted = this.board !== null;
    // Bare: the definition is captured once, so freshness comes from
    // `setComponentSnapshot` below instead.
    const definition = diagramBoardDefinition({
      name: this.boardName(),
      label: this.boardLabel(),
      addable: this.boardAddable(),
    });
    // On its own, a board asks once whether a host shares its draft.
    const sync = hosted
      ? undefined
      : requestDraftSync(this, { storageKey: defaultStorageKey(definition.name), template: definition.name });
    const controller = new DraftController<DiagramBoardState>(
      hosted
        ? { definition, base: {}, storage: null }
        : sync === undefined
          ? { definition, base: {} }
          : { definition, base: {}, sync },
    );
    this.#boardController = controller;
    if (hosted) this.dataset['template'] = definition.name;
    controller.subscribe(() => this.#onBoardChange());
    this.#onBoardChange();
    return controller;
  }

  #onBoardChange(): void {
    const controller = this.#boardController;
    if (!controller) return;
    const provider = this.#providerId();
    this.elementActions = elementActionsFor(controller.actions, provider);
    controller.setComponentSnapshot({
      targets: this.commentTargets,
      providers: [{ id: provider, results: this.elementActionResults }],
    });
  }

  #boardFacadeSource(): ViewFacadeSource<DiagramBoardState> {
    const controller = (): DraftController<DiagramBoardState> => this.#ensureBoardController();
    const source: ViewFacadeSource<DiagramBoardState> = {
      definition: this.definition,
      controller,
      derivation: () => controller().derivation,
      ready: Promise.resolve(),
      navigation: () => ({}),
      issues: () => controller().lastIssues,
      dispatch: (input) => this.#dispatchBoard(input),
      dispatchBatch: (inputs) => this.#dispatchBoardBatch(inputs),
      subscribe: (listener) => controller().subscribe(() => listener(snapshotOf(source))),
      editComment: (id, body) => controller().editComment(id, body),
      removeAction: (id) => controller().removeAction(id),
      clearActions: () => controller().clearActions(),
      navigate: () => {},
      hashFor: () => '',
      // No page-level "request a comment on this" picker reaches a diagram
      // board directly; its own contextual composer covers that.
      requestComment: () => {},
    };
    return source;
  }

  #toPageInput(input: ActionInput): ActionInput {
    const controller = this.#ensureBoardController();
    const fallbackType = controller.descriptorFor(input.type)?.targetType ?? 'element';
    const resolved = toTarget(input.target, fallbackType);
    const board = this.board;
    if (board === null) return { ...input, target: resolved };
    const boards = pageHostOf(this)?.pageNames() ?? new Set<string>();
    return { ...input, target: resolvePageTarget(resolved, board, boards) };
  }

  #dispatchBoard(input: ActionInput): DispatchOutcome {
    const host = this.board !== null ? pageHostOf(this) : null;
    if (host === null) return this.#ensureBoardController().dispatch(input);
    return host.dispatch(this.#toPageInput(input));
  }

  #dispatchBoardBatch(inputs: readonly ActionInput[]): BatchDispatchOutcome {
    const host = this.board !== null ? pageHostOf(this) : null;
    if (host === null) return this.#ensureBoardController().dispatchBatch(inputs);
    return host.dispatchBatch(inputs.map((input) => this.#toPageInput(input)));
  }

  /**
   * Pure: the result depends only on the arguments. Elements that accept no
   * actions report every one as unsupported.
   */
  protected reduceElementActions(
    data: D,
    actions: readonly DraftAction[],
  ): { readonly data: D; readonly results: readonly ElementActionResult[] } {
    return {
      data,
      results: actions.map((action) => ({ id: action.id, title: action.type, stale: 'unsupported-action-type' })),
    };
  }

  /**
   * `true` once accepted, with the action already replayed into `items()`; a
   * standalone board records it on its own draft directly.
   */
  protected dispatchElementAction(
    type: string,
    element: readonly [kind: string, ...ids: string[]],
    payload: Readonly<Record<string, unknown>>,
  ): boolean {
    const target = this.commentRef(...element);
    if (this.board !== null) return this.#dispatchBoard({ type, target, payload }).ok;
    const event = new CustomEvent('dpk-element-action', {
      detail: { type, target, payload },
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    this.dispatchEvent(event);
    return event.defaultPrevented;
  }

  /**
   * On a page, one batch, so undo takes the whole act back in one step; inside
   * an enclosing view they go one event at a time.
   */
  protected dispatchElementActions(actions: readonly ElementActionRequest[]): boolean {
    if (this.board === null)
      return actions.every((action) => this.dispatchElementAction(action.type, action.element, action.payload));
    if (actions.length === 0) return true;
    return this.#dispatchBoardBatch(
      actions.map((action) => ({
        type: action.type,
        target: this.commentRef(...action.element),
        payload: action.payload,
      })),
    ).ok;
  }

  get selection(): S | null {
    return this.#selection;
  }

  select(selection: S | null): void {
    this.#select(selection, 'select');
  }

  protected openSelection(selection: S): void {
    this.#select(selection, 'open');
  }

  protected get providesPanelDetail(): boolean {
    return false;
  }

  protected panelDetail(_selection: S): PanelDetail | null {
    return null;
  }

  protected panelSections(): readonly PanelSectionSpec[] {
    return [];
  }

  /**
   * The settings sections this board adds to the page's settings, bound to the
   * board's current data. `<dpk-app>` reads them structurally from its page's
   * content, the same way it reads a template's; a board has no separate
   * render context, so a section closes over this board's own state.
   */
  get settingsSections(): readonly BoundSettingsSection[] {
    return this.renderSettingsSections();
  }

  /** The sections of {@link settingsSections}; a subclass returns its own, in reading order. */
  protected renderSettingsSections(): readonly BoundSettingsSection[] {
    return [];
  }

  /**
   * Opens the page's settings on one of this board's sections (or the kit's
   * first section). A board has no chrome of its own: the element that owns
   * the page — the `<dpk-app>`, or the page root it renders in — shows them.
   */
  openSettings(sectionId?: string): void {
    settingsRootOf(this)?.openSettings(sectionId);
  }

  protected showPanelSection(name: string): void {
    const section = this.#sections.get(name);
    if (section !== undefined && this.#panelHost?.isOpen === true) this.#panelHost.open(section.name);
  }

  get tagFilter(): TagState {
    return this.#tags;
  }

  set tagFilter(state: TagState) {
    this.#tags = { active: state.active, match: toTagMatch(state.match) };
    this.requestUpdate();
  }

  get dataError(): string | null {
    return this.#dataError;
  }

  protected closeComposer(): void {
    this.#commentPopover.close();
  }

  /**
   * The one path into the composer: the right-click item and a card's hover
   * button both land here, anchored on `[data-dpk-target="<ref>"]`. An unlisted
   * ref still opens over its anchor.
   */
  openComment(ref: string): void {
    const label = this.commentTargets.find((target) => target.value === ref)?.label;
    this.#openCommentPopover(ref, label ?? ref);
  }

  protected get locale(): Locale {
    return this.#i18n.locale;
  }

  protected get chromeMessages(): DiagramMessages {
    return diagramMessages(this.#i18n.locale);
  }

  protected abstract parseData(input: unknown): D;

  protected abstract emptyData(): D;

  /** Lives in the top layer beside its element, so selecting never resizes the body. */
  protected renderSelection(): TemplateResult | typeof nothing {
    return this.#commentPopover.render({
      locale: this.#i18n.locale,
      errorMessage: this.chromeMessages.sendFailed,
      submit: (target, body, quote) => this.#submitComment(target, body, quote),
    });
  }

  /** A subclass that adds its own groups (e.g. "Reset positions") merges them into this one. */
  getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null {
    const group = reviewCommentMenuGroup(
      request.target,
      this.commentTargets,
      contextMenuMessages(this.locale),
      (ref, label, quote) => this.#openCommentPopover(ref, label, quote),
      request.quote ?? null,
    );
    return group === null ? null : [group];
  }

  /**
   * "Review comment" for any target this board lists in `commentItems()`,
   * with or without an `id`: a board that is a page's content has none, so
   * `commentTargets` is empty, yet its composer submits through the page.
   */
  protected ownReviewCommentGroup(target: ActionTarget | null, quote: string | null = null): ContextMenuGroup | null {
    return reviewCommentMenuGroup(
      target,
      this.commentItems(),
      contextMenuMessages(this.locale),
      (ref, label, words) => this.#openCommentPopover(ref, label, words),
      quote,
    );
  }

  /** Anchors the composer on the rendered element that carries `ref`; see {@link openComment}. */
  #openCommentPopover(ref: string, label: string, quote?: string): void {
    const anchor = this.renderRoot.querySelector<Element>(`[data-dpk-target="${CSS.escape(ref)}"]`);
    if (anchor === null) return;
    this.#commentPopover.open(ref, anchor, label, quote === undefined ? {} : { quote });
  }

  /** The shell's grill reaches into this shadow root to place a badge per `data-grill-questions` reference. */
  protected questionsOf(item: { readonly questions?: string | null }): string | typeof nothing {
    const value = item.questions?.trim();
    return value === undefined || value === '' ? nothing : value;
  }

  protected tagItems(): readonly (readonly string[])[] {
    return [];
  }

  protected isEmpty(): boolean {
    return false;
  }

  protected shellClass(): string {
    return '';
  }

  /** `chrome="none"` on an embedded board; a board that is a page's content is that page. */
  protected get chromeless(): boolean {
    return this.chrome === 'none' && this.board === null;
  }

  /**
   * A full board keeps a canvas margin to pan in; a static figure only needs a
   * small one, since its panel's fit adds its own. A board whose frames need
   * more room keeps its own value (the ER diagram's does).
   */
  protected figurePadding(full: number): number {
    return this.chromeless ? Math.min(full, CHROMELESS_FIGURE_PADDING) : full;
  }

  /**
   * A full-page board frame already fills the page, so neither affordance makes
   * sense. Every subclass passes this through as `maximizable`/`resizable`.
   */
  protected get frameControls(): boolean {
    return this.board === null && !this.chromeless;
  }

  protected defaultHeading(): string {
    return '';
  }

  protected emptyMessage(): string {
    return this.chromeMessages.noMatches;
  }

  /** Component-specific toolbar controls, at the row's right end. */
  protected renderToolbarActions(): TemplateResult | typeof nothing {
    return nothing;
  }

  protected items(): D {
    return this.#items ?? this.emptyData();
  }

  protected authoredItems(): D {
    return this.#authored ?? this.emptyData();
  }

  /**
   * `<div slot="toolbar">`: the board's one control row — the tag chips on the
   * left, its own controls at the right — followed by `below`,
   * anything a canvas element draws above its body entirely (the sequence
   * diagram's participant rail, which has to line up with the canvas).
   *
   * A board draws no title row: the reader sees which diagram it is, and the
   * board's `heading` names it where a name is needed (the page switcher, the
   * review list, a figure's accessible name). A row with nothing in it is not
   * drawn at all.
   */
  protected renderToolbar(below: TemplateResult | typeof nothing = nothing): TemplateResult | typeof nothing {
    const row = this.chromeless ? nothing : this.#renderToolbarRow();
    if (row === nothing && below === nothing) return nothing;
    return html`<div slot="toolbar" class="diagram-toolbar-rows">${row}${below}</div>`;
  }

  #renderToolbarRow(): TemplateResult | typeof nothing {
    const tags = tagCounts(this.tagItems());
    const actions = this.renderToolbarActions();
    if (tags.length === 0 && actions === nothing) return nothing;
    return html`<div class="diagram-toolbar">
      ${
        tags.length === 0
          ? nothing
          : html`<dpk-tag-filter
              bare
              .tags=${tags}
              .active=${this.#tags.active}
              .match=${this.#tags.match}
              @dpk-tag-filter-change=${(event: CustomEvent<TagState>) => {
                event.stopPropagation();
                this.#tags = { active: event.detail.active, match: event.detail.match };
                this.requestUpdate();
              }}
            ></dpk-tag-filter>`
      }
      <div class="diagram-toolbar-actions">${actions}</div>
    </div>`;
  }

  /** What the panel is labelled by: only a figure keeps its name drawn; a board draws no title. */
  protected panelHeading(): string | typeof nothing {
    return this.chromeless ? this.boardLabel() : nothing;
  }

  protected panelChrome(): BoardChrome | typeof nothing {
    return this.chromeless ? 'none' : nothing;
  }

  #applyData(items: D): void {
    this.#dataError = null;
    this.#authored = items;
    this.#replay();
  }

  #replay(): void {
    if (this.#dataError !== null) {
      // Nothing to replay onto: data that could not be read has none of the actions' elements.
      this.#elementResults = this.#elementActions.map((action) => ({
        id: action.id,
        title: action.type,
        stale: 'target-missing',
      }));
      this.requestUpdate();
      return;
    }
    // No data block is empty, not broken: what the reader adds replays onto it.
    const replayed = this.reduceElementActions(this.authoredItems(), this.#elementActions);
    this.#items = replayed.data;
    this.#elementResults = replayed.results;
    if (this.#selection !== null) {
      const exists = this.hasSelection(this.#selection);
      if (!exists) {
        this.#selection = null;
        this.#panelHost?.showDetail(this, null, 'select');
      }
    }
    this.requestUpdate();
  }

  /**
   * A board owns its draft; an embedded diagram asks its enclosing template,
   * which cancels the event once it has saved. `true` once accepted.
   */
  #submitComment(target: string, body: string, quote?: string): boolean {
    return this.board !== null
      ? this.#dispatchBoard({
          type: COMMENT_ACTION,
          target,
          payload: quote === undefined ? { body } : { body, quote },
        }).ok
      : !this.dispatchEvent(
          new CustomEvent('dpk-comment-submit', {
            detail: quote === undefined ? { target, body } : { target, body, quote },
            bubbles: true,
            composed: true,
            cancelable: true,
          }),
        );
  }

  #failData(error: string): void {
    this.#dataError = error;
    this.#authored = null;
    this.#items = null;
    this.#replay();
    console.error('[dev-process-kit] invalid element data:', error);
    this.requestUpdate();
  }

  protected hasSelection(_selection: S): boolean {
    return true;
  }

  #select(selection: S | null, intent: DetailIntent): void {
    const same =
      selection === null
        ? this.#selection === null
        : this.#selection !== null && this.#selection.kind === selection.kind && this.#selection.id === selection.id;
    if (same && intent !== 'open') return;
    if (this.#panelHost === null) this.#syncPanel();
    this.#selection = selection;
    this.#panelHost?.showDetail(this, this.#detailOf(selection), intent);
    if (same) return;
    this.dispatchEvent(new CustomEvent('dpk-diagram-select', { detail: { selection }, bubbles: true, composed: true }));
    this.requestUpdate();
  }

  protected refreshContent(): void {}

  protected prepareRender(): void {
    this.refreshContent();
  }
}

/** A pan/zoom canvas on top of `BoardChromeBase`, for content that is rows, not nodes. */
export abstract class BoardCanvasChromeElement<D, S extends SelectionRef = GraphSelection> extends BoardChromeBase<
  D,
  S
> {
  static override styles: CSSResultGroup = diagramStyles;

  #lastLayoutVersion = -1;
  #lastFocusKey: string | null = null;

  constructor() {
    super();
    // Capture: before the panel, which restores on an Escape nobody used.
    this.addEventListener('keydown', this.#holdEscape, { capture: true });
  }

  protected override updated(): void {
    super.updated();
    void this.#syncViewport();
  }

  /**
   * Opens the view once per layout; the box is measured after render, since
   * some content is sized by the browser.
   */
  async #syncViewport(): Promise<void> {
    const viewport = this.#viewportElement();
    if (!viewport) return;
    const size = this.contentSize();
    viewport.contentWidth = size?.width ?? 0;
    viewport.contentHeight = size?.height ?? 0;
    // A figure has no view of its own: its panel sizes itself to the content.
    if (this.chromeless) return;
    await viewport.updateComplete;
    if (size === null) return;
    const version = this.layoutVersion();
    if (version !== this.#lastLayoutVersion) {
      this.#lastLayoutVersion = version;
      this.initialView();
    }
    const focus = this.focusBounds();
    const focusKey = this.focusKey();
    if (focusKey !== this.#lastFocusKey) {
      this.#lastFocusKey = focusKey;
      if (focus !== null) this.viewport?.fitTo(focus);
      else this.fitViewport();
    }
  }

  #viewportElement(): DpkDialogPanel | null {
    return this.renderRoot.querySelector<DpkDialogPanel>('dpk-dialog-panel');
  }

  resetView(): void {
    this.fitViewport();
  }

  /**
   * A chrome-less figure is already fitted and has no view to move.
   * `findMethodProvider` skips a provider whose `<method>Enabled` is `false`.
   */
  get resetViewEnabled(): boolean {
    return !this.chromeless;
  }

  /**
   * Escape clears a selection first; only with none does a maximized shell
   * restore. A chrome-less figure's focus sits on the node, so clearing has to
   * start here. An Escape inside the side panel is the panel's.
   */
  readonly #holdEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || this.selection === null || inSidePanel(event)) return;
    event.preventDefault();
    if (this.chromeless) this.select(null);
  };

  protected override panelDetail(selection: S): PanelDetail | null {
    const detail = this.detailFields(selection);
    if (detail === null) return null;
    defineDetailFields();
    const ref = this.commentRef(selection.kind, selection.id);
    return {
      key: ref,
      kind: detail.kind,
      title: selection.id,
      render: () => html`<dpk-internal-base-detail-fields .detail=${detail}></dpk-internal-base-detail-fields>`,
      focus: () =>
        this.renderRoot
          .querySelector<HTMLElement>(`[data-dpk-target="${CSS.escape(ref)}"]`)
          ?.focus({ preventScroll: true }),
      comment: () => this.openComment(ref),
    };
  }

  /** Implementing it turns on `providesPanelDetail`. */
  protected detailFields(_selection: S): CanvasDetail | null {
    return null;
  }

  protected abstract renderCanvas(): TemplateResult;

  /** `null` when there is nothing to lay out. */
  protected abstract contentSize(): { readonly width: number; readonly height: number } | null;

  /** Changes when the content should be re-fitted (a new layout, a filter). */
  protected layoutVersion(): number {
    return 0;
  }

  /**
   * Whether the canvas scrolls its content instead of panning and zooming it:
   * a diagram read as a document figure, at 100% and at its own place, rather
   * than a surface the reader moves around. A chrome-less figure scales its
   * whole content into the page's flow instead, so this only applies to a
   * board's own shell. Other boards still pan and zoom.
   */
  protected get scrollCanvas(): boolean {
    return false;
  }

  protected fitViewport(): void {
    if (this.chromeless) {
      this.viewport?.fit();
      return;
    }
    if (this.fitMode() === 'width') this.viewport?.fitWidth();
    else this.viewport?.fit();
  }

  protected fitMode(): 'all' | 'width' {
    return 'all';
  }

  /** 100%, so the reader sees real size; fitting stays available through the zoom control. */
  protected initialView(): void {
    this.viewport?.reset();
  }

  protected viewAlign(): ViewportAlign {
    return 'center';
  }

  /** A sub-region to pan/zoom to instead of the usual view; `null` falls back to {@link fitViewport}. */
  protected focusBounds(): ViewportBox | null {
    return null;
  }

  /**
   * Defaults to the box, but a box derived from measured geometry must key on
   * the selection: a re-measured nudge would re-open the view, remeasure, and
   * loop forever between a slightly different zoom and size.
   */
  protected focusKey(): string | null {
    const focus = this.focusBounds();
    return focus === null ? null : JSON.stringify(focus);
  }

  protected onViewChange(_view: ViewState): void {}

  /**
   * A view fitted to the old canvas shape can leave content clipped or tiny in
   * the new one; a diagram that opens fitted should re-fit here.
   */
  protected onMaximizeChange(_maximized: boolean): void {}

  protected override isEmpty(): boolean {
    return this.contentSize() === null;
  }

  protected renderLegend(): TemplateResult | typeof nothing {
    return nothing;
  }

  protected renderAboveCanvas(): TemplateResult | typeof nothing {
    return nothing;
  }

  protected renderControls(): TemplateResult | typeof nothing {
    return nothing;
  }

  protected get viewport(): DiagramViewport | null {
    const element = this.#viewportElement();
    if (element === null) return null;
    return {
      apply: () => element.apply(),
      fit: () => element.fit(),
      fitTo: (box) => element.fitTo(box),
      fitWidth: () => element.fitWidth(),
      reset: (corner) => element.reset(corner),
      zoom: (factor) => element.zoom(factor),
      view: () => element.view,
    };
  }

  protected elementClass(state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string {
    return classNames(
      ...extra,
      state.selected && 'is-selected',
      state.related && 'is-related',
      state.dimmed && 'is-dimmed',
    );
  }

  protected override render(): TemplateResult {
    this.prepareRender();
    const m = this.chromeMessages;
    const controls = this.renderControls();
    const legend = this.renderLegend();
    return html`
      <dpk-dialog-panel
        class=${classNames('diagram', this.shellClass())}
        chrome=${this.panelChrome()}
        header="none"
        flush
        ?maximizable=${this.frameControls}
        ?resizable=${this.frameControls}
        canvas
        ?scrolling=${this.scrollCanvas && !this.chromeless}
        initial="none"
        fit-mode=${this.fitMode()}
        align=${this.viewAlign()}
        label=${this.scrollCanvas && !this.chromeless ? m.canvasScroll : m.canvas}
        heading=${this.panelHeading()}
        @dpk-maximize-change=${(event: CustomEvent<{ readonly maximized: boolean }>) => {
          this.closeComposer();
          this.onMaximizeChange(event.detail.maximized);
        }}
        @dpk-canvas-change=${(event: CustomEvent<{ readonly view: ViewState }>) => {
          event.stopPropagation();
          const { view } = event.detail;
          this.dispatchEvent(new CustomEvent('dpk-diagram-view', { detail: { view }, bubbles: true, composed: true }));
          this.onViewChange(view);
        }}
        @dpk-canvas-dismiss=${(event: Event) => {
          event.stopPropagation();
          if (this.selection === null) return;
          event.preventDefault();
          this.select(null);
        }}
      >
        ${this.renderToolbar(this.renderAboveCanvas())}
        <div class="diagram-world">${this.renderCanvas()}</div>
        ${this.chromeless || controls === nothing ? nothing : html`<div slot="controls">${controls}</div>`}
        <div slot="overlay" class="diagram-overlay">
          ${this.isEmpty() ? html`<p class="diagram-empty">${this.emptyMessage()}</p>` : nothing}
          ${
            this.dataError === null
              ? nothing
              : html`<p class="diagram-notice" role="alert">${m.dataError}<br />${this.dataError}</p>`
          }
          ${this.chromeless ? nothing : legend}
        </div>
        ${
          this.chromeless && legend !== nothing
            ? html`<div slot="footer" class="diagram-legend-flow">${legend}</div>`
            : nothing
        }
      </dpk-dialog-panel>
      ${this.renderSelection()}
    `;
  }
}

/** Screen pixels a press on a node may wander before it counts as a drag instead of a click. */
const DRAG_THRESHOLD_PX = 4;

/** Shared empty set for `draggedNodeIds()`'s idle case, so it never allocates one just to say "none". */
const EMPTY_IDS: ReadonlySet<string> = new Set();

/** A press on one of these, other than the node root itself, never starts a drag. */
const NODE_INTERACTIVE_SELECTOR = 'button,[role="button"],a,input,textarea,select';

export abstract class BoardCanvasElement<D extends DiagramData> extends BoardCanvasChromeElement<D, GraphSelection> {
  #placement: LayoutResult | null = null;
  #placementSignature = '';
  /** `#placement` with the reader's dragged positions merged in. */
  #appliedPlacement: LayoutResult | null = null;
  /** What the view opens on: the nodes and links shown, not their measured sizes. */
  #viewSignature = '';
  #viewVersion = 0;
  #relations: Reach = EMPTY_REACH;
  readonly #positions = new PositionController(this, { host: () => this, diagram: () => this.id });
  /** `idle` is the only state in which a new gesture may begin. */
  #drag: DragGesture = IDLE_DRAG;
  /** Set after a drag's release, so the node's own `@click` can swallow the ghost click. */
  #dragConsumeClick = false;

  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    return [
      ...items.nodes.map((node) => ({ value: this.commentRef('node', node.id), label: node.id })),
      ...items.edges.map((edge) => ({
        value: this.commentRef('edge', edge.id),
        label: `${edge.from} → ${edge.to} (${edge.id})`,
      })),
    ];
  }

  get visible(): { readonly nodes: D['nodes']; readonly edges: D['edges'] } {
    const visible = this.filtered();
    return { nodes: visible.nodes, edges: visible.edges };
  }

  get layout(): LayoutResult | null {
    return this.#appliedPlacement;
  }

  protected abstract relations(selection: DiagramSelection, visible: D): Reach;

  /** `fixed` uses the authored `position` of every node. */
  protected get layoutMode(): 'layered' | 'fixed' {
    return 'layered';
  }

  /** Node diagrams hide nodes and the edges between them; transition diagrams hide edges and orphaned states. */
  protected get tagDimension(): 'node' | 'edge' {
    return 'node';
  }

  protected layoutOptions(): LayoutOptions {
    return {};
  }

  protected matchesFilter(_item: DiagramNodeInput | DiagramEdgeInput): boolean {
    return true;
  }

  /** Changes that affect layout but not the visible id set. */
  protected layoutSignature(): string {
    return '';
  }

  protected override tagItems(): readonly (readonly string[])[] {
    const items = this.items();
    return (this.tagDimension === 'edge' ? items.edges : items.nodes).map((item) => item.tags);
  }

  protected override contentSize(): { readonly width: number; readonly height: number } | null {
    const placement = this.#appliedPlacement;
    if (placement === null || placement.nodes.length === 0) return null;
    return { width: placement.width, height: placement.height };
  }

  /**
   * A re-measured card lays the content out again but must not move the
   * reader's view; only other nodes, links or layout re-open it.
   */
  protected override layoutVersion(): number {
    return this.#viewVersion;
  }

  protected override hasSelection(selection: GraphSelection): boolean {
    const items = this.items();
    return selection.kind === 'node'
      ? items.nodes.some((node) => node.id === selection.id)
      : items.edges.some((edge) => edge.id === selection.id);
  }

  protected placedNode(id: string): PlacedNode | undefined {
    return this.#appliedPlacement?.nodes.find((node) => node.id === id);
  }

  protected routeOf(id: string): readonly LayoutPoint[] {
    return this.#appliedPlacement?.routes.find((route) => route.id === id)?.points ?? [];
  }

  protected nodeState(id: string): ElementState {
    return stateOf(id, this.selection, 'node', this.#relations);
  }

  protected edgeState(id: string): ElementState {
    return stateOf(id, this.selection, 'edge', this.#relations);
  }

  protected renderEdges(content: unknown): TemplateResult {
    const width = this.#appliedPlacement?.width ?? 0;
    const height = this.#appliedPlacement?.height ?? 0;
    return html`<svg class="diagram-edges" width=${width} height=${height}>${content}</svg>`;
  }

  protected filtered(): D {
    const items = this.items();
    if (this.tagDimension === 'edge') {
      const edges = items.edges.filter(
        (edge) => tagStateMatches(edge.tags, this.tagFilter) && this.matchesFilter(edge),
      );
      const ids = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
      return { ...items, edges, nodes: items.nodes.filter((node) => ids.has(node.id)) };
    }
    const nodes = items.nodes.filter((node) => tagStateMatches(node.tags, this.tagFilter) && this.matchesFilter(node));
    const ids = new Set(nodes.map((node) => node.id));
    return { ...items, nodes, edges: items.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)) };
  }

  protected override refreshContent(): void {
    const visible = this.filtered();
    const signature = [
      this.layoutMode,
      this.chromeless ? 'figure' : 'chrome',
      visible.nodes.map((node) => `${node.id}:${node.width}x${node.height}`).join(','),
      visible.edges.map((edge) => `${edge.id}:${edge.from}>${edge.to}`).join(','),
      this.layoutSignature(),
    ].join('|');
    if (signature !== this.#placementSignature) {
      this.#placementSignature = signature;
      this.#placement = this.routePlacement(this.computePlacement(visible), visible);
    }
    const viewSignature = [
      this.layoutMode,
      visible.nodes.map((node) => node.id).join(','),
      visible.edges.map((edge) => edge.id).join(','),
    ].join('|');
    if (viewSignature !== this.#viewSignature) {
      this.#viewSignature = viewSignature;
      this.#viewVersion += 1;
    }
    this.#relations = this.relations(this.selection, visible);
    this.#applyPositions(visible);
  }

  protected computePlacement(visible: D): LayoutResult {
    const nodes = this.#nodeSpecs(visible);
    const edges = this.#edgeSpecs(visible);
    const options = this.layoutOptions();
    return this.layoutMode === 'fixed' ? fixedLayout(nodes, edges, options) : layeredLayout(nodes, edges, options);
  }

  /**
   * Overridden by a board whose own router beats the shared layout's. Called for
   * the computed layout and for the reader's dragged one, so a drag never falls
   * back to the coarser route.
   */
  protected routePlacement(placement: LayoutResult, _visible: D): LayoutResult {
    return placement;
  }

  #nodeSpecs(visible: D): LayoutNodeSpec[] {
    return visible.nodes.map((node) => ({
      id: node.id,
      width: node.width,
      height: node.height,
      ...(node.ports === undefined ? {} : { ports: node.ports }),
      ...(node.position === undefined ? {} : { position: node.position }),
      ...(node.group === undefined ? {} : { group: node.group }),
    }));
  }

  #edgeSpecs(visible: D): LayoutEdgeSpec[] {
    return visible.edges.map((edge) => ({
      id: edge.id,
      from: edge.from,
      to: edge.to,
      ...(edge.fromPort === undefined ? {} : { fromPort: edge.fromPort }),
      ...(edge.toPort === undefined ? {} : { toPort: edge.toPort }),
    }));
  }

  /**
   * Merges the reader's dragged positions without re-running the expensive
   * ranking/packing, and prunes overrides for nodes the data no longer has.
   *
   * A merged placement is routed again through {@link routePlacement}: the
   * shared override pass would otherwise leave a dragged card on the coarser
   * route.
   */
  #applyPositions(visible: D): void {
    this.#positions.prune(new Set(visible.nodes.map((node) => node.id)));
    let overrides = this.#positions.overrides();
    const drag = this.#drag;
    if (drag.kind === 'node' && drag.preview !== null) {
      overrides = new Map(overrides).set(drag.id, drag.preview);
    } else if (drag.kind === 'group' && drag.preview !== null) {
      const merged = new Map(overrides);
      for (const [id, point] of drag.preview) merged.set(id, point);
      overrides = merged;
    }
    const placement = this.#placement;
    this.#appliedPlacement =
      placement === null
        ? null
        : overrides.size === 0
          ? placement
          : this.routePlacement(
              applyPositionOverrides(
                placement,
                overrides,
                this.#nodeSpecs(visible),
                this.#edgeSpecs(visible),
                this.layoutOptions(),
              ),
              visible,
            );
  }

  protected hasPositionOverrides(): boolean {
    return this.#positions.hasOverrides();
  }

  /** Clears every reader-dragged position of this diagram, back to its computed layout. */
  resetPositions(): void {
    this.#positions.reset();
  }

  override getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null {
    const inherited = super.getContextMenuItems(request);
    // A disabled native <button> swallows the click and leaves the menu open,
    // so omit the action instead.
    if (!this.hasPositionOverrides()) return inherited;
    const cm = contextMenuMessages(this.locale);
    const resetPositions: ContextMenuGroup = {
      id: 'diagram-reset-positions',
      entries: [
        {
          kind: 'item',
          id: 'reset-positions',
          label: cm.resetPositions,
          run: () => this.resetPositions(),
        },
      ],
    };
    return [...(inherited ?? []), resetPositions];
  }

  /** For a subclass that shows drag feedback (e.g. an `is-dragging` class). */
  protected isDraggingNode(id: string): boolean {
    return this.#drag.kind === 'node' && this.#drag.moved && this.#drag.id === id;
  }

  /**
   * Call from a node's own `@click` first: a drag's release still synthesizes a
   * click on the node, so this swallows exactly that one ghost click and returns
   * `true` when the click must be ignored.
   */
  protected consumeDragClick(): boolean {
    if (!this.#dragConsumeClick) return false;
    this.#dragConsumeClick = false;
    return true;
  }

  /**
   * A plain click must still reach the node's `@click`, and a press that started
   * on a nested interactive control never starts a drag.
   */
  protected onNodeDragStart(event: PointerEvent, id: string): void {
    // A figure is placed by its layout alone: its nodes stay where they are.
    if (this.chromeless) return;
    if (event.button !== 0 || this.#drag.kind !== 'idle') return;
    const origin = event.target instanceof Element ? event.target.closest(NODE_INTERACTIVE_SELECTOR) : null;
    if (origin !== null && origin !== event.currentTarget) return;
    const node = this.placedNode(id);
    const target = event.currentTarget;
    if (!node || !(target instanceof HTMLElement)) return;
    // Stop here, not at the canvas: an un-captured press on a plain (non-button)
    // node root — the ER table body — would otherwise also start the canvas pan.
    event.stopPropagation();
    this.#beginDrag(
      beginNodeDrag({
        id,
        pointerId: event.pointerId,
        target,
        start: { x: node.x, y: node.y },
        origin: { screenX: event.clientX, screenY: event.clientY },
      }),
      target,
      event.pointerId,
    );
  }

  /** For a subclass that shows drag feedback on its own group outline. */
  protected isDraggingGroup(key: string): boolean {
    return this.#drag.kind === 'group' && this.#drag.moved && this.#drag.key === key;
  }

  /**
   * Empty outside a drag. For a subclass whose per-render work is too costly to
   * redo on every drag tick: route only the edges touching these ids while the
   * drag is live, and recompute in full once this goes empty again.
   */
  protected draggedNodeIds(): ReadonlySet<string> {
    const drag = this.#drag;
    if (drag.kind === 'node' && drag.moved) return new Set([drag.id]);
    if (drag.kind === 'group' && drag.moved) return new Set(drag.starts.keys());
    return EMPTY_IDS;
  }

  /** Every id in `ids` moves by the same delta. `key` only identifies the group for `isDraggingGroup`. */
  protected onGroupDragStart(event: PointerEvent, key: string, ids: readonly string[]): void {
    if (this.chromeless) return;
    if (event.button !== 0 || this.#drag.kind !== 'idle') return;
    const target = event.currentTarget;
    if (!(target instanceof HTMLElement) || ids.length === 0) return;
    const starts = new Map<string, LayoutPoint>();
    for (const id of ids) {
      const node = this.placedNode(id);
      if (node) starts.set(id, { x: node.x, y: node.y });
    }
    if (starts.size === 0) return;
    event.stopPropagation();
    this.#beginDrag(
      beginGroupDrag({
        key,
        pointerId: event.pointerId,
        target,
        starts,
        origin: { screenX: event.clientX, screenY: event.clientY },
      }),
      target,
      event.pointerId,
    );
  }

  /**
   * Pointer capture is engaged synchronously, before the method returns: a mouse
   * can leave a small node between two `pointermove` ticks, and losing that first
   * move would leave the drag state stuck forever.
   */
  #beginDrag(gesture: DragGesture, target: HTMLElement, pointerId: number): void {
    this.#drag = gesture;
    target.setPointerCapture(pointerId);
    target.addEventListener('pointermove', this.#onDragPointerMove);
    target.addEventListener('pointerup', this.#onDragPointerUp);
    target.addEventListener('pointercancel', this.#onDragPointerCancel);
    target.addEventListener('lostpointercapture', this.#onDragLostCapture);
  }

  readonly #onDragPointerMove = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    event.stopPropagation();
    const scale = this.viewport?.view().scale ?? 1;
    const next = updateDrag(drag, { screenX: event.clientX, screenY: event.clientY }, scale, DRAG_THRESHOLD_PX);
    if (next.kind === 'idle' || next === drag) return;
    if (!drag.moved && next.moved) next.target.style.userSelect = 'none';
    this.#drag = next;
    this.requestUpdate();
  };

  readonly #onDragPointerUp = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    event.stopPropagation();
    this.#endDrag(true);
  };

  readonly #onDragPointerCancel = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    event.stopPropagation();
    this.#endDrag(false);
  };

  /**
   * The browser can take pointer capture away mid-gesture (a context menu, an
   * OS-level gesture, devtools) without a `pointerup` or `pointercancel`, which
   * leaves the same stuck drag state. Never commits: a capture loss is never a
   * deliberate release.
   */
  readonly #onDragLostCapture = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    this.#endDrag(false);
  };

  #endDrag(commit: boolean): void {
    const drag = this.#drag;
    if (drag.kind === 'idle') return;
    const { target } = drag;
    target.removeEventListener('pointermove', this.#onDragPointerMove);
    target.removeEventListener('pointerup', this.#onDragPointerUp);
    target.removeEventListener('pointercancel', this.#onDragPointerCancel);
    target.removeEventListener('lostpointercapture', this.#onDragLostCapture);
    target.style.userSelect = '';
    this.#drag = IDLE_DRAG;
    if (commit && drag.moved) {
      if (drag.kind === 'node' && drag.preview !== null) {
        this.#positions.commit(drag.id, drag.preview);
        // The release still synthesizes a click on `id`'s node; `consumeDragClick` swallows it.
        this.#dragConsumeClick = true;
      } else if (drag.kind === 'group' && drag.preview !== null) {
        this.#positions.commitMany(drag.preview);
      }
    }
    this.requestUpdate();
  }
}
