import type { ContextMenuGroup, ContextMenuRequest } from '../../core/context-menu/types';
import type { Locale } from '../../core/i18n';
import type { ShellRegions, ViewRenderContext } from '../../core/shell/contracts';
import type { ActionsMenuView } from './render/actions-menu';
import type { BrowserCommand } from './render/browser';
import type { ChangesView } from './render/changes';
import type { SheetFrame } from './render/sheet';
import type { UiCommentView } from './render/ui-comment';

import { cardAtom } from '../../components/atoms/render/card';
import { controlAtom } from '../../components/atoms/render/controls';
import { mockAtom } from '../../components/atoms/render/mock';
import { typedAddress } from '../../components/browser/address';
import { browserStyles } from '../../components/browser/styles';
import { composerMessages } from '../../components/comment-composer/messages';
import { COMMENT_ACTION } from '../../core/action';
import { commentBody } from '../../core/comment';
import { ViewElement } from '../../core/element';
import { ELEMENT_COMMENT_STATE_EVENT, type ElementCommentSurface } from '../../core/element-comment/surface';
import { ACTION_EVENT, RELOAD_EVENT, RESET_DATA_EVENT } from '../../core/events';
import { parseHash } from '../../core/navigation';
import { PopoverController } from '../../core/popover-controller';
import { SelectController } from '../../core/select/controller';
import { createEntityId } from '../../core/target';
import { popoverSurface, prose } from '../../core/theme-styles';
import { clipOutRects } from '../../lib/dom/clip';
import { containDialog, releaseModalDialog } from '../../lib/dom/contained-dialog';
import { DismissController } from '../../lib/dom/dismiss';
import { clickElements, fillFields, matches } from '../../lib/dom/fill';
import {
  descendAt,
  findAcrossFrames,
  frameAddress,
  frameDocument,
  hostFrame,
  isElementNode,
  isShadowRootNode,
  locateAcrossFrames,
  pickableAcrossFrames,
} from '../../lib/dom/frames';
import { placeBoxOver, placeMarkOver } from '../../lib/dom/overlay';
import { closePopover } from '../../lib/dom/popover';
import { prototypeAction } from './actions';
import {
  activeEntry,
  reduceBrowser,
  startBrowser,
  type BrowserIntent,
  type BrowserPage,
  type BrowserSim,
} from './browser-sim';
import {
  presentBrowser,
  prototypeBrowserHome,
  prototypeBrowserPage,
  prototypeNewTabShortcuts,
  prototypePageAt,
} from './browser-view';
import { prototypeDefinitionFor } from './definition';
import { chooseDevice, deviceZoom, type DeviceChoice } from './devices';
import { FrameBridge } from './dom/frame-bridge';
import { collectProtectedStorageKeys, resetAppStorage } from './dom/reset-app-data';
import { prototypeNavIntents, prototypeStageIntents, type PrototypeIntents } from './intents';
import { prototypeMessages } from './messages';
import {
  allUiNoteIds,
  findPreview,
  uiTargetId,
  uiTargetUrl,
  UI_TARGET,
  type PrototypeState,
  type PrototypePreview,
  type UiNote,
  type UiTarget,
} from './model';
import {
  presentPrototypeNav,
  presentPrototypeStage,
  prototypeLinkProblem,
  prototypeHasChanges,
  prototypeScreenActions,
  prototypeStageChanges,
  prototypeUiCommentPins,
  prototypeUiNoteBadges,
  prototypeUiTargetName,
  type PrototypeNavView,
  type PrototypeStageView,
  type UiNoteBadge,
} from './present';
import { renderNav, type NavSelects } from './render/nav';
import { renderStage, type StageControls, type StageLift } from './render/stage';
import { uiNoteBadgeKey, type UiNoteEdit, type UiNotesView } from './render/ui-notes';
import {
  clampSheetSelection,
  firstSheetSelection,
  moveSheetSelection,
  sheetCellAt,
  sheetGeometryOf,
  sheetGridOf,
  sheetSignature,
  sheetTabsOf,
  type SheetGeometry,
  type SheetGrid,
  type SheetSelection,
  type SheetViewport,
} from './sheet';
import { prototypeDocumentStyles, prototypeStyles } from './styles';
import { reduceUiComment, UI_COMMENT_OFF, type UiCommentIntent, type UiCommentMode } from './ui-mode';

const COMPOSER_SIZE = { width: 300, height: 300 };
const RELOAD_MS = 360;
const ACTIONS_MENU_SIZE = { width: 280, height: 360 };
const NOTES_SIZE = { width: 300, height: 320 };
/**
 * Stamped on the wrapper of a `sheet` preview, so the sheet's cell looks reach
 * the author's table and no other preview's markup.
 */
const SHEET_ATTRIBUTE = 'data-dpk-sheet';
/** What the arrow keys do to a sheet's selection. */
const SHEET_KEYS: Readonly<Record<string, { readonly x: number; readonly y: number } | undefined>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};
const noteTarget = (badge: UiNoteBadge, note: UiNote): UiTarget => ({
  previewId: badge.previewId,
  selector: note.selector,
  ...(note.text === undefined ? {} : { text: note.text }),
  ...(note.url === undefined ? {} : { url: note.url }),
});

const COMPOSER = '.comment-pop:not(.ui-notes-pop)';
const UI_COMMENT_MENU_GROUP = 'prototype-ui-comment';
const UI_COMMENT_MENU_ITEM = 'comment-ui-element';
const DOCUMENT_STYLES_ID = 'dpk-view-prototype-document-styles';
const PREVIEW_FRAMES = ':scope > iframe[data-preview-id], :scope > [data-preview-id] iframe';

/** The page of the frame `element` is in, as a `ui` target names it; `undefined` outside a frame. */
const framePage = (element: Element): string | undefined => {
  const url = frameAddress(element, document);
  return url === undefined ? undefined : uiTargetUrl(url);
};
/** The room a demo leaves around a device, on each side (the stage's `.is-demo` styles match it). */
const DEMO_DEVICE_MARGIN = 24;

const installDocumentStyles = (): void => {
  if (document.getElementById(DOCUMENT_STYLES_ID) !== null) return;
  const style = Object.assign(document.createElement('style'), {
    id: DOCUMENT_STYLES_ID,
    textContent: prototypeDocumentStyles,
  });
  document.head.append(style);
};

const scrollsBy = (element: Element, dx: number, dy: number): boolean => {
  const doc = element.ownerDocument;
  const style = (doc.defaultView ?? window).getComputedStyle(element);
  // The page in a preview iframe scrolls on its root, whatever its `overflow` says.
  const page = doc !== document && element === doc.scrollingElement;
  const canX = (page || /auto|scroll/.test(style.overflowX)) && element.scrollWidth > element.clientWidth;
  const canY = (page || /auto|scroll/.test(style.overflowY)) && element.scrollHeight > element.clientHeight;
  const roomX =
    dx < 0 ? element.scrollLeft > 0 : dx > 0 && element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
  const roomY =
    dy < 0 ? element.scrollTop > 0 : dy > 0 && element.scrollTop + element.clientHeight < element.scrollHeight - 1;
  return (canX && roomX) || (canY && roomY);
};

const flatParent = (element: Element): Element | null => {
  if (element.assignedSlot !== null) return element.assignedSlot;
  if (element.parentElement !== null) return element.parentElement;
  const root = element.getRootNode();
  // Not `instanceof ShadowRoot`: a shadow root in a frame's page comes from that page's realm.
  if (isShadowRootNode(root)) return root.host;
  return root === element.ownerDocument && root !== document ? hostFrame(element.ownerDocument) : null;
};

/**
 * `host.contains(origin)` stops at a shadow boundary, so the walk goes up through the slot and `getRootNode().host` instead.
 */
const sitsBelow = (origin: Element, host: Element): boolean => {
  let node: Element | null = origin;
  while (node !== null) {
    if (node === host) return true;
    node = flatParent(node);
  }
  return false;
};

export type PrototypeSurface = {
  readonly vm: {
    readonly nav: PrototypeNavView;
    readonly stage: PrototypeStageView;
    readonly uiComment: UiCommentView;
    readonly uiNotes: UiNotesView;
    readonly actions: ActionsMenuView;
    readonly changes: ChangesView;
  };
  readonly intents: PrototypeIntents;
};

