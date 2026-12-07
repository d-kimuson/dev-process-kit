import { LitElement, html, nothing, type CSSResultGroup, type TemplateResult } from 'lit';
import { safeParse } from 'valibot';

import type { ContextMenuGroup, ContextMenuRequest } from '../../core/context-menu/types';
import type { DraftController } from '../../core/controller';
import type { DetailIntent } from '../../core/panel/model';
import type { ElementActionReplay, ElementActionStep } from '../../core/replay';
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

import { CommentPopoverController, reviewCommentMenuGroup } from '../../components/comment-composer/controller';
import { defineDialogPanel } from '../../components/dialog-panel/index';
import { defineTagFilter } from '../../components/tag-filter/index';
import { defineTooltip } from '../../components/tooltip/index';
import { COMMENT_ACTION } from '../../core/action';
import { toTagMatch } from '../../core/board-model';
import { componentCommentSubmissionSchema } from '../../core/comment-targets';
import { contextMenuMessages } from '../../core/context-menu/messages';
import { diagramBoardDefinition, type DiagramBoardState } from '../../core/diagram-board';
import { DraftHostController } from '../../core/draft-host-controller';
import { settingsRootOf } from '../../core/element';
import { ElementActionHost } from '../../core/element-action-host-controller';
import {
  elementActionsFor,
  componentElementActionSchema,
  type ComponentSnapshot,
  type ElementActionResult,
} from '../../core/element-actions';
import {
  COMMENT_SUBMIT_EVENT,
  COMMENT_TARGETS_CHANGE_EVENT,
  DIAGRAM_SELECT_EVENT,
  ELEMENT_ACTION_EVENT,
} from '../../core/events';
import { type Locale } from '../../core/i18n';
import { LocaleController } from '../../core/locale-controller';
import { pageHostOf, pageNameOf } from '../../core/page/dom/host';
import { resolvePageTarget } from '../../core/page/page-target';
import {
  panelHostOf,
  type PanelDetail,
  type PanelHost,
  type PanelSectionHandle,
  type PanelSectionSpec,
} from '../../core/panel/dom/host';
import { snapshotOf, type ViewFacadeSource } from '../../core/shell/api';
import { BASE_DATA_EXCLUDE } from '../../core/shell/base-data';
import {
  assignElementActions,
  assignElementComments,
  findComponentProviders,
  readComponentSnapshot,
} from '../../core/shell/comment-targets';
import { toTarget } from '../../core/target';
import { watchShortenedLabels } from '../../core/tooltip/watch';
import { observeJsonChild } from '../../lib/dom/base-data';
import { diagramMessages, type DiagramMessages } from './messages';
import {
  EMPTY_TAG_STATE,
  tagCounts,
  type ElementActionRequest,
  type GraphSelection,
  type SelectionRef,
  type TagState,
} from './model';
import { chromeStyles } from './styles';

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
  static readonly dpkRole = 'board';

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
  #dataError: string | null = null;
  #tags: TagState = EMPTY_TAG_STATE;
  #selection: S | null = null;
  #panelHost: PanelHost | null = null;
  #withdrawDetail: (() => void) | null = null;
  readonly #sections = new Map<string, PanelSectionHandle>();
  #stopJsonChild: (() => void) | null = null;
  /** Releases the label tooltips this board listens for; see `watchShortenedLabels`. */
  #stopLabels: (() => void) | null = null;
  /** Cached slotted providers in this board's subtree; invalidated when observed roots mutate. */
  #embeddedCache: readonly Element[] | null = null;
  #embeddedObserver: MutationObserver | null = null;
  readonly #actions = new ElementActionHost<D>(this, {
    targets: () => this.#announcedTargets(),
    source: {
      base: () => (this.#dataError === null ? this.authoredItems() : null),
      handle: (data, action) => this.reduceElementAction(data, action),
      onReplay: (replay) => this.#applyReplay(replay),
    },
  });
  readonly #commentPopover = new CommentPopoverController(this);
  readonly #i18n = new LocaleController(this, () => {
    this.#actions.reset();
    this.#draftHost.draft?.setTemplate(
      diagramBoardDefinition({
        name: this.boardName(),
        label: this.boardLabel(),
        defaultLabel: this.defaultHeading(),
        addable: this.boardAddable(),
      }),
    );
  });
  /** Forwards to the page when hosted (`board !== null`); owns real persistence standalone. */
  readonly #draftHost = new DraftHostController<DiagramBoardState>(this, {
    hosted: () => this.board !== null,
    storageKey: () => null,
    storage: () => null,
    facade: () => this.#boardFacadeSource(),
  });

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
    this.#actions.reset();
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
      BASE_DATA_EXCLUDE,
    );
    if (typeof MutationObserver !== 'undefined') {
      this.#embeddedObserver?.disconnect();
      this.#embeddedObserver = new MutationObserver(() => {
        this.#embeddedCache = null;
      });
    }
    this.#embeddedCache = null;
    // A board's children are its own; an enclosing page's provider scan must
    // not also treat this element as a flat, directly-owned component.
    if (this.board !== null) this.#ensureBoardController();
    this.addEventListener(COMMENT_SUBMIT_EVENT, this.#onEmbeddedComment);
    this.addEventListener(ELEMENT_ACTION_EVENT, this.#onEmbeddedAction);
    this.addEventListener(COMMENT_TARGETS_CHANGE_EVENT, this.#onEmbeddedTargetsChange);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener(COMMENT_SUBMIT_EVENT, this.#onEmbeddedComment);
    this.removeEventListener(ELEMENT_ACTION_EVENT, this.#onEmbeddedAction);
    this.removeEventListener(COMMENT_TARGETS_CHANGE_EVENT, this.#onEmbeddedTargetsChange);
    this.#embeddedObserver?.disconnect();
    this.#embeddedObserver = null;
    this.#embeddedCache = null;
    this.#stopLabels?.();
    this.#stopLabels = null;
    this.#stopJsonChild?.();
    this.#stopJsonChild = null;
    this.#withdrawDetail?.();
    this.#withdrawDetail = null;
    this.#withdrawSections();
    this.#panelHost = null;
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('data') && this.data !== null) this.#applyData(this.data);
  }

  protected override updated(): void {
    // What is slotted in replays first: the results it reports are part of what this board announces.
    this.#publish();
    this.#actions.announce();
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

  /**
   * Full-data targets: filtering or folding the view never makes a comment
   * stale. What the board slots keeps its own draft-less targets, folded in
   * here so the page reads them from this board alone.
   */
  get commentTargets(): readonly CommentTargetOption[] {
    if (!this.id || this.#dataError !== null) return [];
    // A board the author named is told apart by that name; only an unnamed one
    // needs its id beside the kind of board it is.
    const group = this.heading ?? `${this.defaultHeading()} · ${this.id}`;
    return [
      ...this.commentItems().map((item) => ({ ...item, group })),
      ...readComponentSnapshot(this.#embedded()).targets,
    ];
  }

  protected commentItems(): readonly CommentTargetOption[] {
    return [];
  }

  /**
   * The components the author slotted into this board (a `dpk-diff` in a pane,
   * say). They keep no draft of their own, so this board lends them its own:
   * only a page's content does, since a board inside a view is scanned by the
   * view along with everything else in its light DOM.
   */
  #embedded(): readonly Element[] {
    if (this.board === null) return [];
    if (this.#embeddedCache !== null) return this.#embeddedCache;
    this.#embeddedObserver?.disconnect();
    this.#embeddedCache = findComponentProviders(this, (root) => {
      if (this.isConnected) this.#embeddedObserver?.observe(root, { childList: true, subtree: true });
    });
    return this.#embeddedCache;
  }

  /**
   * A component the board slots asks its enclosing template to save a comment or
   * an element action; as a page's content, the board is that template.
   */
  readonly #onEmbeddedTargetsChange = (event: Event): void => {
    if (event.target === this) return;
    this.#embeddedCache = null;
    if (this.board === null) return;
    this.#publish();
    this.#actions.announce();
  };

  readonly #onEmbeddedComment = (event: Event): void => {
    if (this.board === null || !(event instanceof CustomEvent) || !event.cancelable) return;
    const parsed = safeParse(componentCommentSubmissionSchema, event.detail);
    if (!parsed.success) return;
    if (!this.#published(parsed.output.target)) return;
    const { target, body, quote } = parsed.output;
    const saved =
      quote === undefined
        ? this.#dispatchBoard({ type: COMMENT_ACTION, target, payload: { body } })
        : this.#dispatchBoard({ type: COMMENT_ACTION, target, payload: { body, quote } });
    if (saved.ok) event.preventDefault();
  };

  readonly #onEmbeddedAction = (event: Event): void => {
    if (this.board === null || !(event instanceof CustomEvent) || !event.cancelable) return;
    const parsed = safeParse(componentElementActionSchema, event.detail);
    if (!parsed.success) return;
    const { type, target, payload } = parsed.output;
    if (!this.#published(target)) return;
    if (this.#dispatchBoard({ type, target, payload }).ok) event.preventDefault();
  };

  #published(target: string): boolean {
    return this.commentTargets.some((option) => option.value === target);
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

  /** What a changed set of comment targets is announced with, results included. */
  #announcedTargets(): readonly unknown[] {
    const controller = this.#draftHost.draft;
    if (this.board !== null && controller !== null) {
      return [controller.componentSnapshot.targets, controller.componentSnapshot.providers];
    }
    return [this.commentTargets, this.#actions.results, readComponentSnapshot(this.#embedded()).providers];
  }

  get elementActions(): readonly DraftAction[] {
    return this.#actions.actions;
  }

  set elementActions(actions: readonly DraftAction[]) {
    this.#actions.actions = actions;
  }

  get elementActionResults(): readonly ElementActionResult[] {
    return this.#actions.results;
  }

  /** `null` outside a `<dpk-page>`. */
  get board(): string | null {
    return pageNameOf(this);
  }

  /** The page's `BoardLayout.template`: each board names itself where it is defined. */
  protected abstract boardName(): string;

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
      defaultLabel: this.defaultHeading(),
      addable: this.boardAddable(),
      commentTargets: () => this.commentTargets,
      elementActionResults: () => this.elementActionResults,
    });
  }

  /** A page resolves this board's targets and navigation through the controller's cached definition. */
  get liveDefinition(): ViewDefinition<DiagramBoardState> {
    return this.#draftHost.draft?.definition ?? this.definition;
  }

  get controller(): DraftController<DiagramBoardState> {
    return this.#ensureBoardController();
  }

  /** `null` before its controller exists. */
  get componentSnapshot(): ComponentSnapshot | null {
    return this.#draftHost.draft?.componentSnapshot ?? null;
  }

  get api(): ViewApi<DiagramBoardState> {
    return this.#draftHost.api;
  }

  #ensureBoardController(): DraftController<DiagramBoardState> {
    const existing = this.#draftHost.draft;
    if (existing !== null) return existing;
    const hosted = this.board !== null;
    // Bare: the definition is captured once, so freshness comes from
    // `setComponentSnapshot` below instead.
    const definition = diagramBoardDefinition({
      name: this.boardName(),
      label: this.boardLabel(),
      defaultLabel: this.defaultHeading(),
      addable: this.boardAddable(),
    });
    const controller = this.#draftHost.open({ definition, base: {} });
    if (hosted) this.dataset['template'] = definition.name;
    controller.subscribe(() => this.#onBoardChange());
    this.#onBoardChange();
    return controller;
  }

  #onBoardChange(): void {
    const controller = this.#draftHost.draft;
    if (controller === null) return;
    this.elementActions = elementActionsFor(controller.actions, this.#providerId());
    this.#publish();
  }

  /**
   * The page reads this board's snapshot instead of its subtree, so everything
   * slotted into it is announced from here: its comment targets, and each
   * provider's replayed results. Run on every render as well, because a
   * component can arrive in the slot after the draft last changed.
   */
  #publish(): void {
    const controller = this.#draftHost.draft;
    if (controller === null || this.board === null) return;
    const embedded = this.#embedded();
    assignElementActions(embedded, controller.actions);
    assignElementComments(embedded, controller.actions);
    controller.setComponentSnapshot({
      targets: this.commentTargets,
      providers: [
        { id: this.#providerId(), results: this.elementActionResults },
        ...readComponentSnapshot(embedded).providers,
      ],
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
   * Pure: the step depends only on the arguments. A board that overrides it
   * names the types it takes; every other type stays unsupported.
   */
  protected reduceElementAction(_data: D, _action: DraftAction): ElementActionStep<D> | null {
    return null;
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
    const event = new CustomEvent(ELEMENT_ACTION_EVENT, {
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
    this.#actions.replay();
  }

  #applyReplay(replay: ElementActionReplay<D | null>): void {
    this.#items = replay.data;
    if (this.#selection !== null && !this.hasSelection(this.#selection)) {
      this.#selection = null;
      this.#panelHost?.showDetail(this, null, 'select');
    }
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
          new CustomEvent(COMMENT_SUBMIT_EVENT, {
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
    this.#actions.replay();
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
    this.dispatchEvent(new CustomEvent(DIAGRAM_SELECT_EVENT, { detail: { selection }, bubbles: true, composed: true }));
    this.requestUpdate();
  }

  protected refreshContent(): void {}

  protected prepareRender(): void {
    this.refreshContent();
  }
}
