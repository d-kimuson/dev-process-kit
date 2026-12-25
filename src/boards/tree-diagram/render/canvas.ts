import { html, nothing, svg, type TemplateResult } from 'lit';
import { live } from 'lit/directives/live.js';

import type {
  TreeActionsView,
  TreeCanvasView,
  TreeChipView,
  TreeLegendItem,
  TreeLegendView,
  TreeLevelView,
  TreeLinkView,
  TreeNodeView,
  TreeToggleView,
} from '../present';

import { edgeBody } from '../../../components/diagram/edge';

export type TreeHandlers = {
  readonly edges: (content: unknown) => TemplateResult;
  readonly openNode: (id: string) => void;
  readonly openLink: (id: string) => void;
  readonly nodeKey: (event: KeyboardEvent, id: string) => void;
  readonly nodeDragStart: (event: PointerEvent, id: string) => void;
  readonly consumeDragClick: () => boolean;
  readonly toggleNode: (id: string) => void;
  readonly startAdding: (parent: string) => void;
  readonly changeAdding: (parent: string, value: string) => void;
  readonly addKey: (event: KeyboardEvent, parent: string) => void;
  readonly moveUnder: (id: string, parent: string) => void;
  readonly moveBy: (id: string, step: -1 | 1) => void;
};

export const renderCanvas = (view: TreeCanvasView, handlers: TreeHandlers): TemplateResult => html`
  ${view.levels.map(renderLevel)}
  ${handlers.edges(
    svg`${view.edges.map((edge) => svg`<path class=${edge.className} data-tree-edge=${edge.id} d=${edge.d}></path>`)}
    ${view.edgeLabels.map(
      (label) =>
        svg`<text class=${label.className} data-edge-label=${label.id} x=${label.x} y=${label.y} text-anchor=${label.anchor}>${label.text}</text>`,
    )}
    ${view.links.map((link) => renderLink(link, handlers))}`,
  )}
  ${view.chips.map((chip) => renderChip(chip, handlers))}
  <div class="tree-items" role="tree" aria-label=${view.treeLabel}>
    ${view.nodes.map((node) => renderNode(node, handlers))}
  </div>
  ${view.nodes.map((node) => (node.toggle === null ? nothing : renderToggle(node.toggle, handlers)))}
  ${view.actions === null ? nothing : renderActions(view.actions, handlers)}
  ${view.legend === null ? nothing : renderLegend(view.legend)}
`;

const renderLevel = (level: TreeLevelView): TemplateResult => html`<div
  class=${level.className}
  data-level=${level.depth}
  aria-hidden="true"
  style="left:${level.x}px; top:${level.y}px; width:${level.width}px; height:${level.height}px"
>
  <span class="tree-level-label">${level.label}</span>
</div>`;

const renderLink = (link: TreeLinkView, handlers: TreeHandlers): TemplateResult => svg`
  <g class=${link.className} data-tone=${link.tone} data-link=${link.id} data-dpk-target=${link.target} data-dpk-check="off">
    <title>${link.title}</title>
    ${edgeBody({
      d: link.d,
      ends: link.end === null ? [] : [link.end],
      flow: false,
      hit: {
        label: link.ariaLabel,
        onSelect: () => handlers.openLink(link.id),
        ...(link.grillQuestions === null ? {} : { questions: link.grillQuestions }),
      },
    })}
  </g>
`;

const renderChip = (chip: TreeChipView, handlers: TreeHandlers): TemplateResult => html`<button
  type="button"
  class=${chip.className}
  data-tone=${chip.tone}
  ?data-shortened=${chip.shortened}
  data-dpk-full-text=${chip.shortened ? chip.label : nothing}
  title=${chip.label}
  data-link-label=${chip.id}
  tabindex="-1"
  aria-hidden="true"
  style="left:${chip.x}px; top:${chip.y}px; width:${chip.width}px; height:${chip.height}px"
  @click=${() => handlers.openLink(chip.id)}
>
  ${chip.label}
</button>`;

const renderNode = (node: TreeNodeView, handlers: TreeHandlers): TemplateResult => html`
  <div
    role="treeitem"
    tabindex="0"
    class=${node.className}
    data-tone=${node.tone}
    data-node=${node.id}
    data-grill-questions=${node.grillQuestions ?? nothing}
    data-dpk-target=${node.target}
    style="left:${node.x}px; top:${node.y}px; width:${node.width}px; height:${node.height}px"
    aria-level=${node.level}
    aria-setsize=${node.setSize}
    aria-posinset=${node.posInSet}
    aria-selected=${node.selected ? 'true' : 'false'}
    aria-expanded=${node.expanded === null ? nothing : node.expanded ? 'true' : 'false'}
    title=${node.titleText}
    @pointerdown=${(event: PointerEvent) => handlers.nodeDragStart(event, node.id)}
    @click=${() => {
      if (!handlers.consumeDragClick()) handlers.openNode(node.id);
    }}
    @keydown=${(event: KeyboardEvent) => handlers.nodeKey(event, node.id)}
  >
    <span class="tree-label">${node.label}</span>
    ${node.detail === null ? nothing : html`<span class="tree-detail">${node.detail}</span>`}
    ${node.tooDeep === null ? nothing : html`<span class="tree-deep">${node.tooDeep}</span>`}
  </div>
`;

