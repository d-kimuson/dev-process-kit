import { html, nothing, svg, type TemplateResult } from 'lit';

import type { DependencyDirection } from '../model';
import type {
  DependencyCanvasView,
  DependencyEdgeView,
  DependencyLegendView,
  DependencyNodeView,
  DependencyToolbarView,
} from '../present';

import { edgeBody } from '../../../components/diagram/edge';

export type DependencyHandlers = {
  readonly edges: (content: unknown) => TemplateResult;
  readonly setDirection: (direction: DependencyDirection) => void;
  readonly toggleTransitive: () => void;
  readonly toggleCycles: () => void;
  readonly openNode: (id: string) => void;
  readonly openEdge: (id: string) => void;
  readonly nodeDragStart: (event: PointerEvent, id: string) => void;
  readonly consumeDragClick: () => boolean;
};

export const renderToolbar = (view: DependencyToolbarView, handlers: DependencyHandlers): TemplateResult => html`
  <div class="dep-direction" role="group" aria-label=${view.directionLabel}>
    ${view.directions.map(
      (direction) => html`
        <button
          type="button"
          data-direction=${direction.id}
          aria-pressed=${direction.pressed ? 'true' : 'false'}
          @click=${() => handlers.setDirection(direction.id)}
        >
          ${direction.label}
        </button>
      `,
    )}
  </div>
  <button
    type="button"
    class="dpk-btn dpk-btn--ghost dep-toggle"
    data-toggle="transitive"
    aria-pressed=${view.transitive.pressed ? 'true' : 'false'}
    @click=${() => handlers.toggleTransitive()}
  >
    ${view.transitive.label}
  </button>
  <button
    type="button"
    class="dpk-btn dpk-btn--ghost dep-toggle"
    data-toggle="cycles"
    aria-pressed=${view.cycles.pressed ? 'true' : 'false'}
    aria-label=${view.cycles.ariaLabel}
    ?disabled=${view.cycles.disabled}
    @click=${() => handlers.toggleCycles()}
  >
    ${view.cycles.label}
  </button>
`;

export const renderLegend = (view: DependencyLegendView): TemplateResult => html`<div class="diagram-legend">
  <span><i class="dep-swatch-direction"></i>${view.direction}</span>
  <span><i class="dep-swatch-outgoing"></i>${view.outgoing}</span>
  <span><i class="dep-swatch-incoming"></i>${view.incoming}</span>
  <span><i class="dep-swatch-cycle"></i>${view.cycle}</span>
</div>`;

export const renderCanvas = (view: DependencyCanvasView, handlers: DependencyHandlers): TemplateResult =>
  html`${handlers.edges(view.edges.map((edge) => renderEdge(edge, handlers)))}${view.nodes.map((node) =>
    renderNode(node, handlers),
  )}`;

const renderEdge = (edge: DependencyEdgeView, handlers: DependencyHandlers): TemplateResult => {
  const select = (): void => handlers.openEdge(edge.id);
  return svg`
    <g class=${edge.className} data-dependency=${edge.id} data-dpk-target=${edge.target} data-dpk-check="off">
      <title>${edge.title}</title>
      ${edgeBody({
        d: edge.d,
        ends: edge.end === null ? [] : [edge.end],
        flow: true,
        hit: { label: edge.ariaLabel, onSelect: select },
      })}
      ${
        edge.junction === null
          ? nothing
          : svg`<circle class="dep-junction" cx=${edge.junction.x} cy=${edge.junction.y} r="3"></circle>`
      }
    </g>
  `;
};

const renderNode = (node: DependencyNodeView, handlers: DependencyHandlers): TemplateResult => html`
  <button
    type="button"
    class=${node.className}
    data-module=${node.id}
    data-grill-questions=${node.grillQuestions ?? nothing}
    data-dpk-target=${node.target}
    style="left:${node.x}px; top:${node.y}px; width:${node.width}px; height:${node.height}px"
    aria-pressed=${node.selected ? 'true' : 'false'}
    aria-label=${node.ariaLabel}
    title=${node.titleText}
    @pointerdown=${(event: PointerEvent) => handlers.nodeDragStart(event, node.id)}
    @click=${() => {
      if (!handlers.consumeDragClick()) handlers.openNode(node.id);
    }}
  >
    <span class="dep-head">
      <span class="dep-layer">${node.layer}</span>
      ${node.cyclic ? html`<span class="dep-cycle-badge">${node.cycleBadge}</span>` : nothing}
    </span>
    <span class="dep-name">${node.name}</span>
    <span class="dep-path">${node.path}</span>
  </button>
`;
