import { html, nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { ContextMenuActions } from '../../../core/context-menu/types';
import type { ViewportController } from '../../../core/dom/viewport';
import type { PanelDetail } from '../../../core/panel/dom/host';
import type { ViewportAlign, ViewportBox, ViewState } from '../../../lib/layout/viewport';

import { type DpkDialogPanel } from '../../../components/dialog-panel/index';
import { DIAGRAM_VIEW_EVENT } from '../../../core/events';
import { inSidePanel } from '../../../core/layouts/panel/index';
import { defineDetailFields, type CanvasDetail } from '../components/detail-fields';
import { BoardChromeBase } from '../element';
import { classNames, type ElementState, type GraphSelection, type SelectionRef } from '../model';
import { diagramStyles } from '../styles';

export type DiagramViewport = Pick<
  ViewportController,
  'apply' | 'fit' | 'fitTo' | 'fitWidth' | 'reset' | 'zoom' | 'view'
>;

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

  /** A chrome-less figure is already fitted and has no view to move. */
  get contextMenuActions(): ContextMenuActions {
    return { resetView: { run: () => this.resetView(), enabled: !this.chromeless } };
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
          this.dispatchEvent(new CustomEvent(DIAGRAM_VIEW_EVENT, { detail: { view }, bubbles: true, composed: true }));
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
