import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { FormalModelMessages } from '../messages';
import type { CommentRef } from './world';

import { DRAWER, type ActionDetailView, type ActionView, type DetailSectionView } from '../present';
import { closeIcon, detailIcon, drawerIcon } from './icons';

export type ControlsProps = {
  readonly drawerOpen: boolean;
  readonly frames: boolean;
  readonly showExpr: boolean;
  readonly picked: boolean;
};

export type ControlsHandlers = {
  readonly toggleDrawer: () => void;
  readonly toggleFrames: () => void;
  readonly toggleExpr: () => void;
  readonly clearSelection: () => void;
};

/** The floating toggles over the canvas. */
export const renderControls = (
  props: ControlsProps,
  m: FormalModelMessages,
  handlers: ControlsHandlers,
): TemplateResult => html`<div slot="controls" class="qc-controls">
  <button
    type="button"
    class="qc-toggle qc-drawer-toggle"
    aria-expanded=${props.drawerOpen ? 'true' : 'false'}
    aria-pressed=${props.drawerOpen ? 'true' : 'false'}
    aria-controls="qc-drawer"
    @click=${handlers.toggleDrawer}
  >
    ${drawerIcon}<span>${m.actions}</span>
  </button>
  <button
    type="button"
    class="qc-toggle"
    aria-pressed=${props.frames ? 'true' : 'false'}
    data-tone="amber"
    @click=${handlers.toggleFrames}
  >
    ${m.bcFrames}
  </button>
  <button
    type="button"
    class="qc-toggle"
    aria-pressed=${props.showExpr ? 'true' : 'false'}
    @click=${handlers.toggleExpr}
  >
    ${m.showExpr}
  </button>
  <button type="button" class="qc-btn qc-btn--danger" ?hidden=${!props.picked} @click=${handlers.clearSelection}>
    ${m.clearSelection}
  </button>
</div>`;

export type OverlayProps = {
  readonly drawerOpen: boolean;
  readonly drawerWidth: number;
  readonly drawerLimit: number;
  readonly showParams: boolean;
  readonly hasDiff: boolean;
  readonly actions: readonly ActionView[];
  readonly detailAction: string | null;
  readonly detail: ActionDetailView | null;
};

export type OverlayHandlers = {
  readonly ref: CommentRef;
  /** Keeps a press inside the drawer from reaching the canvas under it. */
  readonly stop: (event: Event) => void;
  readonly resizeDown: (event: PointerEvent) => void;
  readonly resizeMove: (event: PointerEvent) => void;
  readonly resizeEnd: (event: Event) => void;
  readonly resizeKeydown: (event: KeyboardEvent) => void;
  readonly resizeDblClick: (event: Event) => void;
  readonly toggleParams: () => void;
  readonly closeDrawer: () => void;
  readonly listScroll: () => void;
  readonly listOver: (event: Event) => void;
  readonly listLeave: () => void;
  readonly actionClick: (id: string) => void;
  readonly detailClick: (event: Event, id: string) => void;
  readonly closeDetail: () => void;
};

