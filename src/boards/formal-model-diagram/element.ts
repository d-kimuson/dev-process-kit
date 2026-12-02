import { clamp } from 'es-toolkit/math';
import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';

import { defineCode } from '../../components/code/index';
import { defineTagFilter } from '../../components/tag-filter/index';
import { COMMENT_SUBMIT_EVENT } from '../../core/events';
import { REVEAL_TARGET_EVENT } from '../../core/shell/reveal';
import { ChangedSignature } from '../../core/signature';
import { BoardChromeBase } from '../base/element';
import { formalModelMessages } from './messages';
import { EMPTY_FORMAL_MODEL, parseFormalModel, type FormalModelData, type FormalModelSelection } from './model';
import {
  DRAWER,
  clampDrawer,
  currentPane,
  deriveAction,
  drawerKeyWidth,
  drawerLimit,
  focusBox,
  layoutWorld,
  machineJson,
  nextPane,
  panesOf,
  parseErd,
  presentActionDetail,
  presentActions,
  presentCode,
  presentStates,
  presentToolbar,
  presentWorld,
  sameErd,
  splitTagState,
  targetsOf,
  type DerivedAction,
  type Erd,
  type Pane,
  type WorldLayout,
} from './present';
import {
  renderCode,
  renderShell,
  renderStates,
  renderToolbar,
  type ShellHandlers,
  type ToolbarHandlers,
} from './render/board';
import { renderControls, renderOverlay, type ControlsHandlers, type OverlayHandlers } from './render/drawer';
import { renderWorld, type CommentRef, type WorldHandlers } from './render/world';
import { formalModelStyles } from './styles';

const PANE_CONVERTER = {
  fromAttribute: (value: string | null): Pane => (value === 'states' ? 'states' : value === 'code' ? 'code' : 'model'),
  toAttribute: (value: Pane): string => value,
};

const PARAMS_KEY = 'dpk-formal-model-diagram:action-params';

const readParams = (): boolean => {
  try {
    return globalThis.localStorage?.getItem(PARAMS_KEY) !== 'closed';
  } catch {
    return true;
  }
};

const writeParams = (open: boolean): void => {
  try {
    globalThis.localStorage?.setItem(PARAMS_KEY, open ? 'open' : 'closed');
  } catch {
    // A blocked storage only loses the remembered preference.
  }
};

type CanvasPanel = HTMLElement & {
  contentWidth: number | null;
  contentHeight: number | null;
  readonly view: { readonly scale: number };
  fitTo(box: { x: number; y: number; width: number; height: number }): void;
  apply(): void;
  resetView(): void;
};

/**
 * `<dpk-board-formal-model-diagram>` — a formal model read three ways.
 *
 * Model: a pan/zoom canvas with one framed column of model cards per Bounded
 * Context and the cross-model invariants in a band under them, and the
 * Actions docked as a drawer over the canvas's right edge. Picking an action
 * marks the fields it reads (R) and writes (W) and the invariants its writes
 * can break; picking a card, a field or an invariant marks what it touches.
 * State diagram: each state machine drawn by `dpk-board-state-diagram`.
 * Code: the formal source itself. All three panes stay in the DOM, so their
 * comment anchors and the nested boards survive a switch.
 */
export class DpkBoardFormalModelDiagram extends BoardChromeBase<FormalModelData, FormalModelSelection> {
  protected boardName(): string {
    return 'formal-model-diagram';
  }

  static override styles: CSSResultGroup = formalModelStyles;

  static override properties = {
    ...BoardChromeBase.properties,
    pane: { type: String, converter: PANE_CONVERTER },
  };

  /** The pane the author opens on (`model` by default). The reader's own pick is not recorded. */
  declare pane: Pane;

  #pane: Pane | null = null;
  #showExpr = false;
  #bcFrames = true;
  #showParams = readParams();
  #drawerOpen = true;
  #drawerWidth: number = DRAWER.initial;
  #dragPointer: number | null = null;
  #dragStartWidth = 0;
  #panelWidth = 0;
  #hoveredAction: string | null = null;
  #detailAction: string | null = null;
  #lockedErd: Erd | null = null;
  #hoveredErd: Erd | null = null;
  #search = '';
  #searchTimer = 0;
  #pressInDrawer = false;

