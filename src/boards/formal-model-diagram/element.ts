import { clamp } from 'es-toolkit/math';
import { html, nothing, svg, type CSSResultGroup, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { CommentTargetOption } from '../../core/types';

import { defineCode } from '../../components/code/index';
import { defineTagFilter } from '../../components/tag-filter/index';
import { REVEAL_TARGET_EVENT } from '../../core/shell/reveal';
import { ChangedSignature } from '../../core/signature';
import { BoardChromeBase } from '../base/element';
import { formalModelMessages, type FormalModelMessages } from './messages';
import {
  EMPTY_FORMAL_MODEL,
  parseFormalModel,
  type Action,
  type Field,
  type FormalModelData,
  type FormalModelSelection,
  type Invariant,
  type Machine,
  type Model,
  type Step,
} from './model';
import {
  DRAWER,
  WORLD,
  accessLabel,
  actionMatches,
  actionParams,
  aggregateNameOf,
  anchorMarks,
  clampDrawer,
  crossInvariants,
  currentPane,
  deriveAction,
  drawerKeyWidth,
  drawerLimit,
  fieldMatches,
  focusBox,
  innerType,
  invariantMatches,
  labelPasses,
  layoutWorld,
  localInvariants,
  machineMeta,
  modelMatches,
  modelSum,
  nextPane,
  panesOf,
  refModels,
  splitTagState,
  statelessModels,
  sumOf,
  tagOptions,
  targetsOf,
  worldWidth,
  type AnchorMark,
  type DerivedAction,
  type Pane,
  type Sum,
  type WorldLayout,
} from './present';
import { formalModelStyles } from './styles';

const PANE_CONVERTER = {
  fromAttribute: (value: string | null): Pane => (value === 'states' ? 'states' : value === 'code' ? 'code' : 'model'),
  toAttribute: (value: Pane): string => value,
};

/** Drops the keys whose value is `null` (an optional field the nested schema would reject as `null`). */
const omitNull = (value: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== null));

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

/** A picked canvas element: a model card, a field row or an invariant. */
type Erd = { readonly type: 'model' | 'field' | 'inv'; readonly id: string };

const parseErd = (value: string | undefined): Erd | null => {
  if (value === undefined) return null;
  const at = value.indexOf(':');
  const type = value.slice(0, at);
  return type === 'model' || type === 'field' || type === 'inv' ? { type, id: value.slice(at + 1) } : null;
};

const sameErd = (a: Erd | null, b: Erd | null): boolean =>
  a !== null && b !== null && a.type === b.type && a.id === b.id;

type CanvasPanel = HTMLElement & {
  contentWidth: number | null;
  contentHeight: number | null;
  readonly view: { readonly scale: number };
  fitTo(box: { x: number; y: number; width: number; height: number }): void;
  apply(): void;
  resetView(): void;
};