/** The legend, the Action drawer docked on the canvas's right edge, and the open action's detail. */
export const renderOverlay = (
  props: OverlayProps,
  m: FormalModelMessages,
  handlers: OverlayHandlers,
): TemplateResult => html`<div slot="overlay" class="qc-overlay">
  <div class="qc-legend">
    <span class="qc-legend-item"><span class="qc-chip qc-chip--blue qc-chip--mono">R</span>${m.read}</span>
    <span class="qc-legend-item"><span class="qc-chip qc-chip--green qc-chip--mono">W</span>${m.write}</span>
    <span class="qc-legend-item"><span class="qc-chip qc-chip--violet qc-chip--mono">R·W</span>${m.both}</span>
    ${
      props.hasDiff
        ? html`<span class="qc-legend-item"
              ><span class="qc-chip qc-chip--green qc-chip--mono">+</span>${m.legendAdded}</span
            >
            <span class="qc-legend-item"
              ><span class="qc-chip qc-chip--danger qc-chip--mono">−</span>${m.legendRemoved}</span
            >
            <span class="qc-legend-item"
              ><span class="qc-chip qc-chip--amber qc-chip--mono">~</span>${m.legendChanged}</span
            >`
        : nothing
    }
  </div>
  <section
    class="qc-drawer"
    id="qc-drawer"
    aria-label=${m.actions}
    ?hidden=${!props.drawerOpen}
    @wheel=${handlers.stop}
    @pointerdown=${handlers.stop}
    @pointerup=${handlers.stop}
    @click=${handlers.stop}
  >
    <div
      class="qc-drawer-resize"
      role="separator"
      aria-orientation="vertical"
      aria-label=${m.resizeDrawer}
      aria-valuemin=${DRAWER.min}
      aria-valuemax=${props.drawerLimit}
      aria-valuenow=${props.drawerWidth}
      tabindex="0"
      @pointerdown=${handlers.resizeDown}
      @pointermove=${handlers.resizeMove}
      @pointerup=${handlers.resizeEnd}
      @pointercancel=${handlers.resizeEnd}
      @lostpointercapture=${handlers.resizeEnd}
      @keydown=${handlers.resizeKeydown}
      @dblclick=${handlers.resizeDblClick}
    ></div>
    <div class="qc-drawer-head">
      <span class="qc-drawer-title">${m.actions}</span>
      <button
        type="button"
        class="qc-toggle qc-params-toggle"
        aria-pressed=${props.showParams ? 'true' : 'false'}
        @click=${handlers.toggleParams}
      >
        ${m.params}
      </button>
      <button
        type="button"
        class="qc-drawer-close"
        aria-label=${m.closeDrawer}
        title=${m.closeDrawer}
        aria-controls="qc-drawer"
        @click=${handlers.closeDrawer}
      >
        ${closeIcon}
      </button>
    </div>
    <div class="qc-right-body">
      <div class="qc-action-list-wrap" @scroll=${handlers.listScroll}>
        <ul class="qc-action-list" @mouseover=${handlers.listOver} @mouseleave=${handlers.listLeave}>
          ${repeat(
            props.actions,
            (action) => action.id,
            (action) => renderAction(action, props.detailAction === action.id, m, handlers),
          )}
        </ul>
      </div>
    </div>
  </section>
  <div class="qc-detail-caret" aria-hidden="true" hidden></div>
  ${renderDetail(props.detail, m, handlers)}
</div>`;

const renderSig = (name: string, params: readonly string[]): TemplateResult => {
  if (params.length === 0) return html`${name}()`;
  return html`<span class="qc-sig-full"
      >${name}(${params.map(
        (param, index) => html`<span class="qc-sig-param">${param}${index < params.length - 1 ? ',' : ''}</span>`,
      )})</span
    ><span class="qc-sig-short">${name}(…)</span>`;
};

const renderAction = (
  action: ActionView,
  detailOpen: boolean,
  m: FormalModelMessages,
  handlers: OverlayHandlers,
): TemplateResult => html`<li class="qc-action-row" data-row=${action.id} ?hidden=${action.hidden}>
  <button
    type="button"
    class=${action.className}
    data-action=${action.id}
    data-status=${action.diff}
    aria-pressed=${action.locked ? 'true' : 'false'}
    data-dpk-target=${handlers.ref('action', action.id)}
    @click=${() => handlers.actionClick(action.id)}
  >
    <span class="qc-action-head"
      ><code class="qc-action-name">${renderSig(action.name, action.params)}</code>${
        action.diff === 'same'
          ? nothing
          : html`<span class="qc-diff-badge is-${action.diff}"
              ><span aria-hidden="true">${action.symbol}</span>${m.diffLabel(action.diff)}</span
            >`
      }<span class="qc-kind is-${action.kind}">${action.kind}</span></span
    >
    <span class="qc-action-summary">${action.summary}</span>
    <span class="qc-action-chips"
      >${action.chips.map(
        (chip) =>
          html`<span
            class=${`qc-mchip qc-mchip--${chip.kind}${chip.focused ? ' is-bc-focus' : ''}`}
            data-bc=${chip.bc}
            title=${chip.title}
            ><span class="qc-mchip-kind">${chip.label}</span> <span class="qc-mchip-name">${chip.name}</span></span
          >`,
      )}</span
    >
  </button>
  <button
    type="button"
    class="qc-action-detail-btn"
    data-action-detail=${action.id}
    aria-label=${m.detailOf(action.name)}
    aria-expanded=${detailOpen ? 'true' : 'false'}
    aria-controls="qc-action-tooltip"
    title=${m.detail}
    @click=${(event: Event) => handlers.detailClick(event, action.id)}
  >
    ${detailIcon}
  </button>
</li>`;

