import { html, nothing, svg, type TemplateResult } from 'lit';

import type { ArchChipView, ArchLinkView, ArchServiceView, ArchToolbarView } from '../present';

import { edgeBody } from '../../../components/diagram/edge';

export type ArchHandlers = {
  readonly edges: (content: unknown) => TemplateResult;
  readonly toggleBoundaries: () => void;
  readonly openNode: (id: string) => void;
  readonly openEdge: (id: string) => void;
  readonly nodeDragStart: (event: PointerEvent, id: string) => void;
  readonly consumeDragClick: () => boolean;
};

export const renderToolbar = (view: ArchToolbarView, handlers: ArchHandlers): TemplateResult => html`
  <button
    type="button"
    class="dpk-btn dpk-btn--ghost arch-toggle"
    data-toggle="boundaries"
    aria-pressed=${view.pressed ? 'true' : 'false'}
    @click=${() => handlers.toggleBoundaries()}
  >
    ${view.label}
  </button>
`;

export const renderCanvas = (
  view: {
    readonly boundaries: readonly {
      readonly id: string;
      readonly className: string;
      readonly label: string;
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    }[];
    readonly links: readonly ArchLinkView[];
    readonly chips: readonly ArchChipView[];
    readonly services: readonly ArchServiceView[];
  },
  handlers: ArchHandlers,
): TemplateResult => html`
  ${view.boundaries.map(
    (boundary) => html`<div
      class=${boundary.className}
      data-boundary=${boundary.id}
      style="left:${boundary.x}px; top:${boundary.y}px; width:${boundary.width}px; height:${boundary.height}px"
    >
      <span class="arch-boundary-title">${boundary.label}</span>
    </div>`,
  )}
  ${handlers.edges(view.links.map((link) => renderLink(link, handlers)))}
  ${view.chips.map((chip) => renderChip(chip, handlers))}
  ${view.services.map((service) => renderService(service, handlers))}
`;

const renderLink = (link: ArchLinkView, handlers: ArchHandlers): TemplateResult => {
  const select = () => handlers.openEdge(link.id);
  return svg`
    <g class=${link.className} data-link=${link.id} data-dpk-target=${link.target} data-dpk-check="off">
      <title>${link.title}</title>
      ${edgeBody({
        d: link.d,
        ends: link.end === null ? [] : [link.end],
        flow: true,
        hit: { label: link.ariaLabel, onSelect: select },
      })}
    </g>
  `;
};

const renderChip = (chip: ArchChipView, handlers: ArchHandlers): TemplateResult => html`<button
  type="button"
  class=${chip.className}
  ?data-wrapped=${chip.wrapped}
  ?data-shortened=${chip.shortened}
  data-dpk-full-text=${chip.shortened ? chip.label : nothing}
  title=${chip.label}
  data-link-label=${chip.id}
  tabindex="-1"
  aria-hidden="true"
  style="left:${chip.x}px; top:${chip.y}px; width:${chip.width}px; height:${chip.height}px"
  @click=${() => handlers.openEdge(chip.id)}
>
  <span>${chip.label}</span>
</button>`;

const renderService = (service: ArchServiceView, handlers: ArchHandlers): TemplateResult => html`
  <button
    type="button"
    class=${service.className}
    data-service=${service.id}
    data-grill-questions=${service.grillQuestions ?? nothing}
    data-dpk-target=${service.target}
    style="left:${service.x}px; top:${service.y}px; width:${service.width}px; height:${service.height}px"
    aria-pressed=${service.selected ? 'true' : 'false'}
    title=${service.titleText}
    @pointerdown=${(event: PointerEvent) => handlers.nodeDragStart(event, service.id)}
    @click=${() => {
      if (!handlers.consumeDragClick()) handlers.openNode(service.id);
    }}
  >
    ${
      service.artwork === null
        ? html`<span class="arch-symbol" aria-hidden="true">${service.symbol ?? service.monogram}</span>`
        : html`<img
            class="arch-artwork"
            src=${service.artwork.src}
            alt=${service.artwork.alt}
            title=${service.artwork.credit ?? nothing}
          />`
    }
    <span class="arch-body">
      <span class="arch-name">${service.name}</span>
      ${service.description === null ? nothing : html`<span class="arch-description">${service.description}</span>`}
    </span>
  </button>
`;