const modelIcon = svg`<svg class="qc-model-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="2"></rect><path d="M2 6.2h12M6.4 6.2v7.3"></path></svg>`;
const invIcon = svg`<svg class="qc-inv-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M8 2.2 13 4v4.1c0 2.6-2 4.4-5 5.7-3-1.3-5-3.1-5-5.7V4z"></path></svg>`;
const detailIcon = svg`<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="5.15"></circle><path d="M7 6.3v3.5"></path><path d="M7 4.2h.01"></path></svg>`;
const closeIcon = svg`<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M3.8 3.8l6.4 6.4"></path><path d="M10.2 3.8l-6.4 6.4"></path></svg>`;
const searchIcon = svg`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="4.4"></circle><path d="M10.4 10.4 14 14"></path></svg>`;
const drawerIcon = svg`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="1.8" y="2.5" width="12.4" height="11" rx="2"></rect><path d="M10 2.5v11"></path></svg>`;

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
    this.addEventListener('dpk-comment-submit', this.#onNestedComment);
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
    this.removeEventListener('dpk-comment-submit', this.#onNestedComment);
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

  /** The JSON child each nested state diagram reads: the shape `dpk-board-state-diagram` parses. */
  #buildMachineJson(): void {
    const next = new Map<string, string>();
    for (const machine of this.items().machines) {
      next.set(
        machine.id,
        JSON.stringify({
          states: machine.states.map((state) => omitNull({ ...state })),
          transitions: machine.transitions.map((transition) => omitNull({ ...transition })),
        }),
      );
    }
    this.#machineJson = next;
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

  readonly #stop = (event: Event): void => event.stopPropagation();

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

  protected override render(): TemplateResult {
    this.prepareRender();
    const m = formalModelMessages(this.locale);
    const data = this.items();
    const current = this.#currentPane();
    const ready = this.dataError === null && !this.isEmpty();
    const canvas = ready && current === 'model';
    const drawer = canvas && this.#drawerOpen;
    return html`
      <div
        class="qc-root"
        data-pane=${ready ? current : 'none'}
        data-show-expr=${this.#showExpr ? 'true' : 'false'}
        data-qc-params=${this.#showParams ? 'open' : 'closed'}
      >
        <dpk-dialog-panel
          class=${`qc-panel${drawer ? ' has-drawer' : ''}`}
          style=${`--qc-drawer-w:${this.#drawerWidth}px`}
          chrome=${this.panelChrome()}
          header="none"
          ?canvas=${canvas}
          ?maximizable=${this.frameControls}
          ?resizable=${this.frameControls}
          initial="actual"
          align="center"
          heading=${this.heading ?? this.defaultHeading()}
          @dpk-maximize-change=${this.#onMaximize}
          @dpk-canvas-dismiss=${this.#onDismiss}
          @keydown=${this.#onPanelKeydown}
        >
          ${this.#renderToolbar(data, current, m)}
          ${
            this.dataError !== null
              ? html`<p class="fm-notice fm-pane" role="alert">${m.dataError}<br />${this.dataError}</p>`
              : this.isEmpty()
                ? html`<p class="fm-empty fm-pane">${this.emptyMessage()}</p>`
                : html`${this.#renderWorld(data, m, current)} ${this.#renderStates(data, m, current)}
                  ${this.#renderCode(data, current)} ${canvas ? this.#renderControls(m) : nothing}
                  ${canvas ? this.#renderOverlay(data, m) : nothing}`
          }
        </dpk-dialog-panel>
      </div>
      ${this.renderSelection()}
    `;
  }

  /**
   * The one control row. The pane switch is the row's last item, pinned to
   * its right end, so it sits at the same place in every pane; what only the
   * Model pane reads (the filter, the search, the drawer toggle) comes before
   * it and never pushes it.
   */
  #renderToolbar(data: FormalModelData, current: Pane, m: FormalModelMessages): TemplateResult {
    const panes = panesOf(data);
    const model = current === 'model' && this.dataError === null && !this.isEmpty();
    const switchUi =
      panes.length < 2
        ? nothing
        : html`<div class="dpk-segmented fm-panes" role="tablist" aria-label=${m.panes} @keydown=${this.#onPaneKeydown}>
            ${repeat(
              panes,
              (pane) => pane,
              (pane) => html`<button
                type="button"
                role="tab"
                id="fm-tab-${pane}"
                aria-selected=${pane === current ? 'true' : 'false'}
                aria-controls="fm-pane-${pane}"
                tabindex=${pane === current ? 0 : -1}
                @click=${() => void this.#selectPane(pane)}
              >
                ${pane === 'model' ? m.paneModel : pane === 'states' ? m.paneStates : m.paneCode}
              </button>`,
            )}
          </div>`;
    const tags = this.chromeless || !model ? [] : tagOptions(data);
    return html`<div slot="toolbar" class="fm-toolbar">
      <div class="fm-toolbar-filter">
        ${
          tags.length === 0
            ? nothing
            : html`<dpk-tag-filter
                bare
                .tags=${tags}
                .active=${this.tagFilter.active}
                .match=${this.tagFilter.match}
                @dpk-tag-filter-change=${this.#onTagFilter}
              ></dpk-tag-filter>`
        }
      </div>
      ${
        model && !this.chromeless
          ? html`<div class="fm-toolbar-actions qc-actions">
              <label class="qc-search">
                ${searchIcon}
                <input
                  class="dpk-input"
                  type="search"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder=${m.search}
                  aria-label=${m.search}
                  .value=${this.#search}
                  @input=${this.#onSearchInput}
                />
              </label>
            </div>`
          : nothing
      }
      ${switchUi}
    </div>`;
  }

  #renderControls(m: FormalModelMessages): TemplateResult {
    const locked = this.#lockedAction !== null || this.#lockedErd !== null;
    return html`<div slot="controls" class="qc-controls">
      <button
        type="button"
        class="qc-toggle qc-drawer-toggle"
        aria-expanded=${this.#drawerOpen ? 'true' : 'false'}
        aria-pressed=${this.#drawerOpen ? 'true' : 'false'}
        aria-controls="qc-drawer"
        @click=${() => this.#setDrawerOpen(!this.#drawerOpen)}
      >
        ${drawerIcon}<span>${m.actions}</span>
      </button>
      <button
        type="button"
        class="qc-toggle"
        aria-pressed=${this.#bcFrames ? 'true' : 'false'}
        data-tone="amber"
        @click=${() => {
          this.#bcFrames = !this.#bcFrames;
          this.requestUpdate();
        }}
      >
        ${m.bcFrames}
      </button>
      <button
        type="button"
        class="qc-toggle"
        aria-pressed=${this.#showExpr ? 'true' : 'false'}
        @click=${() => {
          this.#showExpr = !this.#showExpr;
          this.requestUpdate();
        }}
      >
        ${m.showExpr}
      </button>
      <button type="button" class="qc-btn qc-btn--danger" ?hidden=${!locked} @click=${() => this.#clearSelection()}>
        ${m.clearSelection}
      </button>
    </div>`;
  }

  // ------------------------------------------------------------- the world

  #renderWorld(data: FormalModelData, m: FormalModelMessages, current: Pane): TemplateResult {
    const layout = this.#layout;
    const { bcFocus, labels } = splitTagState(this.tagFilter);
    const focus = new Set(bcFocus);
    const labelsOn = labels.active.length > 0;
    const query = this.#search.trim().toLowerCase();
    const action = this.#actionOf(this.#lockedAction ?? this.#hoveredAction);
    const erd = this.#lockedErd ?? this.#hoveredErd;
    const marks = action === null ? new Map<string, AnchorMark>() : anchorMarks(action.action);
    const invHit = new Set(action?.affectedInvariants.map((invariant) => invariant.id) ?? []);
    const invSearch = new Map(data.invariants.map((inv) => [inv.id, query === '' || invariantMatches(inv, query)]));
    const erdInv = erd?.type === 'inv' ? data.invariants.find((invariant) => invariant.id === erd.id) : undefined;
    const invRefs = new Set(erdInv?.refs ?? []);
    const ctx: CardContext = { m, query, labelsOn, labels, focus, action, erd, marks, invHit, invSearch, invRefs };
    const width = worldWidth(data.bcs.length);
    const cross = crossInvariants(data);
    return html`<div
      class="qc-world"
      id="fm-pane-model"
      role="tabpanel"
      aria-labelledby="fm-tab-model"
      ?hidden=${current !== 'model'}
      @mouseover=${this.#onWorldOver}
      @mouseleave=${this.#onWorldLeave}
      @click=${this.#onWorldClick}
      @keydown=${this.#onWorldKeydown}
    >
      <div class="qc-bc-layer" ?hidden=${!this.#bcFrames}>
        ${data.bcs.map((bc) => {
          const rect = layout?.frames.get(bc.id);
          return html`<div
            class="qc-bc"
            data-bc=${bc.id}
            style=${
              rect === undefined
                ? 'left:0;top:0;width:0;height:0'
                : `left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px;opacity:${focus.size > 0 && !focus.has(bc.id) ? '0.24' : '1'}`
            }
          >
            <span class="qc-bc-label" data-dpk-target=${this.commentRef('bc', bc.id)}
              ><b>BC:${bc.id}</b><span>${bc.label}</span></span
            >
          </div>`;
        })}
      </div>
      <div class="qc-cards">
        ${repeat(
          data.models,
          (model) => model.id,
          (model) => this.#renderCard(data, model, ctx),
        )}
      </div>
      <div
        class="qc-cross-band"
        style=${`left:${WORLD.x0}px;top:${layout?.band.y ?? 0}px;width:${width - WORLD.x0 * 2}px`}
      >
        <span class="qc-cross-label">${m.crossInvariants(cross.length)}</span>
        <div class="qc-cross-grid">${cross.map((invariant) => this.#renderCross(data, invariant, ctx))}</div>
      </div>
    </div>`;
  }

  #renderCard(data: FormalModelData, model: Model, ctx: CardContext): TemplateResult {
    const position = this.#layout?.cards.get(model.id);
    const labelOk = !ctx.labelsOn || labelPasses(model.tags, ctx.labels);
    const invariants = localInvariants(data, model.id);
    const searchOk =
      ctx.query === '' ||
      modelMatches(model, ctx.query) ||
      invariants.some((invariant) => ctx.invSearch.get(invariant.id) === true);
    let dim = 1;
    if (ctx.focus.size > 0 && !ctx.focus.has(model.bc)) dim = Math.min(dim, 0.24);
    if (!labelOk) dim = Math.min(dim, 0.15);
    if (ctx.action !== null && !ctx.action.touchedModels.has(model.id)) dim = Math.min(dim, 0.32);
    if (ctx.query !== '' && !searchOk) dim = Math.min(dim, 0.3);
    const classes = [
      'qc-card',
      ctx.labelsOn && labelOk ? 'is-label-hit' : '',
      ctx.query !== '' && searchOk ? 'is-search-hit' : '',
      ctx.action?.touchedModels.has(model.id) === true ? 'is-related' : '',
      ctx.action === null && ctx.erd?.type === 'model' && ctx.erd.id === model.id ? 'is-active' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const head = ctx.marks.get(model.id);
    const variants = model.variants;
    const shared = model.fields.filter((field) => field.variant === null);
    const sum = modelSum(data.types, model);
    return html`<article
      class=${classes}
      role="button"
      tabindex="0"
      data-erd="model:${model.id}"
      data-model=${model.id}
      data-bc=${model.bc}
      data-dpk-target=${this.commentRef('model', model.id)}
      aria-pressed=${this.#pressed('model', model.id)}
      style=${`width:${WORLD.cardW}px;left:${position?.x ?? 0}px;top:${position?.y ?? 0}px;opacity:${dim};${labelOk ? '' : 'pointer-events:none;'}`}
    >
      <header class="qc-card-head">
        <div class="qc-head-top">
          ${modelIcon}
          <span class="qc-model-name" title=${model.id}>${aggregateNameOf(model, model.id)}</span>
          <span class="qc-model-jp">${model.label}</span>
          <span class=${`qc-gw qc-head-gw${head ? ` is-${head.kind}` : ''}`} data-gw=${model.id} aria-hidden="true"
            >${head ? accessLabel(head.kind) : ''}</span
          >
        </div>
        <div class="qc-head-sub">
          <span class="qc-sig" title=${model.signature}>${model.signature}</span>
          ${
            variants === null
              ? nothing
              : html`<span class="qc-model-sumsig"
                  >=
                  ${variants.map(
                    (name, index) =>
                      html`${index > 0 ? html`<span class="qc-sum-bar">|</span>` : nothing}<span class="qc-variant-tag"
                          >${name}</span
                        >`,
                  )}</span
                >`
          }
          <span
            class=${`qc-unchanged${ctx.action !== null && !ctx.action.touchedModels.has(model.id) ? ' is-on' : ''}`}
            data-unchanged=${model.id}
            >${ctx.m.unchanged}</span
          >
        </div>
      </header>
      <ul class="qc-fields">
        ${shared.map((field) => this.#renderField(data, model, field, ctx))}
        ${
          variants === null
            ? nothing
            : html`<li class="qc-variants">
                ${variants.map((name) => {
                  const own = model.fields.filter((field) => field.variant === name);
                  return html`<div class="qc-variant">
                    <div class="qc-variant-head">
                      <span class="qc-sum-bar">|</span><span class="qc-variant-tag">${name}</span>
                    </div>
                    ${
                      own.length === 0
                        ? nothing
                        : html`<ul class="qc-fields qc-variant-fields">
                            ${own.map((field) => this.#renderField(data, model, field, ctx))}
                          </ul>`
                    }
                  </div>`;
                })}
              </li>`
        }
      </ul>
      ${
        sum === null
          ? nothing
          : html`<div class="qc-model-sum">
              ${sum.kind === 'enum' ? this.#renderEnum(sum) : this.#renderSum(data, sum, new Set(shared.map((f) => f.name)))}
            </div>`
      }
      <div class="qc-invs">
        <div class="qc-invs-label">${invIcon}<span>${ctx.m.localInvariants(invariants.length)}</span></div>
        ${invariants.map((invariant) => this.#renderInvariant(invariant, ctx))}
      </div>
    </article>`;
  }

  #renderField(data: FormalModelData, model: Model, field: Field, ctx: CardContext): TemplateResult {
    const id = `${model.id}.${field.name}`;
    const mark = ctx.marks.get(id);
    const plainTitle = [
      field.desc,
      field.variants.length > 0 ? field.variants.join(' | ') : '',
      field.ref ? `→ ${field.ref}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const title =
      mark === undefined
        ? plainTitle
        : [mark.guard ? `R: ${mark.guard.expr}` : '', mark.write ? `W: ${mark.write.expr}` : '']
            .filter(Boolean)
            .join('\n');
    const classes = [
      'qc-field',
      mark ? `is-${mark.kind}` : '',
      ctx.action === null && ctx.erd?.type === 'field' && ctx.erd.id === id ? 'is-field-active' : '',
      ctx.action === null && ctx.invRefs.has(id) ? 'is-inv-ref' : '',
      ctx.query !== '' && fieldMatches(field, ctx.query) ? 'is-search-hit' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const sum = sumOf(data.types, innerType(field.type));
    return html`<li
        class=${classes}
        role="button"
        tabindex="0"
        data-erd="field:${id}"
        data-field-row=${id}
        data-dpk-target=${this.commentRef('field', model.id, field.name)}
        aria-pressed=${this.#pressed('field', id)}
        title=${title}
      >
        <span class="qc-field-main"
          ><span class="qc-field-name">${field.name}</span
          >${field.key ? html`<span class="qc-tag qc-tag--key">${ctx.m.key}</span>` : nothing}${
            field.ref ? html`<span class="qc-tag qc-tag--ref" title="→ ${field.ref}">${ctx.m.refTag}</span>` : nothing
          }</span
        >
        <span class="qc-field-type">${field.type}</span>
        <span class=${`qc-gw${mark ? ` is-${mark.kind}` : ''}`} data-gw=${id} aria-hidden="true"
          >${mark ? accessLabel(mark.kind) : ''}</span
        >
      </li>
      ${
        sum === null
          ? nothing
          : html`<li class="qc-field-sum">
              ${sum.kind === 'enum' ? this.#renderEnum(sum) : this.#renderSum(data, sum)}
            </li>`
      }`;
  }

  #renderEnum(sum: Sum): TemplateResult {
    return html`<span class="qc-enum"
      >${sum.variants.map(
        (variant, index) =>
          html`${index > 0 ? html`<span class="qc-sum-bar">|</span>` : nothing}<span class="qc-enum-tag"
              >${variant.tag}</span
            >`,
      )}</span
    >`;
  }

  #payloadType(data: FormalModelData, type: string): TemplateResult {
    const nested = sumOf(data.types, innerType(type));
    return html`${type}${nested?.kind === 'enum' ? this.#renderEnum(nested) : nothing}`;
  }

  #renderSum(data: FormalModelData, sum: Sum, omit: ReadonlySet<string> = new Set()): TemplateResult {
    return html`<div class="qc-sum">
      ${sum.variants.map((variant) => {
        const fields =
          variant.payload === null || typeof variant.payload === 'string'
            ? []
            : variant.payload.filter((field) => !omit.has(field.name));
        return html`<div class="qc-sum-variant">
          <div class="qc-sum-head">
            <span class="qc-sum-bar">|</span><span class="qc-sum-tag">${variant.tag}</span>${
              typeof variant.payload === 'string'
                ? html`<span class="qc-sum-type">${this.#payloadType(data, variant.payload)}</span>`
                : nothing
            }
          </div>
          ${
            fields.length === 0
              ? nothing
              : html`<dl class="qc-sum-fields">
                  ${fields.map(
                    (field) =>
                      html`<dt>${field.name}</dt>
                        <dd>${this.#payloadType(data, field.type)}</dd>`,
                  )}
                </dl>`
          }
        </div>`;
      })}
    </div>`;
  }

  #invClasses(base: string, invariant: Invariant, ctx: CardContext): string {
    return [
      base,
      ctx.invHit.has(invariant.id) ? 'is-inv-hit' : '',
      ctx.action === null && ctx.erd?.type === 'inv' && ctx.erd.id === invariant.id ? 'is-active' : '',
      ctx.query !== '' && ctx.invSearch.get(invariant.id) === true ? 'is-search-hit' : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  #renderStatus(invariant: Invariant): TemplateResult {
    return html`<span class="qc-status qc-status--${invariant.status}" title=${invariant.bound ?? nothing}
      >${invariant.status}</span
    >`;
  }

  #renderInvariant(invariant: Invariant, ctx: CardContext): TemplateResult {
    return html`<div
      class=${this.#invClasses('qc-inv', invariant, ctx)}
      role="button"
      tabindex="0"
      data-erd="inv:${invariant.id}"
      data-inv=${invariant.id}
      data-dpk-target=${this.commentRef('invariant', invariant.id)}
      aria-pressed=${this.#pressed('inv', invariant.id)}
    >
      <div class="qc-inv-top"><span class="qc-inv-title">${invariant.title}</span>${this.#renderStatus(invariant)}</div>
      <code class="qc-inv-expr qc-expr">${invariant.expr}</code>
    </div>`;
  }

  #renderCross(data: FormalModelData, invariant: Invariant, ctx: CardContext): TemplateResult {
    const refs = refModels(invariant);
    const bcs = new Set(refs.map((ref) => data.models.find((model) => model.id === ref)?.bc).filter(Boolean));
    let dim = ctx.focus.size === 0 || [...bcs].some((bc) => ctx.focus.has(bc ?? '')) ? 1 : 0.24;
    if (ctx.labelsOn && !labelPasses(invariant.tags, ctx.labels)) dim = Math.min(dim, 0.15);
    if (ctx.query !== '' && ctx.invSearch.get(invariant.id) === false) dim = Math.min(dim, 0.3);
    return html`<div
      class=${this.#invClasses('qc-cross-card', invariant, ctx)}
      role="button"
      tabindex="0"
      data-erd="inv:${invariant.id}"
      data-inv=${invariant.id}
      data-dpk-target=${this.commentRef('invariant', invariant.id)}
      aria-pressed=${this.#pressed('inv', invariant.id)}
      style=${`opacity:${dim}`}
    >
      <div class="qc-cross-id">${invIcon}<span>${invariant.id}</span>${this.#renderStatus(invariant)}</div>
      <div class="qc-cross-title">${invariant.title}</div>
      <code class="qc-inv-expr qc-expr">${invariant.expr}</code>
      <div class="qc-cross-refs">${refs.map((ref) => html`<span class="qc-cross-ref">${ref}</span>`)}</div>
    </div>`;
  }

  #pressed(type: Erd['type'], id: string): 'true' | typeof nothing {
    return this.#lockedErd?.type === type && this.#lockedErd.id === id ? 'true' : nothing;
  }

  // ----------------------------------------------------------- the overlay

  #renderOverlay(data: FormalModelData, m: FormalModelMessages): TemplateResult {
    const limit = drawerLimit(this.#panelWidth);
    return html`<div slot="overlay" class="qc-overlay">
      <div class="qc-legend">
        <span class="qc-legend-item"><span class="qc-chip qc-chip--blue qc-chip--mono">R</span>${m.read}</span>
        <span class="qc-legend-item"><span class="qc-chip qc-chip--green qc-chip--mono">W</span>${m.write}</span>
        <span class="qc-legend-item"><span class="qc-chip qc-chip--violet qc-chip--mono">R·W</span>${m.both}</span>
      </div>
      <section
        class="qc-drawer"
        id="qc-drawer"
        aria-label=${m.actions}
        ?hidden=${!this.#drawerOpen}
        @wheel=${this.#stop}
        @pointerdown=${this.#stop}
        @pointerup=${this.#stop}
        @click=${this.#stop}
      >
        <div
          class="qc-drawer-resize"
          role="separator"
          aria-orientation="vertical"
          aria-label=${m.resizeDrawer}
          aria-valuemin=${DRAWER.min}
          aria-valuemax=${limit}
          aria-valuenow=${this.#drawerWidth}
          tabindex="0"
          @pointerdown=${this.#onResizeDown}
          @pointermove=${this.#onResizeMove}
          @pointerup=${this.#onResizeEnd}
          @pointercancel=${this.#onResizeEnd}
          @lostpointercapture=${this.#onResizeEnd}
          @keydown=${this.#onResizeKeydown}
          @dblclick=${this.#onResizeDblClick}
        ></div>
        <div class="qc-drawer-head">
          <span class="qc-drawer-title">${m.actions}</span>
          <button
            type="button"
            class="qc-toggle qc-params-toggle"
            aria-pressed=${this.#showParams ? 'true' : 'false'}
            @click=${() => {
              this.#showParams = !this.#showParams;
              writeParams(this.#showParams);
              this.requestUpdate();
            }}
          >
            ${m.params}
          </button>
          <button
            type="button"
            class="qc-drawer-close"
            aria-label=${m.closeDrawer}
            title=${m.closeDrawer}
            aria-controls="qc-drawer"
            @click=${() => this.#setDrawerOpen(false)}
          >
            ${closeIcon}
          </button>
        </div>
        <div class="qc-right-body">
          <div class="qc-action-list-wrap" @scroll=${() => this.#positionTooltip()}>
            <ul class="qc-action-list" @mouseover=${this.#onListOver} @mouseleave=${this.#onListLeave}>
              ${repeat(
                data.actions,
                (action) => action.id,
                (action) => this.#renderAction(action, m),
              )}
            </ul>
          </div>
        </div>
      </section>
      <div class="qc-detail-caret" aria-hidden="true" hidden></div>
      ${this.#renderTooltip(m)}
    </div>`;
  }

  #renderSig(action: Action): TemplateResult {
    const params = actionParams(action);
    if (params.length === 0) return html`${action.name}()`;
    return html`<span class="qc-sig-full"
        >${action.name}(${params.map(
          (param, index) => html`<span class="qc-sig-param">${param}${index < params.length - 1 ? ',' : ''}</span>`,
        )})</span
      ><span class="qc-sig-short">${action.name}(…)</span>`;
  }

  #renderAction(action: Action, m: FormalModelMessages): TemplateResult {
    const derived = this.#actionOf(action.id);
    const { bcFocus, labels } = splitTagState(this.tagFilter);
    const focus = new Set(bcFocus);
    const query = this.#search.trim().toLowerCase();
    const locked = this.#lockedAction === action.id;
    const labelOk = labels.active.length === 0 || labelPasses(action.tags, labels);
    const erd =
      this.#lockedAction === null && this.#hoveredAction === null ? (this.#lockedErd ?? this.#hoveredErd) : null;
    const erdModels = this.#erdModels(erd);
    const touchesFocus = focus.size === 0 || [...(derived?.accessBcs ?? [])].some((bc) => focus.has(bc));
    const classes = [
      'qc-action-item',
      focus.size > 0 && !touchesFocus ? 'is-dimmed' : '',
      this.#lockedAction === null && this.#hoveredAction === action.id ? 'is-active' : '',
      locked ? 'is-locked' : '',
      query !== '' && actionMatches(action, query) ? 'is-search' : '',
      erdModels !== null && derived?.access.some((entry) => erdModels.has(entry.id)) === true ? 'is-erd-hit' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const models = new Map(this.items().models.map((model) => [model.id, model]));
    return html`<li class="qc-action-row" data-row=${action.id} ?hidden=${!labelOk}>
      <button
        type="button"
        class=${classes}
        data-action=${action.id}
        aria-pressed=${locked ? 'true' : 'false'}
        data-dpk-target=${this.commentRef('action', action.id)}
        @click=${() => this.#onActionClick(action.id)}
      >
        <span class="qc-action-head"
          ><code class="qc-action-name">${this.#renderSig(action)}</code
          ><span class="qc-kind is-${action.kind}">${action.kind}</span></span
        >
        <span class="qc-action-summary">${action.summary}</span>
        <span class="qc-action-chips"
          >${derived?.access.map(
            (entry) =>
              html`<span
                class=${`qc-mchip qc-mchip--${entry.kind}${focus.has(entry.bc) ? ' is-bc-focus' : ''}`}
                data-bc=${entry.bc}
                title=${`${accessLabel(entry.kind)} · ${entry.id}`}
                ><span class="qc-mchip-kind">${accessLabel(entry.kind)}</span>
                <span class="qc-mchip-name">${aggregateNameOf(models.get(entry.id), entry.id)}</span></span
              >`,
          )}</span
        >
      </button>
      <button
        type="button"
        class="qc-action-detail-btn"
        data-action-detail=${action.id}
        aria-label=${m.detailOf(action.name)}
        aria-expanded=${this.#detailAction === action.id ? 'true' : 'false'}
        aria-controls="qc-action-tooltip"
        title=${m.detail}
        @click=${(event: Event) => this.#onDetailClick(event, action.id)}
      >
        ${detailIcon}
      </button>
    </li>`;
  }

  #erdModels(erd: Erd | null): ReadonlySet<string> | null {
    if (erd === null) return null;
    if (erd.type === 'model') return new Set([erd.id]);
    if (erd.type === 'field') return new Set([erd.id.split('.')[0] ?? erd.id]);
    const invariant = this.items().invariants.find((entry) => entry.id === erd.id);
    return new Set(invariant === undefined ? [] : refModels(invariant));
  }

  #renderTooltip(m: FormalModelMessages): TemplateResult {
    const derived = this.#actionOf(this.#detailAction);
    if (derived === null) {
      return html`<div
        class="qc-tooltip"
        id="qc-action-tooltip"
        role="dialog"
        aria-label=${m.actionDetail}
        hidden
      ></div>`;
    }
    const action = derived.action;
    return html`<div
      class="qc-tooltip"
      id="qc-action-tooltip"
      role="dialog"
      aria-label=${m.actionDetail}
      @wheel=${this.#stop}
      @pointerdown=${this.#stop}
      @pointerup=${this.#stop}
      @click=${this.#stop}
    >
      <div class="qc-tooltip-bar">
        <span class="qc-tooltip-bar-label">${m.actionDetail}</span>
        <button
          type="button"
          class="qc-tooltip-close"
          aria-label=${m.closeDetail}
          title=${m.close}
          @click=${() => {
            this.#detailAction = null;
            this.requestUpdate();
          }}
        >
          ${closeIcon}
        </button>
      </div>
      <div class="qc-tooltip-body">
        <div class="qc-tooltip-head">
          <span class="qc-tooltip-name">${this.#renderSig(action)}</span>
          <span class="qc-tooltip-chips"><span class="qc-kind is-${action.kind}">${action.kind}</span></span>
        </div>
        <p class="qc-tooltip-summary">${action.summary}</p>
        <p class="qc-tooltip-meta">
          ${derived.unchangedModels.length > 0 ? m.unchangedList(derived.unchangedModels.join(', ')) : m.allUpdated}
        </p>
        ${this.#renderSection(action, m.readSection, 'read', action.guards, m)}
        ${this.#renderSection(action, m.writeSection, 'write', action.writes, m)}
      </div>
    </div>`;
  }

  #renderSection(
    action: Action,
    label: string,
    tone: 'read' | 'write',
    steps: readonly Step[],
    m: FormalModelMessages,
  ): TemplateResult {
    return html`<div class="qc-tooltip-section">
      <div class="qc-tooltip-label is-${tone}">${label}</div>
      <ul class="qc-tooltip-items">
        ${
          steps.length === 0
            ? html`<li class="qc-tooltip-empty">${m.none}</li>`
            : steps.map(
                (step) => html`<li
                  class="qc-tooltip-item"
                  data-dpk-target=${this.commentRef(tone === 'read' ? 'guard' : 'write', action.id, step.key)}
                >
                  <span class="qc-tooltip-line"
                    ><span class="qc-tooltip-text">${step.label}</span
                    ><span class="qc-tooltip-target"><code>${step.at ?? step.field}</code></span></span
                  >
                  <code class="qc-tooltip-expr qc-expr">${step.expr}</code>
                </li>`,
              )
        }
      </ul>
    </div>`;
  }

  // -------------------------------------------------------- the other panes

  #renderStates(data: FormalModelData, m: FormalModelMessages, current: Pane): TemplateResult | typeof nothing {
    if (data.machines.length === 0) return nothing;
    const stateless = statelessModels(data);
    return html`<section
      id="fm-pane-states"
      role="tabpanel"
      aria-labelledby="fm-tab-states"
      class="fm-pane fm-states"
      ?hidden=${current !== 'states'}
    >
      ${data.source === null ? nothing : html`<p class="fm-source"><code>${data.source}</code></p>`}
      <div class="fm-machines">${data.machines.map((machine) => this.#renderMachine(machine, m))}</div>
      ${
        stateless.length === 0
          ? nothing
          : html`<section class="fm-stateless">
              <p class="fm-stateless-label">${m.stateless}</p>
              <ul>
                ${stateless.map(
                  (model) => html`<li>
                    <span>${model.label}</span>
                    <code>${model.signature}</code>
                  </li>`,
                )}
              </ul>
            </section>`
      }
    </section>`;
  }

  #renderMachine(machine: Machine, m: FormalModelMessages): TemplateResult {
    const meta = machineMeta(machine);
    return html`<section
      class="fm-machine"
      data-machine=${machine.id}
      data-dpk-target=${this.commentRef('machine', machine.id)}
    >
      <h3 class="fm-machine-name">${machine.name}</h3>
      ${machine.derive === null ? nothing : html`<p class="fm-machine-derive">${machine.derive}</p>`}
      <dpk-board-state-diagram id=${this.#nestedId(machine.id) ?? nothing} chrome="none" heading=${machine.name}
        ><script type="application/json" .textContent=${this.#machineJson.get(machine.id) ?? ''}></script
      ></dpk-board-state-diagram>
      <dl class="fm-machine-meta">
        <dt>${m.machineModel}</dt>
        <dd><code>${machine.model}</code></dd>
        <dt>${m.machineInitial}</dt>
        <dd>
          ${meta.initial.length === 0 ? html`<span>${m.none}</span>` : meta.initial.map((name) => html`<span>${name}</span>`)}
        </dd>
        <dt>${m.machineTerminal}</dt>
        <dd>
          ${meta.terminal.length === 0 ? html`<span>${m.none}</span>` : meta.terminal.map((name) => html`<span>${name}</span>`)}
        </dd>
      </dl>
    </section>`;
  }

  /** The nested board's own id: the outer provider plus the machine, so the two never collide. */
  #nestedId(machine: string): string | undefined {
    const provider = this.id !== '' ? this.id : this.board;
    return provider === null ? undefined : `${provider}__${machine}`;
  }

  #renderCode(data: FormalModelData, current: Pane): TemplateResult | typeof nothing {
    if (data.code === null) return nothing;
    const filename = data.code.filename ?? `${data.module}.qnt`;
    return html`<section
      id="fm-pane-code"
      role="tabpanel"
      aria-labelledby="fm-tab-code"
      class="fm-pane fm-code"
      ?hidden=${current !== 'code'}
    >
      <dpk-code
        language=${data.code.language}
        filename=${filename}
        data-dpk-target=${this.commentRef('code')}
        .code=${data.code.text}
      ></dpk-code>
    </section>`;
  }
}

const closestIn = (target: EventTarget | null, selector: string): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>(selector) : null;

type CardContext = {
  readonly m: FormalModelMessages;
  readonly query: string;
  readonly labelsOn: boolean;
  readonly labels: ReturnType<typeof splitTagState>['labels'];
  readonly focus: ReadonlySet<string>;
  readonly action: DerivedAction | null;
  readonly erd: Erd | null;
  readonly marks: ReadonlyMap<string, AnchorMark>;
  readonly invHit: ReadonlySet<string>;
  readonly invSearch: ReadonlyMap<string, boolean>;
  readonly invRefs: ReadonlySet<string>;
};