const renderDetail = (
  detail: ActionDetailView | null,
  m: FormalModelMessages,
  handlers: OverlayHandlers,
): TemplateResult => {
  if (detail === null) {
    return html`<div
      class="qc-tooltip"
      id="qc-action-tooltip"
      role="dialog"
      aria-label=${m.actionDetail}
      hidden
    ></div>`;
  }
  return html`<div
    class="qc-tooltip"
    id="qc-action-tooltip"
    role="dialog"
    aria-label=${m.actionDetail}
    @wheel=${handlers.stop}
    @pointerdown=${handlers.stop}
    @pointerup=${handlers.stop}
    @click=${handlers.stop}
  >
    <div class="qc-tooltip-bar">
      <span class="qc-tooltip-bar-label">${m.actionDetail}</span>
      <button
        type="button"
        class="qc-tooltip-close"
        aria-label=${m.closeDetail}
        title=${m.close}
        @click=${handlers.closeDetail}
      >
        ${closeIcon}
      </button>
    </div>
    <div class="qc-tooltip-body">
      <div class="qc-tooltip-head">
        <span class="qc-tooltip-name">${renderSig(detail.name, detail.params)}</span>
        <span class="qc-tooltip-chips"
          ><span class="qc-kind is-${detail.kind}">${detail.kind}</span>${
            detail.diff === 'same'
              ? nothing
              : html`<span class="qc-diff-badge is-${detail.diff}"
                  ><span aria-hidden="true">${detail.symbol}</span>${m.diffLabel(detail.diff)}</span
                >`
          }</span
        >
      </div>
      <p class="qc-tooltip-summary">
        ${
          detail.beforeSummary === null
            ? detail.summary
            : html`<del>${detail.beforeSummary}</del> <ins>${detail.summary}</ins>`
        }
      </p>
      <p class="qc-tooltip-meta">${detail.meta}</p>
      ${detail.sections.map((section) => renderSection(detail.id, section, m, handlers.ref))}
    </div>
  </div>`;
};

const renderSection = (
  action: string,
  section: DetailSectionView,
  m: FormalModelMessages,
  ref: CommentRef,
): TemplateResult => html`<div class="qc-tooltip-section">
  <div class="qc-tooltip-label is-${section.tone}">${section.label}</div>
  <ul class="qc-tooltip-items">
    ${
      section.steps.length === 0
        ? html`<li class="qc-tooltip-empty">${m.none}</li>`
        : section.steps.map(
            (step) => html`<li
              class=${step.diff === 'same' ? 'qc-tooltip-item' : `qc-tooltip-item is-${step.diff}`}
              data-status=${step.diff}
              data-dpk-target=${ref(section.tone === 'read' ? 'guard' : 'write', action, step.key)}
            >
              <span class="qc-tooltip-line"
                >${
                  step.diff === 'same'
                    ? nothing
                    : html`<span class="qc-diff-mark is-${step.diff}" aria-hidden="true">${step.symbol}</span>`
                }<span class="qc-tooltip-text"
                  >${
                    step.beforeLabel === null
                      ? step.label
                      : html`<del>${step.beforeLabel}</del> <ins>${step.label}</ins>`
                  }</span
                ><span class="qc-tooltip-target"
                  ><code
                    >${
                      step.beforeTarget === null
                        ? step.target
                        : html`<del>${step.beforeTarget}</del> → <ins>${step.target}</ins>`
                    }</code
                  ></span
                ></span
              >
              <code class="qc-tooltip-expr qc-expr"
                >${
                  step.beforeExpr === null ? step.expr : html`<del>${step.beforeExpr}</del> → <ins>${step.expr}</ins>`
                }</code
              >
            </li>`,
          )
    }
  </ul>
</div>`;