  #layout: WorldLayout | null = null;
  #heights = '';
  #viewed = false;
  #resize: ResizeObserver | null = null;
  #canvasResize: ResizeObserver | null = null;
  #derived = new Map<string, DerivedAction>();
  #derivedFrom: FormalModelData | null = null;

  #machineJson = new Map<string, string>();
  #machineSignature = '';
  #nestedTargets: readonly CommentTargetOption[] = [];
  readonly #nestedSignature = new ChangedSignature();

  constructor() {
    super();
    this.pane = 'model';
  }

  override connectedCallback(): void {
    defineCode();
    defineTagFilter();
    super.connectedCallback();
    this.#buildMachineJson();
    this.addEventListener(COMMENT_SUBMIT_EVENT, this.#onNestedComment);
    this.addEventListener(REVEAL_TARGET_EVENT, this.#onRevealTarget);
    document.addEventListener('pointerdown', this.#onDocumentPointerDown, true);
    document.addEventListener('keydown', this.#onDocumentKeydown, true);
    void document.fonts?.ready.then(() => {
      this.#heights = '';
      this.requestUpdate();
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener(COMMENT_SUBMIT_EVENT, this.#onNestedComment);
    this.removeEventListener(REVEAL_TARGET_EVENT, this.#onRevealTarget);
    document.removeEventListener('pointerdown', this.#onDocumentPointerDown, true);
    document.removeEventListener('keydown', this.#onDocumentKeydown, true);
    this.#resize?.disconnect();
    this.#resize = null;
    this.#canvasResize?.disconnect();
    this.#canvasResize = null;
    window.clearTimeout(this.#searchTimer);
  }

  /**
   * A nested state diagram has no draft of its own, so its composer emits a
   * cancelable `dpk-comment-submit` that nothing in its own tree accepts. When
   * this board is a page's content it records that submission in the page's
   * draft and cancels the event; embedded in a view, the view handles it.
   */
  readonly #onNestedComment = (event: Event): void => {
    if (this.board === null || !(event instanceof CustomEvent) || !event.cancelable) return;
    const detail: unknown = event.detail;
    if (typeof detail !== 'object' || detail === null) return;
    const { target, body } = detail as { target?: unknown; body?: unknown };
    if (typeof target !== 'string' || typeof body !== 'string') return;
    if (!this.commentTargets.some((option) => option.value === target)) return;
    if (this.api.comment(target, body).ok) event.preventDefault();
  };

  protected override parseData(input: unknown): FormalModelData {
    return parseFormalModel(input);
  }

  protected override emptyData(): FormalModelData {
    return EMPTY_FORMAL_MODEL;
  }

  protected override defaultHeading(): string {
    return formalModelMessages(this.locale).paneModel;
  }

  protected override shellClass(): string {
    return 'qc-panel';
  }

  protected override isEmpty(): boolean {
    return this.items().models.length === 0;
  }

  protected override emptyMessage(): string {
    return formalModelMessages(this.locale).empty;
  }

  protected override tagItems(): readonly (readonly string[])[] {
    const data = this.items();
    return [...data.models, ...data.invariants, ...data.actions].map((item) => item.tags);
  }

  protected override commentItems(): readonly CommentTargetOption[] {
    return targetsOf(this.items(), formalModelMessages(this.locale)).map((target) => ({
      value: this.commentRef(target.kind, ...target.segments),
      label: target.label,
    }));
  }

  /**
   * As a page's content the page reads only this board's snapshot, not its
   * shadow root, so the nested state diagrams' targets are folded in here and
   * the snapshot is re-published after each render (see `updated`).
   */
  override get commentTargets(): readonly CommentTargetOption[] {
    const own = super.commentTargets;
    if (this.board === null) return own;
    return [...own, ...this.#nestedTargets];
  }

  protected override updated(): void {
    super.updated();
    this.#observePanel();
    this.#relayout();
    this.#positionTooltip();
    if (this.board === null) return;
    const nested = [...this.renderRoot.querySelectorAll<Element>('dpk-board-state-diagram')].flatMap((board) => {
      const targets: unknown = Reflect.get(board, 'commentTargets');
      return Array.isArray(targets) ? (targets as readonly CommentTargetOption[]) : [];
    });
    if (!this.#nestedSignature.accept(nested)) return;
    this.#nestedTargets = nested;
    const provider = this.id !== '' ? this.id : (this.board ?? this.tagName.toLowerCase());
    this.controller.setComponentSnapshot({
      targets: [...this.commentTargets],
      providers: [{ id: provider, results: this.elementActionResults }],
    });
  }

  protected override refreshContent(): void {
    const machines = this.items().machines;
    const signature = JSON.stringify(machines);
    if (signature === this.#machineSignature) return;
    this.#machineSignature = signature;
    this.#buildMachineJson();
  }

  /** The JSON child each nested state diagram reads, kept until the machines change. */
  #buildMachineJson(): void {
    this.#machineJson = new Map(this.items().machines.map((machine) => [machine.id, machineJson(machine)]));
  }

  // ------------------------------------------------------------------ state

  #actionOf(id: string | null): DerivedAction | null {
    const data = this.items();
    if (this.#derivedFrom !== data) {
      this.#derivedFrom = data;
      this.#derived = new Map(data.actions.map((action) => [action.id, deriveAction(data, action)]));
    }
    return id === null ? null : (this.#derived.get(id) ?? null);
  }

  get #lockedAction(): string | null {
    return this.selection?.kind === 'action' ? this.selection.id : null;
  }

  #panel(): CanvasPanel | null {
    return this.renderRoot.querySelector<CanvasPanel>('dpk-dialog-panel');
  }

  #currentPane(): Pane {
    return currentPane(panesOf(this.items()), this.#pane ?? this.pane);
  }

  async #selectPane(pane: Pane, focus: boolean = true): Promise<void> {
    if (pane === this.#currentPane()) return;
    this.#pane = pane;
    this.requestUpdate();
    if (!focus) return;
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(`#fm-tab-${pane}`)?.focus();
  }

  /** The pane the target is drawn in, from where it sits: the panes that are not Model carry their own id. */
  #paneHolding(path: readonly EventTarget[]): Pane {
    for (const pane of ['states', 'code'] as const) {
      const holder = this.renderRoot.querySelector(`#fm-pane-${pane}`);
      if (holder !== null && path.includes(holder)) return pane;
    }
    return 'model';
  }

  /**
   * Opens the pane a target lives in before the reveal scrolls to it
   * (`dpk-reveal-target`): a comment on a state node or on the source moves the
   * reader to that pane. The pick is still the reader's view state, not a
   * draft action, and the pane switch does not take focus from the review.
   */
  readonly #onRevealTarget = (event: Event): void => {
    const pane = this.#paneHolding(event.composedPath());
    if (pane === this.#currentPane() || !panesOf(this.items()).includes(pane)) return;
    event.preventDefault();
    void this.#selectPane(pane, false);
  };

  readonly #onPaneKeydown = (event: KeyboardEvent): void => {
    const next = nextPane(event.key, this.#currentPane(), panesOf(this.items()));
    if (next === null) return;
    event.preventDefault();
    void this.#selectPane(next);
  };

  #clearSelection(): void {
    this.#hoveredAction = null;
    this.#detailAction = null;
    this.#lockedErd = null;
    this.#hoveredErd = null;
    if (this.#lockedAction !== null) this.select(null);
    this.requestUpdate();
  }

  #pickErd(erd: Erd | null): void {
    if (erd === null) return;
    this.#lockedErd = sameErd(this.#lockedErd, erd) ? null : erd;
    this.#hoveredErd = null;
    this.#hoveredAction = null;
    this.#detailAction = null;
    if (this.#lockedAction !== null) this.select(null);
    this.requestUpdate();
  }

  #lockAction(id: string | null): void {
    this.#hoveredAction = null;
    this.#lockedErd = null;
    this.#hoveredErd = null;
    this.select(id === null ? null : { kind: 'action', id });
    this.requestUpdate();
  }

  readonly #onTagFilter = (event: CustomEvent<{ active: readonly string[]; match: 'all' | 'any' }>): void => {
    event.stopPropagation();
    const before = splitTagState(this.tagFilter).bcFocus.join(',');
    this.tagFilter = { active: event.detail.active, match: event.detail.match };
    const focus = splitTagState(this.tagFilter).bcFocus;
    if (focus.join(',') === before) return;
    void this.updateComplete.then(() => {
      if (focus.length > 0) this.#fitFocus();
      else window.setTimeout(() => this.#panel()?.resetView(), 0);
    });
  };

  readonly #onSearchInput = (event: Event): void => {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    window.clearTimeout(this.#searchTimer);
    this.#searchTimer = window.setTimeout(() => {
      this.#search = value;
      this.requestUpdate();
    }, 110);
  };

  // ------------------------------------------------------------- the camera

  #drawerWidthNow(): number {
    if (!this.#drawerOpen) return 0;
    return this.renderRoot.querySelector<HTMLElement>('.qc-drawer')?.offsetWidth ?? 0;
  }

  /**
   * Fits the focus into what the reader can see. With the drawer docked the
   * box grows right by `drawerWidth / scale` world pixels, read back from the
   * panel after each attempt, so the focused BC lands beside the drawer.
   */
  #fitFocus(): void {
    const panel = this.#panel();
    if (panel === null || this.#layout === null) return;
    const box = focusBox(this.#layout, splitTagState(this.tagFilter).bcFocus);
    const drawer = this.#drawerWidthNow();
    if (drawer <= 0) {
      panel.fitTo(box);
      return;
    }
    let padded = box;
    for (let step = 0; step < 3; step += 1) {
      panel.fitTo(padded);
      const scale = panel.view.scale;
      if (!scale) break;
      padded = { ...box, width: box.width + drawer / scale };
    }
    panel.fitTo(padded);
  }

  #hasFocus(): boolean {
    return splitTagState(this.tagFilter).bcFocus.length > 0;
  }

  #setDrawerWidth(px: number, refit = false): void {
    this.#drawerWidth = clampDrawer(px, this.#panelWidth);
    this.requestUpdate();
    if (!refit || !this.#drawerOpen || !this.#hasFocus()) return;
    void this.updateComplete.then(() => {
      this.#fitFocus();
      window.requestAnimationFrame(() => this.#fitFocus());
    });
  }

  #setDrawerOpen(open: boolean): void {
    this.#drawerOpen = open;
    this.requestUpdate();
    void this.updateComplete.then(() =>
      window.requestAnimationFrame(() => {
        this.#panel()?.apply();
        if (this.#hasFocus()) this.#fitFocus();
      }),
    );
  }

  #observePanel(): void {
    const panel = this.#panel();
    if (panel !== null && this.#resize === null && typeof ResizeObserver !== 'undefined') {
      this.#resize = new ResizeObserver(() => this.#handleResize());
      this.#resize.observe(panel);
    }
    const canvas = panel?.shadowRoot?.querySelector('[part~="canvas"]');
    if (canvas && this.#canvasResize === null && typeof ResizeObserver !== 'undefined') {
      this.#canvasResize = new ResizeObserver(() => this.#positionTooltip());
      this.#canvasResize.observe(canvas);
    }
  }

  #handleResize(): void {
    const panel = this.#panel();
    if (panel === null || panel.clientWidth < 8) return;
    if (panel.clientWidth !== this.#panelWidth) {
      this.#panelWidth = panel.clientWidth;
      this.#drawerWidth = clampDrawer(this.#drawerWidth, this.#panelWidth);
      this.requestUpdate();
    }
    if (this.#currentPane() !== 'model') return;
    panel.apply();
    if (this.#hasFocus()) this.#fitFocus();
    this.#positionTooltip();
  }

  /**
   * Stacks the cards from their measured heights. Only geometry: the cards
   * render at the positions of the last layout, and a change in any height
   * (the Quint expressions shown, a font loaded) lays them out again.
   */
  #relayout(): void {
    if (this.#currentPane() !== 'model') return;
    const panel = this.#panel();
    const world = this.renderRoot.querySelector<HTMLElement>('.qc-world');
    if (panel === null || world === null || panel.clientWidth < 8) return;
    const cards = [...world.querySelectorAll<HTMLElement>('[data-model]')];
    if (cards.some((card) => card.offsetHeight === 0)) return;
    const band = world.querySelector<HTMLElement>('.qc-cross-band');
    const heights = new Map(cards.map((card) => [card.dataset['model'] ?? '', card.offsetHeight]));
    const bandHeight = band?.offsetHeight ?? 0;
    const signature = JSON.stringify([...heights, bandHeight]);
    if (signature === this.#heights) return;
    this.#heights = signature;
    const data = this.items();
    this.#layout = layoutWorld(data, (id) => heights.get(id) ?? 0, bandHeight);
    panel.contentWidth = Math.ceil(this.#layout.world.w);
    panel.contentHeight = Math.ceil(this.#layout.world.h);
    this.requestUpdate();
    const first = !this.#viewed;
    this.#viewed = true;
    window.setTimeout(() => {
      if (this.#hasFocus()) this.#fitFocus();
      else if (first) panel.resetView();
      else panel.apply();
      this.#positionTooltip();
    }, 0);
  }

  // ----------------------------------------------------------- the pointer

  readonly #onDocumentPointerDown = (event: PointerEvent): void => {
    const path = event.composedPath();
    const drawer = this.renderRoot.querySelector('.qc-drawer');
    const tooltip = this.renderRoot.querySelector('.qc-tooltip');
    this.#pressInDrawer = (drawer !== null && path.includes(drawer)) || (tooltip !== null && path.includes(tooltip));
  };

  readonly #onDocumentKeydown = (): void => {
    this.#pressInDrawer = false;
  };

  readonly #onDismiss = (event: Event): void => {
    if (this.#pressInDrawer) {
      event.preventDefault();
      return;
    }
    if (this.#lockedAction === null && this.#lockedErd === null) return;
    this.#clearSelection();
    event.preventDefault();
  };

  readonly #onPanelKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    const input = event.composedPath()[0];
    if (input instanceof HTMLInputElement && input.type === 'search' && input.value !== '') {
      input.value = '';
      window.clearTimeout(this.#searchTimer);
      this.#search = '';
      this.requestUpdate();
      event.preventDefault();
      return;
    }
    if (this.#lockedAction === null && this.#lockedErd === null) return;
    this.#clearSelection();
    event.preventDefault();
  };

  readonly #onMaximize = (): void => {
    this.closeComposer();
    window.requestAnimationFrame(() => {
      this.#panel()?.apply();
      if (this.#hasFocus()) this.#fitFocus();
      this.#positionTooltip();
    });
  };

  readonly #onWorldOver = (event: Event): void => {
    const hit = closestIn(event.target, '[data-erd]');
    if (hit === null) {
      if (this.#hoveredErd !== null && this.#lockedAction === null && this.#lockedErd === null) {
        this.#hoveredErd = null;
        this.requestUpdate();
      }
      return;
    }
    if (this.#lockedErd !== null || this.#lockedAction !== null) return;
    const next = parseErd(hit.dataset['erd']);
    if (sameErd(this.#hoveredErd, next)) return;
    this.#hoveredErd = next;
    this.requestUpdate();
  };

  readonly #onWorldLeave = (): void => {
    if (this.#lockedErd !== null || this.#lockedAction !== null || this.#hoveredErd === null) return;
    this.#hoveredErd = null;
    this.requestUpdate();
  };

  readonly #onWorldClick = (event: Event): void => {
    const hit = closestIn(event.target, '[data-erd]');
    if (hit !== null) this.#pickErd(parseErd(hit.dataset['erd']));
  };

  readonly #onWorldKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const hit = closestIn(event.target, '[data-erd]');
    if (hit === null) return;
    event.preventDefault();
    this.#pickErd(parseErd(hit.dataset['erd']));
  };

  readonly #onListOver = (event: Event): void => {
    if (this.#lockedAction !== null) return;
    const item = closestIn(event.target, '[data-action]');
    const id = item?.dataset['action'];
    if (id === undefined || id === this.#hoveredAction) return;
    this.#hoveredAction = id;
    this.requestUpdate();
  };

  readonly #onListLeave = (): void => {
    if (this.#lockedAction !== null || this.#hoveredAction === null) return;
    this.#hoveredAction = null;
    this.requestUpdate();
  };

  #onActionClick(id: string): void {
    this.#detailAction = null;
    this.#lockAction(this.#lockedAction === id ? null : id);
  }

  #onDetailClick(event: Event, id: string): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.#detailAction === id) {
      this.#detailAction = null;
      this.requestUpdate();
      return;
    }
    this.#detailAction = id;
    this.#lockAction(id);
  }

  readonly #onResizeDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    event.stopPropagation();
    this.#dragPointer = event.pointerId;
    this.#dragStartWidth = this.#drawerWidth;
    const handle = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    handle?.classList.add('is-dragging');
    this.renderRoot.querySelector('.qc-drawer')?.classList.add('is-resizing');
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';
    try {
      handle?.setPointerCapture(event.pointerId);
    } catch {
      // Capture is a convenience; the drag still follows pointermove.
    }
  };

  readonly #onResizeMove = (event: PointerEvent): void => {
    if (this.#dragPointer === null || event.pointerId !== this.#dragPointer) return;
    const panel = this.#panel();
    if (panel === null) return;
    this.#setDrawerWidth(panel.getBoundingClientRect().right - event.clientX);
    event.preventDefault();
  };

  readonly #onResizeEnd = (event: Event): void => {
    event.stopPropagation();
    if (this.#dragPointer === null) return;
    this.#dragPointer = null;
    this.renderRoot.querySelector('.qc-drawer-resize')?.classList.remove('is-dragging');
    this.renderRoot.querySelector('.qc-drawer')?.classList.remove('is-resizing');
    document.body.style.removeProperty('cursor');
    document.body.style.removeProperty('user-select');
    this.#setDrawerWidth(this.#drawerWidth, this.#drawerWidth !== this.#dragStartWidth);
  };

  readonly #onResizeKeydown = (event: KeyboardEvent): void => {
    const next = drawerKeyWidth(event.key, event.shiftKey, this.#drawerWidth, this.#panelWidth);
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    this.#setDrawerWidth(next, true);
  };

  readonly #onResizeDblClick = (event: Event): void => {
    event.preventDefault();
    event.stopPropagation();
    this.#setDrawerWidth(DRAWER.initial, true);
  };

  /**
   * The detail hangs off the Action list inside the drawer's bounds. It
   * prefers the space below its row and flips above only when that space is
   * the shorter one; a caret ties it to the row's detail button.
   */
  #positionTooltip(): void {
    const tooltip = this.renderRoot.querySelector<HTMLElement>('.qc-tooltip');
    const caret = this.renderRoot.querySelector<HTMLElement>('.qc-detail-caret');
    const wrap = this.renderRoot.querySelector<HTMLElement>('.qc-action-list-wrap');
    const panel = this.#panel();
    if (tooltip === null || caret === null || wrap === null || panel === null) return;
    const id = this.#detailAction;
    const row =
      id === null ? null : this.renderRoot.querySelector<HTMLElement>(`.qc-action-row[data-row="${CSS.escape(id)}"]`);
    if (id === null || !this.#drawerOpen || row === null || row.hidden || this.#currentPane() !== 'model') {
      tooltip.hidden = true;
      caret.hidden = true;
      return;
    }
    tooltip.hidden = false;
    const canvasRect = (panel.shadowRoot?.querySelector('[part~="canvas"]') ?? panel).getBoundingClientRect();
    const gap = 6;
    const item = row.querySelector<HTMLElement>('[data-action]') ?? row;
    const listTop = wrap.getBoundingClientRect().top - canvasRect.top;
    const listBottom = canvasRect.height - 12;
    const rowRect = item.getBoundingClientRect();
    const rowTop = rowRect.top - canvasRect.top;
    const rowBottom = rowRect.bottom - canvasRect.top;
    const placeCaret = (top: number): void => {
      const button = row.querySelector<HTMLElement>('[data-action-detail]') ?? item;
      const buttonRect = button.getBoundingClientRect();
      const height = tooltip.offsetHeight;
      const side = top >= rowBottom ? 'up' : top + height <= rowTop ? 'down' : null;
      if (side === null) {
        caret.hidden = true;
        return;
      }
      const left = tooltip.offsetLeft;
      const width = tooltip.offsetWidth;
      const wanted = buttonRect.left + buttonRect.width / 2 - canvasRect.left;
      const x = Math.round(clamp(wanted, left + 14, left + width - 14));
      const edge = side === 'up' ? top : top + height;
      caret.hidden = false;
      caret.dataset['side'] = side;
      caret.style.left = `${x}px`;
      caret.style.top = `${Math.round(edge - 5)}px`;
      tooltip.style.transformOrigin = `${x}px ${side === 'up' ? 0 : height}px`;
    };
    tooltip.style.maxHeight = `${Math.max(140, Math.floor(listBottom - listTop - 12))}px`;
    if (rowBottom <= listTop || rowTop >= listBottom) {
      const top = Math.round(listTop + 8);
      tooltip.style.maxHeight = `${Math.max(140, Math.floor(listBottom - top))}px`;
      tooltip.style.top = `${top}px`;
      caret.hidden = true;
      return;
    }
    const spaceBelow = listBottom - (rowBottom + gap);
    const spaceAbove = rowTop - gap - (listTop + 6);
    const naturalHeight = tooltip.scrollHeight;
    if (spaceBelow >= Math.min(naturalHeight, 220) || spaceBelow >= spaceAbove) {
      const top = Math.max(listTop + 6, rowBottom + gap);
      tooltip.style.maxHeight = `${Math.max(140, Math.floor(listBottom - top))}px`;
      tooltip.style.top = `${Math.round(top)}px`;
      placeCaret(Math.round(top));
      return;
    }
    tooltip.style.maxHeight = `${Math.max(140, Math.floor(spaceAbove))}px`;
    const top = Math.round(Math.max(listTop + 6, rowTop - gap - tooltip.offsetHeight));
    tooltip.style.top = `${top}px`;
    placeCaret(top);
  }

  // ------------------------------------------------------------------- view

  readonly #ref: CommentRef = (kind, ...segments) => this.commentRef(kind, ...segments);

  readonly #shellHandlers: ShellHandlers = {
    maximize: () => this.#onMaximize(),
    dismiss: (event) => this.#onDismiss(event),
    keydown: (event) => this.#onPanelKeydown(event),
  };

  readonly #toolbarHandlers: ToolbarHandlers = {
    selectPane: (pane) => void this.#selectPane(pane),
    paneKeydown: (event) => this.#onPaneKeydown(event),
    tagFilter: (event) => this.#onTagFilter(event),
    search: (event) => this.#onSearchInput(event),
  };

  readonly #worldHandlers: WorldHandlers = {
    ref: this.#ref,
    over: (event) => this.#onWorldOver(event),
    leave: () => this.#onWorldLeave(),
    click: (event) => this.#onWorldClick(event),
    keydown: (event) => this.#onWorldKeydown(event),
  };

  readonly #controlsHandlers: ControlsHandlers = {
    toggleDrawer: () => this.#setDrawerOpen(!this.#drawerOpen),
    toggleFrames: () => {
      this.#bcFrames = !this.#bcFrames;
      this.requestUpdate();
    },
    toggleExpr: () => {
      this.#showExpr = !this.#showExpr;
      this.requestUpdate();
    },
    clearSelection: () => this.#clearSelection(),
  };