export class DpkViewPrototype extends ViewElement<PrototypeState, PrototypeSurface> {
  static override styles = [
    ViewElement.styles,
    popoverSurface,
    prose,
    cardAtom,
    controlAtom,
    mockAtom,
    browserStyles,
    prototypeStyles,
  ];

  #uiComment: UiCommentMode = UI_COMMENT_OFF;
  #composerOpen = false;
  #anchor: Element | null = null;
  #shownIds: readonly string[] = [];
  readonly #popovers = new PopoverController(this);
  readonly #navSelects: NavSelects = {
    app: new SelectController(this),
    activity: new SelectController(this),
    story: new SelectController(this),
  };
  readonly #deviceSelect = new SelectController(this);
  #linksChecked = false;
  #lift: StageLift | null = null;
  #browser: BrowserSim | null = null;
  #browserShown = false;
  #tabSwitcher = false;
  #focusTab = false;
  #pendingReload: { readonly page: string; readonly timer: ReturnType<typeof setTimeout> } | null = null;
  #liftedStage: Element | null = null;
  #devices: DeviceChoice = {};
  #deviceZoom = 1;
  /**
   * Watches the drawn sheet tables: a webfont or a new value changes a
   * column's width without the stage itself resizing.
   */
  readonly #sheetTables =
    typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.#onSheetTableSize());
  /** The tables the observer above watches. */
  readonly #observedSheetTables = new Set<Element>();
  readonly #canvasSize =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          this.#fitDevice();
          this.#placeUiLayer();
          // A column narrows with the stage: read the sheets again, and redraw if they changed.
          if (this.#sheets.size > 0) this.#syncSheets();
        });
  #observedCanvas: Element | null = null;
  #actionsOpenOn: string | null = null;
  /** Outlines what this revision changed, on every stage the reader goes to until turned off. */
  #changesOn = true;
  #actionsMenu: HTMLElement | null = null;
  #refocusActions = false;
  #notesOn: string | null = null;
  #notesPop: HTMLElement | null = null;
  #refocusNotes: string | null = null;
  #noteEdit: UiNoteEdit | null = null;
  /**
   * The sheets on stage, read from the author's tables: what the frame draws
   * around them (letters, numbers, the formula bar) and where their cells are.
   */
  #sheets = new Map<
    string,
    { readonly grid: SheetGrid; readonly geometry: SheetGeometry; readonly signature: string }
  >();
  /** The cell the reader selected on each sheet, by preview id. */
  readonly #sheetSelections = new Map<string, SheetSelection>();
  #focusNote: { readonly noteId: string; readonly part: 'editor' | 'edit' } | null = null;
  readonly #mockChanges =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver((records) => {
          this.#frames.sync(this.querySelectorAll(PREVIEW_FRAMES));
          this.#schedulePlacement();
          // A sheet's table is the mock's own markup: read it again, and draw only if it changed.
          if (this.#sheets.size > 0 && records.some((record) => this.#inPreview(record.target))) {
            queueMicrotask(() => this.#syncSheets());
          }
        });
  readonly #urlChanges =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver((records) => {
          if (records.some((record) => record.attributeName === 'data-url')) this.requestUpdate();
        });
  #placementFrame: number | null = null;
  readonly #frames = new FrameBridge({
    changed: () => this.#schedulePlacement(),
    click: (event) => this.#onFrameClick(event),
    keydown: (event) => this.#onKeydown(event),
    loaded: (frame, doc) => this.#checkFrameLinks(frame, doc),
  });
  readonly #framePagesChecked = new Set<string>();

  constructor() {
    super();
    // The actions menu closes on Escape (before the stage hears it) and on a press outside it.
    new DismissController(this, {
      open: () => this.#actionsMenu !== null,
      closesOn: (path) => !path.some((node) => node instanceof Element && this.#keepsActionsOpen(node)),
      ownsEscape: () => true,
      dismiss: () => this.#closeActions(true),
    });
    new DismissController(this, {
      open: () => this.#notesOn !== null,
      closesOn: (path) =>
        !path.some(
          (node) =>
            node instanceof Element &&
            (node.classList.contains('ui-notes-pop') || node.classList.contains('ui-note-badge')),
        ),
      ownsEscape: () => true,
      dismiss: () => this.#closeNotes(true),
    });
  }

  protected override definitionFor(locale: Locale) {
    return prototypeDefinitionFor(locale);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this.#onKeydown);
    window.addEventListener('resize', this.#onLayoutChange);
    // `toggle` does not bubble: caught on the way down to a dialog the mock opens.
    this.addEventListener('toggle', this.#onToggle, true);
    // Before the shell's own link handling, which navigates in place.
    this.addEventListener('click', this.#onLinkClick, true);
    this.addEventListener('auxclick', this.#onLinkClick, true);
    // A click on a cell of a sheet selects it, and puts the keyboard on the sheet.
    this.addEventListener('click', this.#onSheetClick, true);
    // Arrow keys move a sheet's selection while the sheet has the focus.
    this.addEventListener('keydown', this.#onSheetKeydown);
    this.#mockChanges?.observe(this, { subtree: true, childList: true, attributes: true, characterData: true });
    // A webfont lands after the first draw and changes the columns it measures: lay the headings again.
    void document.fonts?.ready.then(() => this.#syncSheets());
    document.fonts?.addEventListener?.('loadingdone', this.#onFontsLoaded);
    this.#urlChanges?.observe(this, { subtree: true, attributes: true, attributeFilter: ['data-url'] });
    installDocumentStyles();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.#onKeydown);
    window.removeEventListener('resize', this.#onLayoutChange);
    this.removeEventListener('toggle', this.#onToggle, true);
    this.removeEventListener('click', this.#onLinkClick, true);
    this.removeEventListener('auxclick', this.#onLinkClick, true);
    this.removeEventListener('click', this.#onSheetClick, true);
    this.removeEventListener('keydown', this.#onSheetKeydown);
    this.#canvasSize?.disconnect();
    this.#observedCanvas = null;
    this.#mockChanges?.disconnect();
    this.#urlChanges?.disconnect();
    this.#sheetTables?.disconnect();
    this.#observedSheetTables.clear();
    document.fonts?.removeEventListener?.('loadingdone', this.#onFontsLoaded);
    this.#frames.disconnect();
    if (this.#placementFrame !== null) cancelAnimationFrame(this.#placementFrame);
    this.#placementFrame = null;
    this.#stopReload();
  }

  protected override renderSurface(context: ViewRenderContext<PrototypeState>): PrototypeSurface {
    const m = prototypeMessages(this.locale);
    const stage = presentPrototypeStage(context.state, context.navigation, this.#previewUrls());
    const app = stage['view'] === 'app';
    if (this.#lift !== null && (this.#lift.mode === 'demo') !== app) this.#dropLift();
    const browser = app ? this.#browserFrame(context, m) : null;
    this.#browserShown = browser !== null;
    this.#shownIds =
      stage.location !== undefined && (browser === null || browser.view.entry?.kind === 'page')
        ? (stage.frames?.shown ?? []).map((preview) => preview.id)
        : [];
    // Leaving the page before it is back stops the reload, as in a browser.
    if (this.#pendingReload !== null && this.#pendingReload.page !== this.#shownIds.join(' ')) this.#stopReload();
    const sheets = new Map<string, SheetFrame>();
    for (const previewId of this.#shownIds) {
      const preview = findPreview(context.state, previewId)?.preview;
      if (preview?.kind !== 'sheet') continue;
      const frame = this.#sheetFrame(m, preview);
      if (frame !== null) sheets.set(previewId, frame);
    }
    return {
      vm: {
        nav: presentPrototypeNav(context.state, context.navigation, context.comments, context.commentCount),
        stage,
        uiComment: this.#uiCommentView(context),
        uiNotes: this.#uiNotesView(context, app),
        actions: this.#actionsView(context),
        changes: this.#changesView(context),
      },
      intents: {
        nav: prototypeNavIntents(context),
        stage: prototypeStageIntents(context),
        controls: this.#stageControls(browser, app, sheets),
      },
    };
  }

  #stageControls(
    browser: Omit<NonNullable<StageControls['browser']>, 'loading'> | null,
    app: boolean,
    sheets: ReadonlyMap<string, SheetFrame>,
  ): StageControls {
    return {
      deviceSelect: this.#deviceSelect,
      hasPreviewContent: (previewId) => this.#hasPreviewContent(previewId),
      sheet: (previewId) => sheets.get(previewId) ?? null,
      lift: this.#lift,
      onToggleMaximize: () => this.#setLift(this.#lift === null ? 'maximized' : null),
      onToggleDemo: () => this.#setLift(this.#lift === null ? 'demo' : null),
      onResetData: () => void this.#resetAppData(),
      onLiftedWheel: this.#onLiftedWheel,
      // Read after the check above: leaving the page has just stopped its reload.
      browser: browser === null ? null : { ...browser, loading: this.#pendingReload !== null },
      devices: app
        ? {
            choice: this.#devices,
            zoom: this.#deviceZoom,
            onPick: (id) => {
              this.#devices = chooseDevice(this.#devices, id);
              this.requestUpdate();
            },
          }
        : null,
      canvasEvents: {
        click: this.#onCanvasClick,
        pointermove: this.#onCanvasPointerMove,
        pointerleave: this.#onCanvasPointerLeave,
        wheel: this.#onCanvasWheel,
        scroll: this.#onLayoutChange,
      },
    };
  }

  protected override renderRegions({ vm, intents }: PrototypeSurface): ShellRegions {
    return {
      sidebar: renderNav(vm.nav, prototypeMessages(this.locale), intents.nav, this.#navSelects),
      main: renderStage(
        vm.stage,
        prototypeMessages(this.locale),
        {
          ...intents.controls,
          uiComment: vm.uiComment,
          uiNotes: vm.uiNotes,
          actions: vm.actions,
          changes: vm.changes,
        },
        intents.stage,
      ),
    };
  }

  protected override updated(): void {
    super.updated();
    this.#frames.sync(this.querySelectorAll(PREVIEW_FRAMES));
    this.#checkLinks();
    this.#syncSheets();
    this.#containDialogs();
    this.#observeCanvas();
    this.#fitDevice();
    const mode = this.#uiComment;
    if (mode.kind === 'composing' && !this.#shownIds.includes(mode.target.previewId)) {
      this.#send({ kind: 'dismiss' });
      return;
    }
    // The stage enters the top layer before the composer, so the composer stacks above it.
    this.#syncLift();
    this.#syncActionsMenu();
    if (this.#focusTab) {
      this.#focusTab = false;
      this.renderRoot.querySelector<HTMLElement>('.browser-tab[aria-selected="true"]')?.focus();
    }
    this.#placeUiLayer();
    this.#syncNotesPop();
    const opened = mode.kind === 'composing' && !this.#composerOpen;
    this.#composerOpen = mode.kind === 'composing';
    if (mode.kind !== 'composing' || this.#anchor === null) return;
    const surface = this.renderRoot.querySelector<HTMLElement>(COMPOSER);
    if (!surface) return;
    // An element in a preview iframe's page cannot anchor a popover of this document: the box drawn over it does.
    const anchor =
      this.#anchor.ownerDocument === document ? this.#anchor : this.renderRoot.querySelector<HTMLElement>('.ui-picked');
    if (anchor === null) return;
    this.#popovers.open(surface, anchor, COMPOSER_SIZE, { placement: 'right-start' });
    if (opened) surface.querySelector('textarea')?.focus({ preventScroll: true });
  }

  #actionsView(context: ViewRenderContext<PrototypeState>): ActionsMenuView {
    const groups = prototypeScreenActions(context.state, this.#shownIds);
    const on = groups.map((group) => group.screen.id).join(' ');
    // Another stage (a step, a screen, a rendition) closes it: the actions it listed may have left.
    const open = groups.length > 0 && this.#actionsOpenOn === on;
    return {
      groups,
      open,
      toggle: () => (open ? this.#closeActions(false) : this.#openActions(on)),
      run: (screenId, actionId) => this.#runAction(screenId, actionId),
    };
  }

  #changesView(context: ViewRenderContext<PrototypeState>): ChangesView {
    if (!prototypeHasChanges(context.state)) return null;
    return {
      on: this.#changesOn,
      toggle: () => {
        this.#changesOn = !this.#changesOn;
        this.requestUpdate();
      },
    };
  }

  /** Every changed element of the screens on stage, in each of their renditions (a framed page's too). */
  #changedElements(): readonly Element[] {
    if (!this.#changesOn) return [];
    const changes = prototypeStageChanges(this.derivation.state, this.#shownIds);
    return this.#previewWrappers().flatMap((wrapper) => {
      const id = wrapper.getAttribute('data-preview-id') ?? '';
      const selectors = changes.find((change) => change.previewIds.includes(id))?.selectors ?? [];
      const root = wrapper.localName === 'iframe' ? frameDocument(wrapper) : wrapper;
      return root === null ? [] : selectors.flatMap((selector) => matches(root, selector));
    });
  }

  #openActions(on: string): void {
    this.#actionsOpenOn = on;
    this.requestUpdate();
  }

  #closeActions(refocus: boolean): void {
    if (this.#actionsOpenOn === null) return;
    this.#actionsOpenOn = null;
    this.#refocusActions = refocus;
    this.requestUpdate();
  }

  #keepsActionsOpen(node: Element): boolean {
    return node.classList.contains('actions-menu') || node.getAttribute('data-role') === 'actions';
  }

  #syncActionsMenu(): void {
    const menu = this.renderRoot.querySelector<HTMLElement>('.actions-menu');
    const trigger = this.renderRoot.querySelector<HTMLElement>('[data-role="actions"]');
    if (menu === null) {
      this.#actionsMenu = null;
      if (this.#refocusActions) trigger?.focus({ preventScroll: true });
      this.#refocusActions = false;
      return;
    }
    if (menu === this.#actionsMenu || trigger === null) return;
    this.#actionsMenu = menu;
    this.#popovers.open(menu, trigger, ACTIONS_MENU_SIZE);
    menu.querySelector<HTMLElement>('.actions-item')?.focus({ preventScroll: true });
  }

  #runAction(screenId: string, actionId: string): void {
    this.#closeActions(true);
    const group = prototypeScreenActions(this.derivation.state, this.#shownIds).find(
      (candidate) => candidate.screen.id === screenId,
    );
    const action = group?.actions.find((candidate) => candidate.id === actionId);
    if (group === undefined || action === undefined) return;
    const wrappers = this.#previewWrappers().filter((wrapper) =>
      group.previewIds.includes(wrapper.getAttribute('data-preview-id') ?? ''),
    );
    const missed = wrappers.flatMap((wrapper) => {
      const event = new CustomEvent(ACTION_EVENT, {
        bubbles: true,
        detail: { id: action.id, screen: group.screen.id },
      });
      // The page of a preview iframe plays the action itself, hearing the event on its `frameElement`.
      if (wrapper.localName === 'iframe') {
        wrapper.dispatchEvent(event);
        return [];
      }
      const unmatched = [...fillFields(wrapper, action.fill ?? {}), ...clickElements(wrapper, action.click ?? [])];
      wrapper.dispatchEvent(event);
      return [unmatched];
    });
    const nowhere = (missed[0] ?? []).filter((selector) => missed.every((list) => list.includes(selector)));
    if (nowhere.length === 0) return;
    console.warn(
      `[dev-process-kit] <dpk-view-prototype>: action "${action.id}" of screen "${group.screen.id}" ` +
        `found nothing on screen for: ${nowhere.join(', ')}`,
    );
  }

  getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null {
    const origin = request.origin ?? null;
    if (!(origin instanceof Element) || this.#shownIds.length === 0) return null;
    if (!this.#onStage(origin)) return null;
    return [
      {
        id: UI_COMMENT_MENU_GROUP,
        entries: [
          {
            kind: 'item',
            id: UI_COMMENT_MENU_ITEM,
            label: prototypeMessages(this.locale).commentOnElement,
            run: () => {
              if (this.#uiComment.kind === 'off') this.#send({ kind: 'toggle' });
            },
          },
        ],
      },
    ];
  }

  #onStage(origin: Element): boolean {
    const stage = this.renderRoot.querySelector('.stage');
    if (stage !== null && sitsBelow(origin, stage)) return true;
    // The previews stay in the light DOM: their place on the stage is their slot.
    return this.#previewWrappers().some((wrapper) => wrapper === origin || wrapper.contains(origin));
  }

  #uiCommentView(context: ViewRenderContext<PrototypeState>): UiCommentView {
    const mode = this.#uiComment;
    const target = mode.kind === 'composing' ? mode.target : undefined;
    const preview = target ? findPreview(context.state, target.previewId)?.preview : undefined;
    const ref = target ? uiTargetId(target) : undefined;
    const notes =
      mode.kind === 'composing' && mode.as === 'note'
        ? (preview?.notes ?? []).filter((note) => note.selector === target?.selector).map((note) => note.body)
        : context.comments
            .filter((comment) => comment.target.type === UI_TARGET && comment.target.id === ref)
            .map((comment) => commentBody(comment));
    return {
      mode,
      pins: mode.kind === 'off' ? [] : prototypeUiCommentPins(context.comments, this.#shownIds),
      ...(target && preview ? { targetLabel: prototypeUiTargetName(preview, target) } : {}),
      notes,
      composer: composerMessages(this.locale),
      send: (intent) => this.#send(intent),
      submit: (body) => this.#submitUiComment(context.state, body),
    };
  }

  #send(intent: UiCommentIntent): void {
    const next = reduceUiComment(this.#uiComment, intent);
    if (next === this.#uiComment) return;
    const wasOn = this.#uiComment.kind !== 'off';
    this.#uiComment = next;
    if (next.kind !== 'composing') this.#anchor = null;
    if (next.kind !== 'off') this.#notesOn = null;
    // The rail's element comment toggle drives this same mode on a prototype page.
    if (wasOn !== (next.kind !== 'off')) {
      this.dispatchEvent(new CustomEvent(ELEMENT_COMMENT_STATE_EVENT, { bubbles: true, composed: true }));
    }
    this.requestUpdate();
  }

  /**
   * On a prototype page, the rail's element comment toggle drives this view's
   * own UI comment mode instead of the shell's: the prototype's toolbar toggle
   * and the rail toggle are two ways into one mode, and only that mode's layer
   * (which measures the previews) is ever on.
   */
  override get elementCommentSurface(): ElementCommentSurface {
    return this;
  }

  override get elementCommentOn(): boolean {
    return this.#uiComment.kind !== 'off';
  }

  override setElementCommentOn(on: boolean): void {
    this.#send({ kind: on ? 'toggle' : 'exit' });
  }

  /** Feedback joins the review comments; a note is a change to the prototype, kept on the element. */
  #submitUiComment(state: PrototypeState, body: string): void {
    const mode = this.#uiComment;
    if (mode.kind !== 'composing') return;
    const outcome =
      mode.as === 'note'
        ? this.dispatch(
            prototypeAction.addUiNote(
              mode.target,
              createEntityId('note', allUiNoteIds(state)),
              body,
              new Date().toISOString(),
            ),
          )
        : this.dispatch({
            type: COMMENT_ACTION,
            target: { type: UI_TARGET, id: uiTargetId(mode.target) },
            payload: { body },
          });
    if (outcome.ok) this.#send({ kind: 'submitted' });
  }

  /** The scenario view shows the notes; the app view is the product alone, without them. */
  #uiNotesView(context: ViewRenderContext<PrototypeState>, app: boolean): UiNotesView {
    const badges = app ? [] : prototypeUiNoteBadges(context.state, this.#shownIds);
    const open =
      this.#uiComment.kind === 'off' && this.#notesOn !== null
        ? (badges.find((badge) => uiNoteBadgeKey(badge) === this.#notesOn) ?? null)
        : null;
    if (open === null) this.#notesOn = null;
    const editing = this.#noteEdit;
    if (editing !== null && !open?.notes.some((note) => note.id === editing.noteId)) this.#noteEdit = null;
    return {
      badges,
      open,
      toggle: (badge) => {
        const key = uiNoteBadgeKey(badge);
        if (this.#notesOn === key) this.#closeNotes(false);
        else {
          this.#notesOn = key;
          this.#noteEdit = null;
          this.requestUpdate();
        }
      },
      close: () => this.#closeNotes(true),
      remove: (badge, noteId) => {
        const note = badge.notes.find((candidate) => candidate.id === noteId);
        if (note !== undefined) this.dispatch(prototypeAction.deleteUiNote(noteTarget(badge, note), noteId));
      },
      editing: this.#noteEdit,
      edit: (noteId, body) => {
        this.#noteEdit = { noteId, body };
        this.#focusNote = { noteId, part: 'editor' };
        this.requestUpdate();
      },
      input: (body) => {
        if (this.#noteEdit !== null) this.#noteEdit = { ...this.#noteEdit, body };
        this.requestUpdate();
      },
      save: () => {
        const edit = this.#noteEdit;
        const note = open?.notes.find((candidate) => candidate.id === edit?.noteId);
        const body = edit?.body.trim() ?? '';
        if (open === null || edit === null || note === undefined || body === '') return;
        if (body !== note.body) this.dispatch(prototypeAction.setUiNoteBody(noteTarget(open, note), note.id, body));
        this.#endNoteEdit();
      },
      cancel: () => this.#endNoteEdit(),
      submitKey: this.textSubmitLabel,
    };
  }

  #endNoteEdit(): void {
    if (this.#noteEdit === null) return;
    this.#focusNote = { noteId: this.#noteEdit.noteId, part: 'edit' };
    this.#noteEdit = null;
    this.requestUpdate();
  }

  #closeNotes(refocus: boolean): void {
    if (this.#notesOn === null) return;
    this.#refocusNotes = refocus ? this.#notesOn : null;
    this.#notesOn = null;
    this.requestUpdate();
  }

  #syncNotesPop(): void {
    const surface = this.renderRoot.querySelector<HTMLElement>('.ui-notes-pop');
    if (surface === null) {
      this.#notesPop = null;
      if (this.#refocusNotes !== null) this.#badge(this.#refocusNotes)?.focus({ preventScroll: true });
      this.#refocusNotes = null;
      return;
    }
    const badge = this.#badge(surface.dataset['key'] ?? '');
    const focus = this.#focusNote;
    this.#focusNote = null;
    if (focus !== null) {
      const note = surface.querySelector(`li[data-id="${CSS.escape(focus.noteId)}"]`);
      note
        ?.querySelector<HTMLElement>(focus.part === 'editor' ? 'textarea' : '[data-role="edit-note"]')
        ?.focus({ preventScroll: true });
    }
    if (surface === this.#notesPop || badge === null) return;
    this.#notesPop = surface;
    this.#popovers.open(surface, badge, NOTES_SIZE, { placement: 'bottom-start' });
    surface.querySelector<HTMLElement>('[data-role="close-notes"]')?.focus({ preventScroll: true });
  }

  #badge(key: string): HTMLElement | null {
    return (
      Array.from(this.renderRoot.querySelectorAll<HTMLElement>('.ui-note-badge')).find(
        (badge) => badge.dataset['key'] === key,
      ) ?? null
    );
  }

  #pickFrom(event: MouseEvent): { readonly element: Element; readonly target: UiTarget } | null {
    const path = event.composedPath();
    const origin = path[0];
    if (origin instanceof Element && origin.classList.contains('ui-catcher')) {
      return this.#pickAt(event.clientX, event.clientY);
    }
    // A popover the mock shows in the top layer sits above the catcher sheet and receives the event itself.
    const wrapper = path.find(
      (node): node is Element =>
        node instanceof Element && node.parentElement === this && node.hasAttribute('data-preview-id'),
    );
    if (!wrapper || !(origin instanceof Element) || !wrapper.contains(origin)) return null;
    return this.#picked(origin, wrapper);
  }

  #pickAt(x: number, y: number): { readonly element: Element; readonly target: UiTarget } | null {
    const hit = this.#hitAt(x, y);
    return hit === null ? null : this.#picked(hit.element, hit.wrapper);
  }

  #hitAt(x: number, y: number): { readonly element: Element; readonly wrapper: Element } | null {
    if (typeof document.elementsFromPoint !== 'function') return null;
    const wrappers = this.#previewWrappers();
    // The shadow root's own elements come back as this host, so the first light DOM hit is the mock's.
    for (const element of document.elementsFromPoint(x, y)) {
      const wrapper = wrappers.find((candidate) => candidate.contains(element));
      if (wrapper !== undefined) return { element: descendAt(element, x, y), wrapper };
    }
    return null;
  }

  #picked(origin: Element, wrapper: Element): { readonly element: Element; readonly target: UiTarget } | null {
    const previewId = wrapper.getAttribute('data-preview-id');
    if (!previewId) return null;
    const element = pickableAcrossFrames(origin, wrapper);
    const location = locateAcrossFrames(element, wrapper);
    const url = framePage(element);
    return {
      element,
      target: {
        previewId,
        selector: location.selector,
        ...(location.text === undefined ? {} : { text: location.text }),
        ...(url === undefined ? {} : { url }),
      },
    };
  }

  #previewWrappers(): readonly Element[] {
    return Array.from(this.children).filter((child) => {
      const id = child.getAttribute('data-preview-id');
      return id !== null && this.#shownIds.includes(id);
    });
  }

  /** While picking, a click inside a preview is a pick: the mock's own links and handlers do not run. */
  #onCanvasClick = (event: MouseEvent): void => {
    if (this.#uiComment.kind === 'off') return;
    const picked = this.#pickFrom(event);
    if (!picked) return;
    event.preventDefault();
    event.stopPropagation();
    this.#anchor = picked.element;
    this.#send({ kind: 'pick', target: picked.target });
  };

  // ---------------------------------------------------------------- sheets

  /** How the frame of one sheet preview draws: its grid, the selection and the file's name. */
  #sheetFrame(m: ReturnType<typeof prototypeMessages>, preview: PrototypePreview): SheetFrame | null {
    const measured = this.#sheets.get(preview.id);
    if (measured === undefined) return null;
    const selection = clampSheetSelection(
      measured.grid,
      this.#sheetSelections.get(preview.id) ?? firstSheetSelection(measured.grid),
    );
    const cell = sheetCellAt(measured.grid, selection);
    return {
      grid: measured.grid,
      geometry: measured.geometry,
      selection,
      selected: cell,
      outline: cell === undefined ? undefined : measured.geometry.cells.get(cell.element),
      tabs: sheetTabsOf(preview.sheet),
      file: preview.sheet?.file?.trim() || m.sheetUntitled,
    };
  }

  /**
   * Reads the sheets on stage after every render: the author's table holds
   * their content, and the browser holds the sizes the strips are laid at. A
   * preview of any other kind loses the sheet's cell styles again.
   */
  #syncSheets(): void {
    // Before the base is read, the first draw has no stage and nothing to measure.
    if (this.renderRoot.querySelector('.stage') === null) return;
    const state = this.derivation.state;
    const shown = new Set(this.#shownIds);
    const sheets = new Map<
      string,
      { readonly grid: SheetGrid; readonly geometry: SheetGeometry; readonly signature: string }
    >();
    const tables = new Set<Element>();
    for (const wrapper of Array.from(this.children)) {
      const previewId = wrapper.getAttribute('data-preview-id');
      if (previewId === null) continue;
      const isSheet = findPreview(state, previewId)?.preview.kind === 'sheet';
      if (wrapper.hasAttribute(SHEET_ATTRIBUTE) !== isSheet) wrapper.toggleAttribute(SHEET_ATTRIBUTE, isSheet);
      if (!isSheet || !shown.has(previewId)) continue;
      const table = wrapper.querySelector('table');
      const gridElement = this.renderRoot.querySelector<HTMLElement>(`.dpk-sheet-grid[data-sheet="${previewId}"]`);
      if (table === null || gridElement === null) continue;
      const grid = sheetGridOf(table);
      const geometry = sheetGeometryOf(gridElement, table, grid, this.#sheetViewport(gridElement));
      sheets.set(previewId, { grid, geometry, signature: sheetSignature(grid, geometry) });
      tables.add(table);
      const selection = this.#sheetSelections.get(previewId);
      if (selection !== undefined) this.#sheetSelections.set(previewId, clampSheetSelection(grid, selection));
    }
    let changed = sheets.size !== this.#sheets.size;
    for (const [previewId, measured] of sheets) {
      if (this.#sheets.get(previewId)?.signature !== measured.signature) changed = true;
    }
    this.#sheets = sheets;
    this.#observeSheetTables(tables);
    // The table's sizes are only known once it is drawn, so the frame is drawn again with them.
    if (changed) queueMicrotask(() => this.requestUpdate());
  }

  /** Watches the tables of the sheets on stage, and only those. */
  #observeSheetTables(tables: ReadonlySet<Element>): void {
    if (this.#sheetTables === null) return;
    for (const table of this.#observedSheetTables) {
      if (tables.has(table)) continue;
      this.#sheetTables.unobserve(table);
      this.#observedSheetTables.delete(table);
    }
    for (const table of tables) {
      if (this.#observedSheetTables.has(table)) continue;
      this.#sheetTables.observe(table);
      this.#observedSheetTables.add(table);
    }
  }

  /** The drawn table changed size: its columns may have, so the headings are laid again. */
  #onSheetTableSize = (): void => {
    if (this.#sheets.size > 0) this.#syncSheets();
  };

  #onFontsLoaded = (): void => this.#syncSheets();

  /**
   * The room the grid has on the reader's screen, headings aside: the blank
   * columns and rows past the author's data fill it. A body that is not laid
   * out yet has none, and the sheet is drawn without them until it is.
   */
  #sheetViewport(gridElement: Element): SheetViewport {
    const body = gridElement.closest('.dpk-sheet-body');
    if (!(body instanceof HTMLElement)) return { width: 0, height: 0 };
    const gutter = body.querySelector<HTMLElement>('.dpk-sheet-rows')?.offsetWidth ?? 0;
    const head = body.querySelector<HTMLElement>('.dpk-sheet-cols')?.offsetHeight ?? 0;
    return {
      width: Math.max(0, body.clientWidth - gutter),
      height: Math.max(0, body.clientHeight - head),
    };
  }

  /** The outer element of the sheet a preview id belongs to, when it is on screen. */
  #sheetElement(previewId: string): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(`.dpk-sheet[data-preview="${previewId}"]`);
  }

  /** A click on a cell of a sheet selects it, and puts the keyboard on the sheet. */
  #onSheetClick = (event: MouseEvent): void => {
    // Commenting on the UI takes the click first, and a pick is not a sheet's click.
    if (this.#uiComment.kind !== 'off') return;
    const origin = event.composedPath()[0];
    if (!(origin instanceof Element)) return;
    const cell = origin.closest('td, th');
    if (!(cell instanceof HTMLTableCellElement)) return;
    const previewId = this.#previewIdOf(cell);
    if (previewId === null) return;
    const placed = this.#sheets.get(previewId)?.grid.byElement.get(cell);
    if (placed === undefined) return;
    this.#sheetSelections.set(previewId, { row: placed.row, col: placed.col });
    this.requestUpdate();
    this.#sheetElement(previewId)?.querySelector<HTMLElement>('.dpk-sheet-body')?.focus({ preventScroll: true });
  };

  /**
   * Arrow keys move the selection of the sheet the reader is in. A field inside
   * a cell keeps its own arrows, and a sheet nobody has clicked into leaves the
   * keys to the page.
   */
  #onSheetKeydown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const step = SHEET_KEYS[event.key];
    if (step === undefined) return;
    const previewId = this.#sheetWithFocus(event);
    if (previewId === null) return;
    const measured = this.#sheets.get(previewId);
    if (measured === undefined) return;
    const current = clampSheetSelection(
      measured.grid,
      this.#sheetSelections.get(previewId) ?? firstSheetSelection(measured.grid),
    );
    const next = moveSheetSelection(measured.grid, current, step.x, step.y);
    event.preventDefault();
    if (next.row === current.row && next.col === current.col) return;
    this.#sheetSelections.set(previewId, next);
    this.requestUpdate();
    const cell = sheetCellAt(measured.grid, next);
    if (cell !== undefined) this.#revealSheetCell(previewId, cell.element);
  };

  /** The sheet the focused element belongs to, or `null` when the focus is elsewhere. */
  #sheetWithFocus(event: KeyboardEvent): string | null {
    const origin = event.composedPath()[0];
    if (!(origin instanceof Element)) return null;
    if (origin.closest('input, textarea, select, [contenteditable]') !== null) return null;
    const inner = origin.closest('.dpk-sheet');
    if (inner !== null) {
      const previewId = inner.getAttribute('data-preview');
      return previewId !== null && this.#sheets.has(previewId) ? previewId : null;
    }
    const previewId = this.#previewIdOf(origin);
    return previewId !== null && this.#sheets.has(previewId) ? previewId : null;
  }

  /** Whether a node the mock changed belongs to a preview this view hosts. */
  #inPreview(node: Node): boolean {
    return Array.from(this.children).some((child) => child.contains(node));
  }

  /** The preview id of an element of the author's light DOM, when it is one this view hosts. */
  #previewIdOf(element: Element): string | null {
    let node: Element | null = element;
    while (node !== null && node.parentElement !== this) node = node.parentElement;
    return node?.getAttribute('data-preview-id') ?? null;
  }

  /** Scrolls the sheet's own grid so the selected cell sits under its headings, without moving the page. */
  #revealSheetCell(previewId: string, cell: Element): void {
    const body = this.#sheetElement(previewId)?.querySelector<HTMLElement>('.dpk-sheet-body');
    if (body === null || body === undefined) return;
    const head = body.querySelector<HTMLElement>('.dpk-sheet-cols')?.offsetHeight ?? 0;
    const gutter = body.querySelector<HTMLElement>('.dpk-sheet-rows')?.offsetWidth ?? 0;
    const port = body.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    if (rect.height === 0 && rect.width === 0) return;
    const top = port.top + head;
    const left = port.left + gutter;
    if (rect.top < top) body.scrollTop -= top - rect.top;
    else if (rect.bottom > port.bottom) body.scrollTop += rect.bottom - port.bottom;
    if (rect.left < left) body.scrollLeft -= left - rect.left;
    else if (rect.right > port.right) body.scrollLeft += rect.right - port.right;
  }

  #onCanvasPointerMove = (event: PointerEvent): void => {
    if (this.#uiComment.kind === 'off') return;
    const picked = this.#pickFrom(event);
    this.#placeBox('.ui-hover', picked?.element ?? null);
  };

  #onCanvasPointerLeave = (): void => {
    this.#placeBox('.ui-hover', null);
  };

  /**
   * A wheel over the sheet would scroll the canvas only, so it is handed to the scrolling area of the mock under the pointer.
   */
  #onCanvasWheel = (event: WheelEvent): void => {
    const origin = event.composedPath()[0];
    if (!(origin instanceof Element) || !origin.classList.contains('ui-catcher')) return;
    const canvas = this.renderRoot.querySelector('.canvas');
    let node = this.#hitAt(event.clientX, event.clientY)?.element ?? null;
    while (node !== null && node !== canvas) {
      if (scrollsBy(node, event.deltaX, event.deltaY)) {
        event.preventDefault();
        node.scrollBy({ left: event.deltaX, top: event.deltaY });
        return;
      }
      node = flatParent(node);
    }
  };

  /** Escape ends commenting on the UI first; with that off, it restores a maximized stage or ends the demo. */
  #onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (this.#uiComment.kind !== 'off') this.#send({ kind: 'exit' });
    else this.#setLift(null);
  };

  #onLayoutChange = (): void => {
    this.#placeUiLayer();
  };

  /** One box per changed element on stage: the elements are looked up again on each placement, so a redrawn mock keeps its outline. */
  #placeChanges(canvas: HTMLElement): void {
    const layer = this.renderRoot.querySelector<HTMLElement>('.changes-layer');
    if (layer === null) return;
    const elements = this.#changedElements();
    while (layer.children.length > elements.length) layer.lastElementChild?.remove();
    while (layer.children.length < elements.length) {
      const box = document.createElement('div');
      box.className = 'ui-box changes-box';
      layer.append(box);
    }
    const origin = this.#canvasOrigin(canvas);
    elements.forEach((element, index) => {
      const box = layer.children[index];
      if (box instanceof HTMLElement) placeBoxOver(box, element, origin);
    });
  }

  #schedulePlacement(): void {
    if (this.#placementFrame !== null || typeof requestAnimationFrame !== 'function') return;
    this.#placementFrame = requestAnimationFrame(() => {
      this.#placementFrame = null;
      this.#placeUiLayer();
    });
  }

  #placeUiLayer(): void {
    const canvas = this.renderRoot.querySelector<HTMLElement>('.canvas');
    if (canvas) this.#placeMarks(canvas, '.ui-note-badge', 'left');
    if (canvas) this.#placeChanges(canvas);
    if (this.#uiComment.kind === 'off') return;
    // An element gone with no successor yet keeps its box (and the composer on it) where it was.
    const picked = this.#pickedElement();
    if (picked === null || picked.isConnected) this.#placeBox('.ui-picked', picked);
    if (!canvas) return;
    const catcher = this.renderRoot.querySelector<HTMLElement>('.ui-catcher');
    if (catcher) {
      catcher.style.width = `${canvas.scrollWidth}px`;
      catcher.style.height = `${canvas.scrollHeight}px`;
      // A demo's controls sit under the sheet (or inside the frame it covers); the reader still clicks them.
      const controls = [...this.renderRoot.querySelectorAll('.demo-controls')].map((node) =>
        node.getBoundingClientRect(),
      );
      catcher.style.clipPath = clipOutRects(catcher.getBoundingClientRect(), controls);
    }
    this.#placeMarks(canvas, '.ui-pin', 'right');
  }

  /**
   * A page that draws its markup again leaves the picked element out of the document, so its successor is found again by the target.
   */
  #pickedElement(): Element | null {
    const mode = this.#uiComment;
    if (mode.kind !== 'composing' || this.#anchor === null || this.#anchor.isConnected) return this.#anchor;
    const wrapper = this.#previewElement(mode.target.previewId);
    const element = wrapper ? findAcrossFrames(wrapper, mode.target.selector) : null;
    const url = mode.target.url;
    if (element !== null && (url === undefined || framePage(element) === url)) this.#anchor = element;
    return this.#anchor;
  }

  #placeMarks(canvas: HTMLElement, selector: string, corner: 'left' | 'right'): void {
    const origin = this.#canvasOrigin(canvas);
    for (const mark of this.renderRoot.querySelectorAll<HTMLElement>(selector)) {
      placeMarkOver(mark, this.#markedElement(mark), origin, corner);
    }
  }

  /** The element a mark names, when it is still on the page of the frame the mark was made on. */
  #markedElement(mark: HTMLElement): Element | null {
    const wrapper = this.#previewElement(mark.dataset['preview'] ?? '');
    const element = wrapper ? findAcrossFrames(wrapper, mark.dataset['selector'] ?? '') : null;
    // In a preview iframe, the element is on one page of the frame: another page has another element there.
    const url = mark.dataset['url'];
    return element !== null && (url === undefined || framePage(element) === url) ? element : null;
  }

  #placeBox(selector: string, element: Element | null): void {
    const box = this.renderRoot.querySelector<HTMLElement>(selector);
    const canvas = this.renderRoot.querySelector<HTMLElement>('.canvas');
    if (!box || !canvas) return;
    placeBoxOver(box, element, this.#canvasOrigin(canvas));
  }

  #canvasOrigin(canvas: HTMLElement): { readonly left: number; readonly top: number } {
    const rect = canvas.getBoundingClientRect();
    return {
      left: rect.left + canvas.clientLeft - canvas.scrollLeft,
      top: rect.top + canvas.clientTop - canvas.scrollTop,
    };
  }

  #observeCanvas(): void {
    const canvas = this.renderRoot.querySelector('.canvas');
    if (canvas === this.#observedCanvas || this.#canvasSize === null) return;
    if (this.#observedCanvas !== null) this.#canvasSize.unobserve(this.#observedCanvas);
    this.#observedCanvas = canvas;
    if (canvas !== null) this.#canvasSize.observe(canvas);
  }

  #fitDevice(): void {
    const frame = this.renderRoot.querySelector<HTMLElement>('.frame[data-window="device"]');
    const canvas = frame?.closest('.canvas');
    if (!frame || !(canvas instanceof HTMLElement)) return;
    const frameStyle = getComputedStyle(frame);
    const size = {
      width: parseFloat(frameStyle.getPropertyValue('--device-width')),
      height: parseFloat(frameStyle.getPropertyValue('--device-height')),
    };
    const canvasStyle = getComputedStyle(canvas);
    const width = canvas.clientWidth - parseFloat(canvasStyle.paddingLeft) - parseFloat(canvasStyle.paddingRight);
    const demo = this.#lift?.mode === 'demo';
    const margin = demo ? DEMO_DEVICE_MARGIN * 2 : 0;
    const zoom = deviceZoom(size, {
      width: width - margin,
      ...(demo ? { height: canvas.clientHeight - margin } : {}),
    });
    if (zoom === this.#deviceZoom) return;
    this.#deviceZoom = zoom;
    this.requestUpdate();
  }

  /** A mock's modal dialog opens inside its frame; see `lib/dom/contained-dialog.ts`. */
  #containDialogs(): void {
    for (const wrapper of this.querySelectorAll(':scope > [data-preview-id]')) {
      for (const dialog of wrapper.querySelectorAll('dialog')) {
        containDialog(dialog);
        releaseModalDialog(this, dialog);
      }
    }
  }

  #onToggle = (event: Event): void => {
    const dialog = event.target;
    if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return;
    if (!Array.from(this.children).some((child) => child.hasAttribute('data-preview-id') && child.contains(dialog)))
      return;
    containDialog(dialog);
    releaseModalDialog(this, dialog);
  };

  #previewElement(previewId: string): Element | undefined {
    return Array.from(this.children).find((child) => child.getAttribute('data-preview-id') === previewId);
  }

  /**
   * A preview element's `data-url` overrides the base data, so a mock that moves within its own screen updates the address bar without touching the draft.
   */
  #previewUrls(): ReadonlyMap<string, string> {
    const urls = new Map<string, string>();
    for (const child of this.children) {
      const previewId = child.getAttribute('data-preview-id');
      const url = child.getAttribute('data-url');
      if (previewId !== null && url !== null && url !== '') urls.set(previewId, url);
    }
    return urls;
  }

  /**
   * A link that leads nowhere reads as a dead end, so it is reported once on the console for the author.
   */
  #checkLinks(): void {
    if (this.#linksChecked || this.renderRoot.querySelector('.stage') === null) return;
    this.#linksChecked = true;
    const state = this.derivation.state;
    const problems: string[] = [];
    for (const wrapper of Array.from(this.children)) {
      const previewId = wrapper.getAttribute('data-preview-id');
      if (previewId === null) continue;
      for (const link of wrapper.querySelectorAll('a, [data-dpk-navigate]')) {
        const problem = prototypeLinkProblem(state, {
          href: link.getAttribute('href'),
          navigate: link.getAttribute('data-dpk-navigate'),
        });
        if (problem === null) continue;
        const text = (link.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
        const where = link.getAttribute('data-dpk-navigate') ?? link.getAttribute('href') ?? '(no href)';
        problems.push(`  ${previewId}: <${link.tagName.toLowerCase()}> "${text}" → ${where} (${problem})`);
      }
    }
    this.#warnLinks(problems);
  }

  /**
   * Only a `data-dpk-navigate` link is the prototype's; the rest is the page's own routing.
   */
  #checkFrameLinks(frame: HTMLIFrameElement, doc: Document): void {
    const where = frameAddress(doc.documentElement, document) ?? doc.URL;
    if (this.#framePagesChecked.has(where)) return;
    this.#framePagesChecked.add(where);
    const previewId =
      frame.getAttribute('data-preview-id') ??
      frame.closest('[data-preview-id]')?.getAttribute('data-preview-id') ??
      '?';
    const state = this.derivation.state;
    const problems: string[] = [];
    for (const link of doc.querySelectorAll('[data-dpk-navigate]')) {
      const navigate = link.getAttribute('data-dpk-navigate');
      const problem = prototypeLinkProblem(state, { href: null, navigate });
      if (problem === null) continue;
      const text = (link.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      problems.push(`  ${previewId} @ ${where}: <${link.localName}> "${text}" → ${navigate} (${problem})`);
    }
    this.#warnLinks(problems);
  }

  #warnLinks(problems: readonly string[]): void {
    if (problems.length === 0) return;
    console.warn(
      `[dev-process-kit] <dpk-view-prototype>: ${problems.length} link(s) in the previews lead nowhere. ` +
        'Point each at the screen it opens (data-dpk-navigate="screen=…"); a link that only moves the ' +
        'scenario on can name a step (data-dpk-navigate="step=…") or a user story (data-dpk-navigate="story=…"):\n' +
        problems.join('\n'),
    );
  }

  #setLift(mode: StageLift['mode'] | null): void {
    if (mode === (this.#lift?.mode ?? null)) return;
    const stage = this.renderRoot.querySelector<HTMLElement>('.stage');
    // Going from one lift to the other passes through the page first.
    const height = this.#lift?.height ?? stage?.offsetHeight ?? 0;
    this.#dropLift();
    if (mode !== null) this.#lift = { mode, height };
    // The lifted stage would cover the menu and the notes: they are opened again from the stage.
    this.#actionsOpenOn = null;
    this.#notesOn = null;
    if (mode !== null && this.#uiComment.kind === 'composing') {
      // The top layer stacks in the order things entered it: an open composer
      // would stay beneath the lifted stage, so it is shown again above it.
      closePopover(this.renderRoot.querySelector<HTMLElement>(COMPOSER));
      this.#composerOpen = false;
    }
    this.requestUpdate();
  }

  /** Back into the page; the next render drops the `popover` attribute, which leaves the top layer. */
  #dropLift(): void {
    this.#lift = null;
    this.#liftedStage = null;
  }

  /**
   * Lifts the stage into the top layer, so no ancestor's overflow, transform or stacking
   * context can clip it; without the Popover API the fixed positioning of `.is-maximized` /
   * `.is-demo` alone covers the tab.
   */
  #syncLift(): void {
    const stage = this.renderRoot.querySelector<HTMLElement>('.stage');
    if (this.#lift === null || !stage || typeof stage.showPopover !== 'function') return;
    if (stage === this.#liftedStage) return;
    this.#liftedStage = stage;
    try {
      stage.showPopover();
    } catch {
      /* not in a document yet */
    }
  }

  /** Nothing of the page shows behind the lifted stage, so only the canvas scrolls. */
  #onLiftedWheel = (event: WheelEvent): void => {
    const canvas = this.renderRoot.querySelector('.canvas');
    if (canvas === null || !event.composedPath().includes(canvas)) event.preventDefault();
  };

  #browserFrame(
    context: ViewRenderContext<PrototypeState>,
    m: ReturnType<typeof prototypeMessages>,
  ): Omit<NonNullable<StageControls['browser']>, 'loading'> | null {
    const page = prototypeBrowserPage(context.state, context.navigation);
    this.#browser =
      this.#browser === null
        ? page === null
          ? null
          : startBrowser(page)
        : reduceBrowser(this.#browser, { kind: 'observe', page });
    const sim = this.#browser;
    if (sim === null) return null;
    const entry = activeEntry(sim);
    const covering = entry?.kind !== 'page' && sim.seen !== null;
    if (page === null && !covering) return null;
    const home = prototypeBrowserHome(sim) ?? page;
    return {
      view: presentBrowser(context.state, sim, m, home, this.#previewUrls()),
      shortcuts:
        entry?.kind === 'new-tab'
          ? prototypeNewTabShortcuts(context.state, home).map((shortcut) => ({
              ...shortcut,
              href: context.hashFor(shortcut.page),
            }))
          : [],
      switcher: this.#tabSwitcher,
      send: (command) => this.#onBrowserCommand(command),
    };
  }

  #sendBrowser(intent: BrowserIntent): void {
    if (this.#browser === null) return;
    const next = reduceBrowser(this.#browser, intent);
    if (next === this.#browser) return;
    this.#browser = next;
    const entry = activeEntry(next);
    if (entry?.kind === 'page') this.#goTo(entry.page);
    this.requestUpdate();
  }

  #goTo(page: BrowserPage): void {
    this.navigate({ screen: page.screen ?? null, preview: page.preview ?? null });
  }

  #onBrowserCommand(command: BrowserCommand): void {
    switch (command.kind) {
      case 'reload':
        this.#reload();
        return;
      case 'address':
        this.#openAddress(command.input);
        return;
      case 'back':
      case 'forward':
      case 'new-tab':
        this.#tabSwitcher = false;
        this.#sendBrowser({ kind: command.kind });
        return;
      case 'switcher':
        this.#tabSwitcher = command.open;
        this.requestUpdate();
        return;
      case 'activate':
        this.#tabSwitcher = false;
        this.#focusTab = command.focus === true;
        this.#sendBrowser({ kind: 'activate', id: command.id });
        // The tab was already the active one: nothing redraws, so nothing is left to focus.
        this.requestUpdate();
        return;
      case 'close-tab':
        this.#sendBrowser({ kind: command.kind, id: command.id });
        return;
      case 'visit':
        this.#sendBrowser({ kind: 'visit', page: command.page });
        return;
      default:
        return;
    }
  }

  #openAddress(input: string): void {
    const sim = this.#browser;
    if (sim === null) return;
    const state = this.derivation.state;
    const urls = this.#previewUrls();
    const current =
      presentBrowser(state, sim, prototypeMessages(this.locale), null, urls).url || 'https://page.example.com/';
    const page = prototypePageAt(state, input, current, urls);
    if (page !== null) {
      this.#sendBrowser({ kind: 'visit', page });
      return;
    }
    this.#sendBrowser({ kind: 'unreachable', url: typedAddress(input, current) });
  }

  /**
   * Its forms start over, its dialogs close, it scrolls back to the top, and the mock hears a `dpk-reload` event to reset whatever else it keeps.
   */
  #reload(): void {
    if (this.#pendingReload !== null) return;
    const timer = setTimeout(() => {
      this.#pendingReload = null;
      for (const wrapper of this.#previewWrappers()) {
        const page = frameDocument(wrapper);
        if (page !== null) {
          page.location.reload();
          continue;
        }
        for (const form of wrapper.querySelectorAll('form')) form.reset();
        for (const dialog of wrapper.querySelectorAll('dialog')) dialog.close();
        wrapper.scrollTop = 0;
        wrapper.dispatchEvent(new CustomEvent(RELOAD_EVENT, { bubbles: true }));
      }
      this.renderRoot.querySelector('.browser .viewport')?.scrollTo?.({ top: 0 });
      this.requestUpdate();
    }, RELOAD_MS);
    this.#pendingReload = { page: this.#shownIds.join(' '), timer };
    this.requestUpdate();
  }

  /**
   * Clears browser storage written by the prototyped app (never the kit's own
   * draft or settings), notifies every preview with `dpk-reset-data`, and
   * reloads the previews so the app starts from a clean state.
   */
  async #resetAppData(): Promise<void> {
    const m = prototypeMessages(this.locale);
    const confirmed = await this.confirm({
      title: m.resetDataConfirmTitle,
      body: m.resetDataConfirmBody,
      confirmLabel: m.resetDataConfirmOk,
      cancelLabel: m.resetDataConfirmCancel,
      tone: 'danger',
    });
    if (!confirmed) return;
    await resetAppStorage({ protectedKeys: collectProtectedStorageKeys(this) });
    for (const wrapper of this.#allPreviewWrappers()) {
      wrapper.dispatchEvent(new CustomEvent(RESET_DATA_EVENT, { bubbles: true }));
      const page = frameDocument(wrapper);
      if (page !== null) {
        page.location.reload();
        continue;
      }
      for (const form of wrapper.querySelectorAll('form')) form.reset();
      for (const dialog of wrapper.querySelectorAll('dialog')) dialog.close();
      wrapper.scrollTop = 0;
      wrapper.dispatchEvent(new CustomEvent(RELOAD_EVENT, { bubbles: true }));
    }
    this.renderRoot.querySelector('.browser .viewport')?.scrollTo?.({ top: 0 });
    this.requestUpdate();
  }

  #allPreviewWrappers(): readonly Element[] {
    return [...this.querySelectorAll(':scope > [data-preview-id]')];
  }

  #stopReload(): void {
    if (this.#pendingReload === null) return;
    clearTimeout(this.#pendingReload.timer);
    this.#pendingReload = null;
  }

  /**
   * `target="_blank"`, a Ctrl / Cmd click or a middle click open a new tab; any other click is the shell's to navigate in place.
   */
  #onLinkClick = (event: MouseEvent): void => {
    if (!this.#browserShown || this.#uiComment.kind !== 'off' || this.#browser === null) return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    const link = this.#mockLink(event);
    if (link === null) return;
    const background = event.metaKey || event.ctrlKey || event.button === 1;
    if (!link.blank && !background) return;
    event.preventDefault();
    event.stopPropagation();
    this.#openInTab(link.patch, background);
  };

  /**
   * Only a `data-dpk-navigate` link moves the prototype, and it is heard after the page's own handlers; commenting on the UI the catcher sheet covers the frame.
   */
  #onFrameClick(event: MouseEvent): void {
    if (this.#uiComment.kind !== 'off') return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    const link = this.#mockLink(event, { frame: true });
    if (link === null) return;
    event.preventDefault();
    const background = event.metaKey || event.ctrlKey || event.button === 1;
    if (this.#browserShown && this.#browser !== null && (link.blank || background))
      this.#openInTab(link.patch, background);
    else if (event.type === 'click') this.navigate(link.patch);
  }

  #openInTab(patch: Record<string, string>, background: boolean): void {
    const page = prototypeBrowserPage(this.derivation.state, parseHash(this.hashFor(patch)));
    if (page === null) {
      // A screen outside the browser opens where it is, whatever the link asks.
      if (!background) this.navigate(patch);
      return;
    }
    this.#sendBrowser({ kind: 'open-tab', entry: { kind: 'page', page }, background });
  }

  /**
   * In the page of a preview iframe, only a `data-dpk-navigate` link is the prototype's.
   */
  #mockLink(
    event: Event,
    { frame = false }: { readonly frame?: boolean } = {},
  ): { readonly patch: Record<string, string>; readonly blank: boolean } | null {
    const path = event.composedPath();
    const inPreview =
      frame ||
      path.some(
        (node) => node instanceof Element && node.parentElement === this && node.hasAttribute('data-preview-id'),
      );
    if (!inPreview) return null;
    for (const node of path) {
      // Not `instanceof`: a frame's page has its own `Element`.
      if (!isElementNode(node) || node === this) break;
      const element = node;
      const nav = element.getAttribute('data-dpk-navigate');
      const href = !frame && element instanceof HTMLAnchorElement ? element.getAttribute('href') : null;
      const target = nav ?? (href?.startsWith('#') ? href : null);
      if (target === null) continue;
      const hash = nav !== null && !nav.includes('=') ? `step=${nav}` : target;
      return { patch: { ...parseHash(hash) }, blank: element.getAttribute('target') === '_blank' };
    }
    return null;
  }

  #hasPreviewContent(previewId: string): boolean {
    return Array.from(this.querySelectorAll('[data-preview-id]')).some(
      (element) => element.getAttribute('data-preview-id') === previewId,
    );
  }
}

export const definePrototypeElement = (): void => {
  if (!customElements.get('dpk-view-prototype')) customElements.define('dpk-view-prototype', DpkViewPrototype);
};
