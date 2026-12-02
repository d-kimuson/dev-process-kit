import { html, nothing, svg, type TemplateResult } from 'lit';

import type { StateCanvasView, StateLabelView, StateNodeView, StateTransitionView } from '../present';

import { edgeBody } from '../../../components/diagram/edge';

export type StateHandlers = {
  readonly edges: (content: unknown) => TemplateResult;
  readonly openNode: (id: string) => void;
  readonly openEdge: (id: string) => void;
  readonly nodeDragStart: (event: PointerEvent, id: string) => void;
  readonly consumeDragClick: () => boolean;
};

export const renderCanvas = (view: StateCanvasView, handlers: StateHandlers): TemplateResult => html`
  ${handlers.edges(view.transitions.map((transition) => renderTransition(transition, handlers)))}
  ${view.states.map((state) => renderState(state, handlers))}
  ${view.labels.map((label) => renderLabel(label, handlers))}
`;

const renderTransition = (transition: StateTransitionView, handlers: StateHandlers): TemplateResult => {
  const select = (): void => handlers.openEdge(transition.id);
  return svg`
    <g class=${transition.className} data-transition=${transition.id}>
      <title>${transition.title}</title>
      ${edgeBody({
        d: transition.d,
        ends: transition.ends,
        flow: true,
        hit: { label: transition.ariaLabel, onSelect: select },
      })}
    </g>
  `;
};

const renderState = (state: StateNodeView, handlers: StateHandlers): TemplateResult => html`
  <button
    type="button"
    class=${state.className}
    data-state=${state.id}
    data-grill-questions=${state.grillQuestions ?? nothing}
    data-dpk-target=${state.target}
    style="left:${state.x}px; top:${state.y}px; width:${state.width}px; height:${state.height}px"
    aria-pressed=${state.selected ? 'true' : 'false'}
    title=${state.titleText}
    @pointerdown=${(event: PointerEvent) => handlers.nodeDragStart(event, state.id)}
    @click=${() => {
      if (!handlers.consumeDragClick()) handlers.openNode(state.id);
    }}
  >
    <span class="state-title">
      ${state.initial ? html`<span class="state-initial-mark" aria-hidden="true"></span>` : nothing}
      ${state.terminal ? html`<span class="state-terminal-mark" aria-hidden="true"></span>` : nothing}
      <span class="state-name">${state.name}</span>
    </span>
    ${state.code === null ? nothing : html`<span class="state-code">${state.code}</span>`}
  </button>
`;

const renderLabel = (label: StateLabelView, handlers: StateHandlers): TemplateResult => html`
  <span class="state-label-slot" style="left:${label.x}px; top:${label.y}px">
    <button
      type="button"
      class=${label.className}
      style="max-width:${label.maxWidth}px"
      data-transition-label=${label.id}
      data-grill-questions=${label.grillQuestions ?? nothing}
      data-dpk-target=${label.target}
      data-dpk-check="off"
      title=${label.titleText}
      @click=${() => handlers.openEdge(label.id)}
    >
      ${label.title}
    </button>
  </span>
`;