  readonly #overlayHandlers: OverlayHandlers = {
    ref: this.#ref,
    stop: (event) => event.stopPropagation(),
    resizeDown: (event) => this.#onResizeDown(event),
    resizeMove: (event) => this.#onResizeMove(event),
    resizeEnd: (event) => this.#onResizeEnd(event),
    resizeKeydown: (event) => this.#onResizeKeydown(event),
    resizeDblClick: (event) => this.#onResizeDblClick(event),
    toggleParams: () => {
      this.#showParams = !this.#showParams;
      writeParams(this.#showParams);
      this.requestUpdate();
    },
    closeDrawer: () => this.#setDrawerOpen(false),
    listScroll: () => this.#positionTooltip(),
    listOver: (event) => this.#onListOver(event),
    listLeave: () => this.#onListLeave(),
    actionClick: (id) => this.#onActionClick(id),
    detailClick: (event, id) => this.#onDetailClick(event, id),
    closeDetail: () => {
      this.#detailAction = null;
      this.requestUpdate();
    },
  };

  protected override render(): TemplateResult {
    this.prepareRender();
    const m = formalModelMessages(this.locale);
    const data = this.items();
    const current = this.#currentPane();
    const ready = this.dataError === null && !this.isEmpty();
    const canvas = ready && current === 'model';
    return renderShell(
      {
        pane: ready ? current : 'none',
        showExpr: this.#showExpr,
        showParams: this.#showParams,
        drawer: canvas && this.#drawerOpen,
        drawerWidth: this.#drawerWidth,
        chrome: this.panelChrome(),
        canvas,
        frameControls: this.frameControls,
        heading: this.heading ?? this.defaultHeading(),
        toolbar: renderToolbar(
          presentToolbar(data, {
            current,
            ready,
            chromeless: this.chromeless,
            tagFilter: this.tagFilter,
            search: this.#search,
          }),
          m,
          this.#toolbarHandlers,
        ),
        notice:
          this.dataError !== null
            ? { kind: 'error', error: this.dataError }
            : this.isEmpty()
              ? { kind: 'empty', text: this.emptyMessage() }
              : null,
        panes: ready ? this.#renderPanes(data, current, canvas) : [],
        selection: this.renderSelection(),
      },
      m,
      this.#shellHandlers,
    );
  }

