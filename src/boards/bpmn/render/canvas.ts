import { html, nothing, svg, type TemplateResult } from 'lit';

import type {
  BpmnBandsView,
  BpmnCanvasView,
  BpmnFlowLabelView,
  BpmnFlowView,
  BpmnNodeLabelView,
  BpmnNodeView,
} from '../present';

import { edgeBody } from '../../../components/diagram/edge';
import { bpmnNodeShape } from '../view';

export type BpmnHandlers = {
  readonly edges: (content: unknown) => TemplateResult;
  readonly openNode: (id: string) => void;
  readonly openEdge: (id: string) => void;
  readonly openComment: (target: string) => void;
};

export const renderCanvas = (view: BpmnCanvasView, handlers: BpmnHandlers): TemplateResult => html`
  ${view.bands === null ? nothing : renderBands(view.bands, handlers)}
  ${handlers.edges(view.flows.map((flow) => renderFlow(flow, handlers)))}
  ${view.nodes.map((node) => renderNode(node, handlers))}
  ${view.nodeLabels.map((label) => renderNodeLabel(label, handlers))}
  ${view.flowLabels.map((label) => renderFlowLabel(label, handlers))}
`;

const renderBands = (bands: BpmnBandsView, handlers: BpmnHandlers): TemplateResult => html`
  <div class="bpmn-frames">
    ${bands.pools.map(
      (pool) => html`
        <div
          class=${pool.className}
          style="top:${pool.top}px;height:${pool.height}px;width:${bands.width}px;--bpmn-hue:var(${pool.hue})"
          data-bpmn-pool-frame=${pool.id}
        >
          ${pool.lanes.map(
            (lane) => html`<div
              class="bpmn-lane"
              style="top:${lane.top}px;height:${lane.height}px"
              data-bpmn-lane-frame=${lane.id}
            ></div>`,
          )}
          <button
            type="button"
            class="bpmn-pool-head"
            data-dpk-target=${pool.target}
            data-grill-questions=${pool.grillQuestions ?? nothing}
            title=${pool.name}
            @click=${() => handlers.openComment(pool.target)}
          >
            ${pool.name}
          </button>
          ${pool.lanes.map(
            (lane) => html`<button
              type="button"
              class="bpmn-lane-head"
              style="top:${lane.top}px;height:${lane.height}px"
              data-dpk-target=${lane.target}
              data-grill-questions=${lane.grillQuestions ?? nothing}
              title=${lane.name}
              @click=${() => handlers.openComment(lane.target)}
            >
              ${lane.name}
            </button>`,
          )}
        </div>
      `,
    )}
  </div>
`;

const renderFlow = (flow: BpmnFlowView, handlers: BpmnHandlers): TemplateResult => {
  const select = (): void => handlers.openEdge(flow.id);
  return svg`
    <g class=${flow.className} data-flow=${flow.id}>
      <title>${flow.title}</title>
      ${edgeBody({
        d: flow.d,
        ends: flow.ends,
        flow: flow.flow,
        hit: {
          label: flow.ariaLabel,
          onSelect: select,
          ...(flow.grillQuestions === null ? {} : { questions: flow.grillQuestions }),
        },
      })}
    </g>
  `;
};

const renderNode = (node: BpmnNodeView, handlers: BpmnHandlers): TemplateResult => html`
  <button
    type="button"
    class=${node.className}
    data-node=${node.id}
    data-grill-questions=${node.grillQuestions ?? nothing}
    data-dpk-target=${node.target}
    style="left:${node.x}px; top:${node.y}px; width:${node.width}px; height:${node.height}px"
    aria-label=${node.ariaLabel ?? nothing}
    aria-pressed=${node.selected ? 'true' : 'false'}
    title=${node.titleText}
    @click=${() => handlers.openNode(node.id)}
  >
    ${bpmnNodeShape(node.node)}
    ${
      node.label === null
        ? node.annotationLines === null
          ? nothing
          : html`<span class="bpmn-annotation-text" data-dpk-full-text=${node.annotationFullText ?? nothing}
              >${node.annotationLines.map((line) => html`<span>${line}</span>`)}</span
            >`
        : html`<span class="bpmn-task-label">${node.label}</span>`
    }
  </button>
`;

const renderNodeLabel = (label: BpmnNodeLabelView, handlers: BpmnHandlers): TemplateResult => html`
  <span
    class=${label.className}
    style="left:${label.x}px; top:${label.y}px; width:${label.width}px; height:${label.height}px"
    data-node-label=${label.id}
    data-dpk-full-text=${label.fullText ?? nothing}
    title=${label.titleText}
    @click=${() => handlers.openNode(label.id)}
  >
    ${label.lines.map((line) => html`<span>${line}</span>`)}
  </span>
`;

const renderFlowLabel = (label: BpmnFlowLabelView, handlers: BpmnHandlers): TemplateResult => html`
  <span class="bpmn-flow-label-slot" style="left:${label.x}px; top:${label.y}px">
    <button
      type="button"
      class=${label.className}
      data-flow-label=${label.id}
      data-dpk-target=${label.target}
      data-dpk-check="off"
      title=${label.titleText}
      @click=${() => handlers.openEdge(label.id)}
    >
      ${label.label}
    </button>
  </span>
`;