const renderToggle = (toggle: TreeToggleView, handlers: TreeHandlers): TemplateResult => html`
  <button
    type="button"
    class=${toggle.className}
    data-toggle=${toggle.id}
    tabindex="-1"
    style="left:${toggle.x}px; top:${toggle.y}px"
    aria-expanded=${toggle.folded ? 'false' : 'true'}
    aria-label=${toggle.label}
    title=${toggle.label}
    @click=${(event: Event) => {
      event.stopPropagation();
      handlers.toggleNode(toggle.id);
    }}
  >
    ${toggle.text}
  </button>
`;

const renderAdd = (actions: TreeActionsView, handlers: TreeHandlers): TemplateResult =>
  actions.add.kind === 'button'
    ? html`<button type="button" class="dpk-btn" data-action="add" @click=${() => handlers.startAdding(actions.id)}>
        ${actions.add.label}
      </button>`
    : html`<input
          class="dpk-input"
          aria-label=${actions.add.ariaLabel}
          placeholder=${actions.add.placeholder}
          .value=${actions.add.value}
          @input=${(event: Event) => {
            const input = event.currentTarget;
            if (input instanceof HTMLInputElement) handlers.changeAdding(actions.id, input.value);
          }}
          @keydown=${(event: KeyboardEvent) => handlers.addKey(event, actions.id)}
        />
        ${actions.add.failed ? html`<span class="tree-actions-error" role="alert">${actions.add.error}</span>` : nothing}`;

const renderMove = (actions: TreeActionsView, handlers: TreeHandlers): TemplateResult | typeof nothing => {
  const move = actions.move;
  if (move === null) return nothing;
  return html`
    <button
      type="button"
      class="dpk-btn dpk-btn--ghost tree-step"
      data-action="earlier"
      aria-label=${move.earlier.label}
      title=${move.earlier.label}
      ?disabled=${!move.earlier.enabled}
      @click=${() => handlers.moveBy(actions.id, -1)}
    >
      ↑
    </button>
    <button
      type="button"
      class="dpk-btn dpk-btn--ghost tree-step"
      data-action="later"
      aria-label=${move.later.label}
      title=${move.later.label}
      ?disabled=${!move.later.enabled}
      @click=${() => handlers.moveBy(actions.id, 1)}
    >
      ↓
    </button>
    <select
      class="dpk-input tree-move"
      data-action="move"
      aria-label=${move.ariaLabel}
      .value=${live('')}
      @change=${(event: Event) => {
        const select = event.currentTarget;
        if (!(select instanceof HTMLSelectElement) || select.value === '') return;
        handlers.moveUnder(actions.id, select.value);
      }}
    >
      <option value="" selected>${move.label}</option>
      ${move.options.map((option) => html`<option value=${option.id}>${option.label}</option>`)}
    </select>
    ${move.failed ? html`<span class="tree-actions-error" role="alert">${move.error}</span>` : nothing}
  `;
};

const renderActions = (actions: TreeActionsView, handlers: TreeHandlers): TemplateResult => html`
  <div
    class="tree-actions"
    data-for=${actions.id}
    style="left:${actions.left}px; top:${actions.top}px"
    @click=${(event: Event) => event.stopPropagation()}
    @pointerdown=${(event: Event) => event.stopPropagation()}
  >
    ${renderAdd(actions, handlers)} ${renderMove(actions, handlers)}
  </div>
`;

const swatch = (item: TreeLegendItem): TemplateResult => {
  if (item.type === 'line') {
    return html`<svg class="tree-swatch is-line" data-tone=${item.tone} viewBox="0 0 22 14" aria-hidden="true">
      <path class="tree-swatch-line is-${item.line}" d="M1,7 H21"></path>
    </svg>`;
  }
  if (item.type === 'too-deep') return html`<span class="tree-swatch is-too-deep" aria-hidden="true"></span>`;
  return html`<span
    class="tree-swatch is-kind ${item.emphasis ? 'is-emphasis' : ''}"
    data-tone=${item.tone}
    aria-hidden="true"
  ></span>`;
};

const renderLegend = (legend: TreeLegendView): TemplateResult => html`<div
  class="tree-legend"
  role="group"
  aria-label=${legend.label}
  style="left:${legend.x}px; top:${legend.y}px"
>
  <span class="tree-legend-heading">${legend.label}</span>
  ${legend.items.map(
    (item) => html`<span class="tree-legend-item" data-legend=${item.key}>${swatch(item)}${item.label}</span>`,
  )}
</div>`;
