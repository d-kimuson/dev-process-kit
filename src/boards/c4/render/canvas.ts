import { html, nothing, svg, type TemplateResult } from 'lit';
import { AppWindow, Boxes, Database, ListEnd, Puzzle, User } from 'lucide';

import type {
  C4BoundaryView,
  C4CanvasView,
  C4ChipView,
  C4ElementView,
  C4Glyph,
  C4LegendView,
  C4LinkView,
  C4ToolbarView,
} from '../present';

import { edgeBody } from '../../../components/diagram/edge';
import { lucide } from '../../../core/render/icons';

export type C4Handlers = {
  readonly edges: (content: unknown) => TemplateResult;
  readonly toggleBoundaries: () => void;
  readonly openNode: (id: string) => void;
  readonly openEdge: (id: string) => void;
  readonly nodeDragStart: (event: PointerEvent, id: string) => void;
  readonly consumeDragClick: () => boolean;
};

const GLYPHS: Readonly<Record<C4Glyph, () => TemplateResult>> = {
  person: lucide(User),
  system: lucide(Boxes),
  container: lucide(AppWindow),
  database: lucide(Database),
  queue: lucide(ListEnd),
  component: lucide(Puzzle),
};

export const renderToolbar = (view: C4ToolbarView, handlers: C4Handlers): TemplateResult | typeof nothing =>
  view === null
    ? nothing
    : html`
        <button
          type="button"
          class="dpk-btn dpk-btn--ghost c4-toggle"
          data-toggle="boundaries"
          aria-pressed=${view.pressed ? 'true' : 'false'}
          @click=${() => handlers.toggleBoundaries()}
        >
          ${view.label}
        </button>
      `;

export const renderCanvas = (view: C4CanvasView, handlers: C4Handlers): TemplateResult => html`
  ${view.boundaries.map(renderBoundary)} ${handlers.edges(view.links.map((link) => renderLink(link, handlers)))}
  ${view.chips.map((chip) => renderChip(chip, handlers))}
  ${view.elements.map((element) => renderElement(element, handlers))}
  ${view.legend === null ? nothing : renderLegend(view.legend)}
`;

const renderBoundary = (boundary: C4BoundaryView): TemplateResult => html`<div
  class=${boundary.className}
  data-boundary=${boundary.id}
  style="left:${boundary.x}px; top:${boundary.y}px; width:${boundary.width}px; height:${boundary.height}px"
>
  <span class="c4-boundary-title"
    ><span class="c4-boundary-name">${boundary.name}</span> <span class="c4-boundary-type">${boundary.type}</span></span
  >
</div>`;

const renderLink = (link: C4LinkView, handlers: C4Handlers): TemplateResult => svg`
  <g class=${link.className} data-link=${link.id} data-dpk-target=${link.target} data-dpk-check="off">
    <title>${link.title}</title>
    ${edgeBody({
      d: link.d,
      ends: link.end === null ? [] : [link.end],
      flow: true,
      hit: {
        label: link.ariaLabel,
        onSelect: () => handlers.openEdge(link.id),
        ...(link.grillQuestions === null ? {} : { questions: link.grillQuestions }),
      },
    })}
  </g>
`;

const renderChip = (chip: C4ChipView, handlers: C4Handlers): TemplateResult => html`<button
  type="button"
  class=${chip.className}
  ?data-shortened=${chip.shortened}
  data-dpk-full-text=${chip.shortened ? chip.title : nothing}
  title=${chip.title}
  data-link-label=${chip.id}
  tabindex="-1"
  aria-hidden="true"
  style="left:${chip.x}px; top:${chip.y}px; width:${chip.width}px; height:${chip.height}px"
  @click=${() => handlers.openEdge(chip.id)}
>
  <span class="c4-link-purpose">${chip.label}</span>
  ${chip.detail === null ? nothing : html`<span class="c4-link-technology">${chip.detail}</span>`}
</button>`;

/** A database stands as a cylinder and a queue lies as a pipe, drawn to the card's own size. */
const shapeOutline = (element: C4ElementView): TemplateResult | typeof nothing => {
  const { width: w, height: h } = element;
  const inset = 0.75;
  if (element.shape === 'database') {
    const ry = 11;
    const rx = w / 2 - inset;
    return svg`<svg class="c4-shape" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <path class="c4-shape-body" d="M${inset},${ry + inset} A${rx},${ry} 0 0 1 ${w - inset},${ry + inset} V${h - ry - inset} A${rx},${ry} 0 0 1 ${inset},${h - ry - inset} Z"></path>
      <path class="c4-shape-rim" d="M${inset},${ry + inset} A${rx},${ry} 0 0 0 ${w - inset},${ry + inset}"></path>
    </svg>`;
  }
  if (element.shape === 'queue') {
    const rx = 13;
    const ry = h / 2 - inset;
    return svg`<svg class="c4-shape" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <path class="c4-shape-body" d="M${rx + inset},${inset} H${w - rx - inset} A${rx},${ry} 0 0 1 ${w - rx - inset},${h - inset} H${rx + inset} A${rx},${ry} 0 0 1 ${rx + inset},${inset} Z"></path>
      <path class="c4-shape-rim" d="M${w - rx - inset},${inset} A${rx},${ry} 0 0 0 ${w - rx - inset},${h - inset}"></path>
    </svg>`;
  }
  return nothing;
};

const renderElement = (element: C4ElementView, handlers: C4Handlers): TemplateResult => html`
  <button
    type="button"
    class=${element.className}
    data-element=${element.id}
    data-grill-questions=${element.grillQuestions ?? nothing}
    data-dpk-target=${element.target}
    style="left:${element.x}px; top:${element.y}px; width:${element.width}px; height:${element.height}px"
    aria-pressed=${element.selected ? 'true' : 'false'}
    title=${element.titleText}
    @pointerdown=${(event: PointerEvent) => handlers.nodeDragStart(event, element.id)}
    @click=${() => {
      if (!handlers.consumeDragClick()) handlers.openNode(element.id);
    }}
  >
    ${shapeOutline(element)}
    <span class="c4-type"
      ><span class="c4-glyph" aria-hidden="true">${GLYPHS[element.glyph]()}</span
      ><span class="c4-type-text">${element.type}</span></span
    >
    <span class="c4-name">${element.name}</span>
    ${element.description === null ? nothing : html`<span class="c4-description">${element.description}</span>`}
  </button>
`;

/** A relationship's key is a short stretch of line; an element's is a small card in its own colours. */
const swatch = (key: C4LegendView['items'][number]['key']): TemplateResult => {
  if (key === 'async') {
    return html`<svg class="c4-swatch is-line" viewBox="0 0 22 14" aria-hidden="true">
      <path class="c4-swatch-line is-dashed" d="M1,7 H21"></path>
    </svg>`;
  }
  if (key === 'interface') {
    return html`<svg class="c4-swatch is-line" viewBox="0 0 22 14" aria-hidden="true">
      <path class="c4-swatch-line" d="M1,7 H13"></path>
      <circle class="c4-swatch-ball" cx="17" cy="7" r="4"></circle>
    </svg>`;
  }
  return html`<span class="c4-swatch is-${key}" aria-hidden="true"></span>`;
};

const renderLegend = (legend: C4LegendView): TemplateResult => html`<div
  class="c4-legend"
  role="group"
  aria-label=${legend.label}
  style="left:${legend.x}px; top:${legend.y}px"
>
  <span class="c4-legend-heading">${legend.label}</span>
  ${legend.items.map(
    (item) => html`<span class="c4-legend-item" data-legend=${item.key}>${swatch(item.key)}${item.label}</span>`,
  )}
</div>`;