  #renderPanes(data: FormalModelData, current: Pane, canvas: boolean): readonly (TemplateResult | typeof nothing)[] {
    const m = formalModelMessages(this.locale);
    const query = this.#search.trim().toLowerCase();
    const erd = this.#lockedErd ?? this.#hoveredErd;
    const world = presentWorld(data, this.#layout, {
      query,
      tagFilter: this.tagFilter,
      action: this.#actionOf(this.#lockedAction ?? this.#hoveredAction),
      erd,
      locked: this.#lockedErd,
    });
    const states = presentStates(data, this.id !== '' ? this.id : this.board, this.#machineJson);
    const code = presentCode(data);
    return [
      renderWorld(world, { hidden: current !== 'model', frames: this.#bcFrames }, m, this.#worldHandlers),
      states === null ? nothing : renderStates(states, current !== 'states', m, this.#ref),
      code === null ? nothing : renderCode(code, current !== 'code', this.#ref),
      canvas
        ? renderControls(
            {
              drawerOpen: this.#drawerOpen,
              frames: this.#bcFrames,
              showExpr: this.#showExpr,
              picked: this.#lockedAction !== null || this.#lockedErd !== null,
            },
            m,
            this.#controlsHandlers,
          )
        : nothing,
      canvas
        ? renderOverlay(
            {
              drawerOpen: this.#drawerOpen,
              drawerWidth: this.#drawerWidth,
              drawerLimit: drawerLimit(this.#panelWidth),
              showParams: this.#showParams,
              actions: presentActions(data, (id) => this.#actionOf(id), {
                query,
                tagFilter: this.tagFilter,
                locked: this.#lockedAction,
                hovered: this.#hoveredAction,
                erd,
              }),
              detailAction: this.#detailAction,
              detail: presentActionDetail(this.#actionOf(this.#detailAction), m),
            },
            m,
            this.#overlayHandlers,
          )
        : nothing,
    ];
  }
}

const closestIn = (target: EventTarget | null, selector: string): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>(selector) : null;
