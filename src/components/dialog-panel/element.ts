import { LitElement, css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';

import type { ContextMenuActions } from '../../core/context-menu/types';
import type { ViewportAlign, ViewportBox, ViewportPoint, ViewState } from '../../lib/layout/viewport';

import { CANVAS_CHANGE_EVENT, CANVAS_DISMISS_EVENT, MAXIMIZE_CHANGE_EVENT } from '../../core/events';
import { LocaleController } from '../../core/locale-controller';
import { iconGripHorizontal, iconMaximize, iconMinimize, iconMinus, iconPlus } from '../../core/render/icons';
import { controls, tokens } from '../../core/theme-styles';
import { PanelCanvasController, type CanvasInitial } from './canvas-controller';
import { PanelHeightController } from './height-controller';
import { panelMessages, type PanelMessages } from './messages';
import { scrollsInside } from './model';

export type PanelChrome = 'full' | 'none';

const CHROME_CONVERTER = {
  fromAttribute: (value: string | null): PanelChrome => (value === 'none' ? 'none' : 'full'),
  toAttribute: (value: PanelChrome): string => value,
};

/** `full` draws the title row; `none` leaves it out for a host that draws its own. */
export type PanelHeader = 'full' | 'none';

const HEADER_CONVERTER = {
  fromAttribute: (value: string | null): PanelHeader => (value === 'none' ? 'none' : 'full'),
  toAttribute: (value: PanelHeader): string => value,
};

/**
 * `<dpk-dialog-panel>` — a framed box with a header and a floating control
 * menu: the shell every diagram uses, for any content.
 *
 * - `heading` / `subject` (or the `heading` slot) title the header.
 * - The `actions` slot is the header's menu: search boxes, toggles, counters.
 * - The `toolbar` slot is a row under the header (a tag filter, say).
 * - The default slot is the body; `flush` drops its padding (a table).
 * - `canvas` turns the body into a pan/zoom canvas: drag, wheel, pinch and
 *   the arrow keys move it, plus and minus scale it, 0 fits it. The `overlay`
 *   slot stays put over it (a legend, a notice). `content-width` /
 *   `content-height` give the content box for content that lays out
 *   absolutely; `initial` is the opening view (`fit`, `fit-width`, `actual`
 *   or `none`), `align` where content that fits sits (`center` or `start`),
 *   `fit-mode` what the fit button means (`all`, or `width`).
 * - `scrolling` makes the canvas scroll its content instead of panning or
 *   zooming it: the content keeps the place its layout gives it, at 100%,
 *   and the canvas scrolls no further than the content's own edges. There is
 *   no zoom control, and the reader cannot drag the content off its position.
 * - The control menu floats at the bottom-right: zoom (with `canvas`),
 *   maximize (with `maximizable`; Escape restores unless something inside
 *   handled the key), a resize grip (with `resizable`), and the `controls`
 *   slot for buttons of the panel's own use. Maximized, it moves to the
 *   bottom-centre instead.
 * - `header="none"` leaves out the title row: no `heading`, `subject` or
 *   `actions` slot, for a host that draws its own controls. The `toolbar` row
 *   keeps its place above the body and the floating `controls` menu stays, so
 *   a host puts its controls there (as the boards do).
 * - `chrome="none"` drops the frame, header and control menu for a figure
 *   embedded in the page's own flow. A canvas is then static: it takes the
 *   height its whole content needs at a scale of at most 100% instead of
 *   panning and zooming.
 *
 * Events: `dpk-maximize-change` with `{ maximized }`; with `canvas`,
 * `dpk-canvas-change` with `{ view }` after every move and the cancelable
 * `dpk-canvas-dismiss` on a background click or Escape (cancel it when it
 * cleared something, and Escape stops there).
 *
 * The view, the height and `maximized` are reader state: never recorded in the draft.
 */
export class DpkDialogPanel extends LitElement {
  static override styles: CSSResultGroup = [
    tokens,
    controls,
    css`
      :host {
        display: block;
        color: var(--dpk-ink);
        /* The UA stylesheet maps the legacy [align=center] attribute to text-align on any element, which would otherwise win over inheritance for slotted cells. */
        text-align: inherit;
      }

      .panel {
        display: flex;
        flex-direction: column;
        /* A resized panel sets the inner height from the grip; the outer one
           comes from outside, and a maximized panel uses neither. */
        height: var(--dpk-dialog-panel-resized-height, var(--dpk-dialog-panel-height, auto));
        min-height: var(--dpk-dialog-panel-min-height, 0);
        border: 1px solid var(--dpk-rule);
        border-radius: var(--dpk-dialog-panel-radius, var(--dpk-radius-lg));
        background: var(--dpk-paper-raised);
        box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
        overflow: hidden;
        animation: dpk-rise-in var(--dpk-dur-slow) var(--dpk-ease-out);
      }

      /*
       * Maximized: the panel covers the viewport. It is also a manual popover in
       * the top layer, so the UA popover box (fit-content, margin, border,
       * padding) is reset here.
       */
      .panel.is-maximized {
        position: fixed;
        inset: 0;
        z-index: 2147483000;
        width: auto;
        height: auto;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: 0;
        color: var(--dpk-ink);
        background:
          radial-gradient(
            ellipse 900px 400px at 0% 0%,
            color-mix(in srgb, var(--dpk-accent) 4%, transparent),
            transparent 70%
          ),
          var(--dpk-paper-raised);
        box-shadow: none;
        --dpk-dock-overlap: 0px;
        overscroll-behavior: contain;
        animation: dpk-scale-in var(--dpk-dur) var(--dpk-ease-out);
      }

      header {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        flex-shrink: 0;
        min-height: 44px;
        padding: 8px 14px;
        border-bottom: 1px solid var(--dpk-rule);
        background: linear-gradient(180deg, var(--dpk-paper-raised), var(--dpk-paper));
        box-shadow: 0 1px 0 var(--dpk-highlight) inset;
      }

      .title {
        font-family: var(--dpk-display);
        font-size: 12.5px;
        font-weight: 660;
        letter-spacing: -0.015em;
        color: var(--dpk-ink);
      }

      .title,
      .subject {
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .subject {
        font-size: 11px;
        color: var(--dpk-ink-soft);
        padding-left: 10px;
        border-left: 1px solid var(--dpk-rule-strong);
      }

      .actions {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-left: auto;
        flex-wrap: wrap;
      }

      .frame {
        position: relative;
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-height: 0;
      }

      .body {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        padding: var(--dpk-dialog-panel-padding, 16px);
        overflow: auto;
        /*
         * The -x axis only: an edge swipe must never fall through to the
         * browser's back/forward navigation, but the vertical axis still
         * chains to the page so it keeps scrolling past an inline
         * (non-maximized) panel.
         */
        overscroll-behavior-x: contain;
      }

      :host([flush]) .body {
        padding: 0;
        overflow: hidden;
      }

      .frame[data-controls] > .body {
        padding-bottom: 56px;
      }

      :host([canvas]) .frame {
        flex: 1 1 var(--dpk-canvas-height, 420px);
        min-height: 220px;
      }

      .canvas {
        padding: 0;
        position: absolute;
        inset: 0;
        overflow: hidden;
        overscroll-behavior-x: contain;
        touch-action: none;
        cursor: grab;
        background: var(--dpk-dots), var(--dpk-paper-sunken);
      }

      /*
       * A scrolling canvas: the content stays where its layout put it and the
       * canvas scrolls it, natively, no further than the content's own edges.
       * Nothing here is a gesture, so the surface reads like the page it sits in.
       */
      :host([canvas][scrolling]) .canvas {
        overflow: auto;
        touch-action: auto;
        cursor: auto;
      }

      .canvas:focus-visible {
        outline: none;
        box-shadow: inset var(--dpk-focus);
      }

      .canvas.is-panning {
        cursor: grabbing;
      }

      .world {
        position: absolute;
        inset: 0 auto auto 0;
        width: max-content;
        transform-origin: 0 0;
      }

      .controls {
        position: absolute;
        right: 12px;
        bottom: calc(12px + var(--dpk-dock-overlap, 0px));
        z-index: 4;
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 3px;
        border: 1px solid var(--dpk-rule-strong);
        border-radius: var(--dpk-radius);
        background: var(--dpk-glass);
        backdrop-filter: blur(12px);
        box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
        animation: dpk-fade-in var(--dpk-dur) var(--dpk-ease) backwards;
        animation-delay: var(--dpk-stagger);
      }

      .controls[hidden] {
        display: none;
      }

      .panel.is-maximized .controls,
      :host(:not([maximizable])) .controls {
        right: auto;
        left: 50%;
        transform: translateX(-50%);
      }

      .controls ::slotted(*) {
        flex: none;
      }

      .controls button,
      .grip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 28px;
        height: 28px;
        padding: 0 7px;
        border: 0;
        border-radius: var(--dpk-radius-sm);
        background: transparent;
        color: var(--dpk-ink-soft);
        font-size: 11px;
        cursor: pointer;
        transition:
          background var(--dpk-dur-fast) var(--dpk-ease),
          color var(--dpk-dur-fast) var(--dpk-ease);
      }

      .controls button svg,
      .grip svg {
        width: 13px;
        height: 13px;
      }

      .controls button:hover,
      .grip:hover {
        background: var(--dpk-paper-inset);
        color: var(--dpk-ink);
      }

      .controls button:focus-visible,
      .grip:focus-visible {
        outline: none;
        box-shadow: var(--dpk-focus);
      }

      .controls button[aria-pressed='true'] {
        color: var(--dpk-accent);
      }

      .zoom-value {
        min-width: 46px;
        font-family: var(--dpk-mono);
        font-variant-numeric: tabular-nums;
      }

      .separator {
        width: 1px;
        height: 18px;
        margin: 0 3px;
        background: var(--dpk-rule);
      }

      .grip {
        cursor: ns-resize;
        touch-action: none;
      }

      .panel[data-resizing] {
        user-select: none;
        cursor: ns-resize;
      }

      .panel[data-resizing] .frame {
        pointer-events: none;
      }

      @media (max-width: 700px) {
        .subject {
          display: none;
        }
      }

      :host([chrome='none']) .panel {
        border: 0;
        border-radius: 0;
        background: transparent;
        box-shadow: none;
      }

      :host([chrome='none'][canvas]) .panel {
        height: auto;
        min-height: 0;
      }

      :host([chrome='none'][canvas]) .frame {
        flex: none;
        min-height: 0;
      }

      :host([chrome='none']) .canvas {
        background: transparent;
        cursor: auto;
        touch-action: auto;
      }

      :host([chrome='none']) .body {
        padding: var(--dpk-dialog-panel-padding, 0);
      }
    `,
  ];

  static override properties = {
    heading: { type: String },
    subject: { type: String },
    maximizable: { type: Boolean, reflect: true },
    maximized: { type: Boolean, reflect: true },
    resizable: { type: Boolean, reflect: true },
    canvas: { type: Boolean, reflect: true },
    scrolling: { type: Boolean, reflect: true },
    contentWidth: { type: Number, attribute: 'content-width' },
    contentHeight: { type: Number, attribute: 'content-height' },
    initial: { type: String },
    align: { type: String },
    fitMode: { type: String, attribute: 'fit-mode' },
    label: { type: String },
    header: { type: String, converter: HEADER_CONVERTER },
    chrome: { type: String, reflect: true, converter: CHROME_CONVERTER },
  };

  declare heading: string | null;
  declare subject: string | null;
  declare maximizable: boolean;
  declare maximized: boolean;
  declare resizable: boolean;
  declare canvas: boolean;
  /**
   * Makes the canvas a scroller of its content rather than a surface to pan
   * and zoom: 100%, at its own place, and no further than its own edges.
   */
  declare scrolling: boolean;
  declare contentWidth: number | null;
  declare contentHeight: number | null;
  declare initial: CanvasInitial;
  declare align: ViewportAlign;
  declare fitMode: 'all' | 'width';
  declare label: string | null;
  /** `full` (default) draws the title row; `none` leaves it out. */
  declare header: PanelHeader;
  declare chrome: PanelChrome;

  readonly #i18n = new LocaleController(this);
  readonly #canvas = new PanelCanvasController(this, {
    elements: () => {
      const canvas = this.renderRoot.querySelector<HTMLElement>('.canvas');
      const world = this.renderRoot.querySelector<HTMLElement>('.world');
      return this.canvas && canvas && world ? { canvas, world } : null;
    },
    align: () => this.align,
    initial: () => this.initial,
    contentSize: () =>
      this.contentWidth !== null && this.contentHeight !== null
        ? { width: this.contentWidth, height: this.contentHeight }
        : null,
    onDismiss: () =>
      !this.dispatchEvent(new CustomEvent(CANVAS_DISMISS_EVENT, { bubbles: true, composed: true, cancelable: true })),
    onView: (view) => {
      const value = this.renderRoot.querySelector('.zoom-value');
      if (value) value.textContent = zoomLabel(view);
      this.dispatchEvent(new CustomEvent(CANVAS_CHANGE_EVENT, { detail: { view }, bubbles: true, composed: true }));
    },
    staticSize: () => this.chrome === 'none' && this.canvas,
    scroll: () => this.scrolling,
  });
  readonly #height = new PanelHeightController(
    this,
    () => this.renderRoot.querySelector<HTMLElement>('.panel')?.offsetHeight ?? 0,
  );
  #placeholderHeight = 0;
  #hasControls = false;

  constructor() {
    super();
    this.heading = null;
    this.subject = null;
    this.maximizable = false;
    this.maximized = false;
    this.resizable = false;
    this.canvas = false;
    this.contentWidth = null;
    this.contentHeight = null;
    this.initial = 'fit';
    this.align = 'center';
    this.fitMode = 'all';
    this.label = null;
    this.header = HEADER_CONVERTER.fromAttribute(this.getAttribute('header'));
    this.chrome = CHROME_CONVERTER.fromAttribute(this.getAttribute('chrome'));
    this.scrolling = this.hasAttribute('scrolling');
    this.addEventListener('keydown', this.#restoreOnEscape);
    this.addEventListener('wheel', this.#holdWheel, { passive: false });
  }

  get view(): ViewState {
    return this.#canvas.view;
  }

  fit(): void {
    this.#canvas.fit();
  }

  fitWidth(): void {
    this.#canvas.fitWidth();
  }

  fitTo(box: ViewportBox): void {
    this.#canvas.fitTo(box);
  }

  reset(corner?: ViewportPoint): void {
    this.#canvas.reset(corner);
  }

  zoom(factor: number): void {
    this.#canvas.zoom(factor);
  }

  apply(): void {
    this.#canvas.apply();
  }

  resetView(): void {
    this.#canvas.open();
  }

  /**
   * `resetView()` has a visible effect only on a canvas with chrome: a
   * chrome-less figure has no view to reopen, and a panel that is not a canvas
   * (a kanban's columns, a board that only scrolls) has none at all, so the
   * context menu leaves its "Reset view" item out.
   */
  get contextMenuActions(): ContextMenuActions {
    return { resetView: { run: () => this.resetView(), enabled: this.chrome !== 'none' && this.canvas } };
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('maximized') && this.maximized) {
      this.#placeholderHeight = this.renderRoot.querySelector<HTMLElement>('.panel')?.offsetHeight ?? 0;
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has('maximized')) this.#syncTopLayer();
    const rebuild =
      (changed.has('canvas') && this.canvas !== this.#canvas.attached) ||
      (changed.has('scrolling') && this.canvas) ||
      (changed.has('chrome') && this.canvas) ||
      (changed.has('align') && changed.get('align') !== undefined && this.canvas);
    if (rebuild) {
      if (this.canvas) this.#canvas.attach();
      else this.#canvas.detach();
    } else if (changed.has('contentWidth') || changed.has('contentHeight')) this.#canvas.sync();
  }

  protected override render(): unknown {
    this.#hasControls = Array.from(this.children).some((child) => child.slot === 'controls');
    const chromeless = this.chrome === 'none';
    const headerless = this.header === 'none';
    const maximizable = this.maximizable && !chromeless;
    const resizable = this.resizable && !chromeless;
    const maximized = this.maximized && maximizable;
    // A scrolling canvas has no view to control, so it alone is no reason for the menu.
    const showControls =
      !chromeless && ((this.canvas && !this.scrolling) || maximizable || resizable || this.#hasControls);
    const height = this.#height.height;
    return html`
      ${maximized ? html`<div class="placeholder" style="height:${this.#placeholderHeight}px"></div>` : nothing}
      <section
        class=${maximized ? 'panel is-maximized' : 'panel'}
        part="panel"
        popover=${maximized ? 'manual' : nothing}
        style=${height === null || !resizable ? nothing : `--dpk-dialog-panel-resized-height: ${height}px`}
        ?data-resizing=${resizable && this.#height.dragging}
        role=${chromeless ? 'figure' : nothing}
        aria-label=${chromeless ? (this.heading ?? nothing) : nothing}
      >
        ${
          chromeless || headerless
            ? nothing
            : html`<header part="header">
                <slot name="heading">
                  ${this.heading ? html`<span class="title" title=${this.heading}>${this.heading}</span>` : nothing}
                  ${this.subject ? html`<span class="subject" title=${this.subject}>${this.subject}</span>` : nothing}
                </slot>
                <div class="actions"><slot name="actions"></slot></div>
              </header>`
        }
        <slot name="toolbar"></slot>
        <div class="frame" ?data-controls=${showControls && !this.canvas}>
          ${this.canvas ? this.#renderCanvas() : html`<div class="body" part="body"><slot></slot></div>`}
          ${chromeless ? nothing : this.#renderControls(showControls)}
        </div>
        <slot name="footer"></slot>
      </section>
    `;
  }

  get #m(): PanelMessages {
    return panelMessages(this.#i18n.locale);
  }

  #renderCanvas(): TemplateResult {
    const tabindex = this.chrome === 'none' ? nothing : '0';
    return html`<div
      class="body canvas"
      part="body canvas"
      tabindex=${tabindex}
      aria-label=${this.label ?? (this.scrolling ? this.#m.canvasScroll : this.#m.canvas)}
    >
      <div class="world" part="world"><slot></slot></div>
      <slot name="overlay"></slot>
    </div>`;
  }

  #renderControls(show: boolean): TemplateResult {
    const m = this.#m;
    const groups = [
      this.canvas && !this.scrolling ? this.#renderZoom() : null,
      this.maximizable ? this.#renderMaximize() : null,
      this.resizable && !this.maximized ? this.#renderGrip() : null,
    ].filter((group): group is TemplateResult => group !== null);
    return html`<div class="controls" part="controls" role="toolbar" aria-label=${m.controls} ?hidden=${!show}>
      <slot name="controls" @slotchange=${this.#onControlsChange}></slot>
      ${groups.map((group, index) => html`${index > 0 || this.#hasControls ? html`<span class="separator"></span>` : nothing}${group}`)}
    </div>`;
  }

  /** The value is written straight from `onView`, so it stays static text here, never a binding. */
  #renderZoom(): TemplateResult {
    const m = this.#m;
    return html`<button type="button" aria-label=${m.zoomOut} title=${m.zoomOut} @click=${() => this.zoom(1 / 1.1)}>
        ${iconMinus()}
      </button>
      <button
        type="button"
        class="zoom-value"
        title=${m.fit}
        aria-label=${m.fit}
        @click=${() => (this.fitMode === 'width' ? this.fitWidth() : this.fit())}
      >
        100%
      </button>
      <button type="button" aria-label=${m.zoomIn} title=${m.zoomIn} @click=${() => this.zoom(1.1)}>
        ${iconPlus()}
      </button>`;
  }

  #renderMaximize(): TemplateResult {
    const label = this.maximized ? this.#m.restore : this.#m.maximize;
    return html`<button
      type="button"
      class="maximize"
      aria-label=${label}
      title=${label}
      aria-pressed=${this.maximized ? 'true' : 'false'}
      @click=${() => this.#toggle(!this.maximized)}
    >
      ${this.maximized ? iconMinimize() : iconMaximize()}
    </button>`;
  }

  #renderGrip(): TemplateResult {
    const m = this.#m;
    const on = this.#height.handlers;
    return html`<div
      class="grip"
      part="grip"
      role="separator"
      tabindex="0"
      aria-orientation="horizontal"
      aria-label=${m.resize}
      title=${m.resizeHint}
      @pointerdown=${on.pointerdown}
      @pointermove=${on.pointermove}
      @pointerup=${on.pointerup}
      @pointercancel=${on.pointercancel}
      @keydown=${on.keydown}
      @dblclick=${on.dblclick}
    >
      ${iconGripHorizontal()}
    </div>`;
  }

  readonly #onControlsChange = (event: Event): void => {
    if (!(event.target instanceof HTMLSlotElement)) return;
    const has = event.target.assignedElements({ flatten: true }).length > 0;
    if (has !== this.#hasControls) this.requestUpdate();
  };

  #toggle(maximized: boolean): void {
    if (maximized === this.maximized) return;
    this.maximized = maximized;
    this.dispatchEvent(
      new CustomEvent(MAXIMIZE_CHANGE_EVENT, { detail: { maximized }, bubbles: true, composed: true }),
    );
  }

  /**
   * Lifts the maximized panel into the top layer, so no ancestor's overflow,
   * transform or stacking context can clip it. Without the Popover API the
   * fixed positioning alone covers the viewport. Removing the `popover`
   * attribute on restore takes it out of the top layer again.
   */
  #syncTopLayer(): void {
    const panel = this.renderRoot.querySelector<HTMLElement>('.panel');
    if (!this.maximized || !panel || typeof panel.showPopover !== 'function') return;
    if (panel.matches(':popover-open')) return;
    try {
      panel.showPopover();
    } catch {
      /* not in a document yet */
    }
  }

  readonly #holdWheel = (event: WheelEvent): void => {
    if (!this.maximized || event.defaultPrevented) return;
    const path = event.composedPath();
    const boxes = path.slice(0, Math.max(0, path.indexOf(this))).flatMap((node) => {
      if (!(node instanceof Element)) return [];
      const { overflowX, overflowY } = getComputedStyle(node);
      return [
        {
          overflowX,
          scrollLeft: node.scrollLeft,
          scrollWidth: node.scrollWidth,
          clientWidth: node.clientWidth,
          overflowY,
          scrollTop: node.scrollTop,
          scrollHeight: node.scrollHeight,
          clientHeight: node.clientHeight,
        },
      ];
    });
    if (!scrollsInside(boxes, event.deltaX, event.deltaY)) event.preventDefault();
  };

  readonly #restoreOnEscape = (event: KeyboardEvent): void => {
    if (!this.maximized || event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    this.#toggle(false);
  };
}

const zoomLabel = (view: ViewState): string => `${Math.round(view.scale * 100)}%`;
