import { html, nothing, svg, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type {
  ErCanvasView,
  ErEndView,
  ErFieldView,
  ErFocus,
  ErFrameView,
  ErRelationView,
  ErTableView,
} from '../present';

import { iconPencil, iconPlus } from '../../../core/render/icons';
import { columnIconGlyph } from './icons';

export type ErCanvasHandlers = {
  readonly edges: (content: unknown) => TemplateResult;
  readonly hover: (focus: ErFocus | null) => void;
  readonly openTable: (id: string) => void;
  readonly openRelation: (id: string) => void;
  readonly openField: (table: string, field: string) => void;
  readonly addField: (table: string) => void;
  readonly consumeDragClick: () => boolean;
  readonly nodeDragStart: (event: PointerEvent, id: string) => void;
  readonly groupDragStart: (event: PointerEvent, aggregate: string, tables: readonly string[]) => void;
};

const PENCIL = iconPencil;
const PLUS = iconPlus;

export const renderCanvas = (view: ErCanvasView, handlers: ErCanvasHandlers): TemplateResult => {
  const relations = view.relations.map((relation) => renderRelation(relation, handlers));
  return html`${view.frames.map((frame) => renderFrame(frame, handlers))}${handlers.edges(
    repeat(
      relations,
      (_, index) => view.relations[index]?.id,
      (relation) => relation,
    ),
  )}${view.tables.map((table) => renderTable(table, handlers))}`;
};

const renderFrame = (frame: ErFrameView, handlers: ErCanvasHandlers): TemplateResult => {
  const style = `left:${frame.left}px; top:${frame.top}px; width:${frame.width}px; height:${frame.height}px`;
  if (frame.kind === 'bounded-context')
    return html`<div class=${frame.className} style=${style}>
      <span class="er-bc-label">${frame.label}</span>
    </div>`;
  return html`<div
    class=${frame.className}
    style=${style}
    @pointerdown=${(event: PointerEvent) => {
      // A table paints over its own frame, so a press on it never reaches this handler; guard anyway, whatever paints where.
      if (event.composedPath().some((node) => node instanceof Element && node.matches('.d-node'))) return;
      handlers.groupDragStart(event, frame.label, frame.tables);
    }}
  >
    <span class="er-aggregate-label">${frame.label}</span>
  </div>`;
};

const renderRelation = (relation: ErRelationView, handlers: ErCanvasHandlers): TemplateResult => {
  const select = () => handlers.openRelation(relation.id);
  return svg`
    <g
      class=${relation.className}
      data-relation=${relation.id}
      data-dpk-target=${relation.target}
      data-dpk-check="off"
      @pointerenter=${() => handlers.hover({ kind: 'relation', id: relation.id })}
      @pointerleave=${() => handlers.hover(null)}
    >
      <title>${relation.title}</title>
      <path class="d-edge-path" d=${relation.d}></path>
      <path class="d-edge-flow" d=${relation.d}></path>
      <path
        class="d-edge-hit"
        d=${relation.d}
        role="button"
        tabindex="0"
        aria-label=${relation.ariaLabel}
        @click=${select}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          select();
        }}
      ></path>
      ${
        relation.ends.length > 0
          ? svg`
      ${relation.ends[0] === undefined ? nothing : renderEnd(relation.ends[0])}
      ${relation.ends[1] === undefined ? nothing : renderEnd(relation.ends[1])}
      ${relation.label === null ? nothing : renderLabel(relation.label)}
    `
          : nothing
      }
    </g>
  `;
};

const value = (now: string | null, was: string | null): TemplateResult =>
  svg`${was !== null && was !== now ? svg`<tspan class="er-was">${was}</tspan> ` : nothing}${now ?? nothing}`;

const renderEnd = (end: ErEndView): TemplateResult => svg`
  <g class="er-end" data-end=${end.side} data-multiplicity=${end.multiplicity}>
    ${end.segments.map(([a, b]) => svg`<line x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y}></line>`)}
    ${end.circle === null ? nothing : svg`<circle cx=${end.circle.x} cy=${end.circle.y} r=${end.radius}></circle>`}
  </g>
  <text
    class="er-cardinality is-${end.status}"
    data-end=${end.side}
    text-anchor=${end.anchor}
    dominant-baseline="central"
    x=${end.labelX}
    y=${end.labelY}
  >${value(end.multiplicity, end.previous)}</text>
`;

const renderLabel = (label: {
  readonly status: string;
  readonly current: string | null;
  readonly previous: string | null;
  readonly anchor: string;
  readonly x: number;
  readonly y: number;
}): TemplateResult => svg`<text
  class="er-relation-label is-${label.status}"
  text-anchor=${label.anchor}
  x=${label.x}
  y=${label.y}
  dominant-baseline="central"
>${value(label.current, label.previous)}</text>`;

const renderTable = (table: ErTableView, handlers: ErCanvasHandlers): TemplateResult => html`
  <div
    class=${table.className}
    data-er-table=${table.id}
    data-grill-questions=${table.grillQuestions ?? nothing}
    data-dpk-target=${table.target}
    style="left:${table.left}px; top:${table.top}px; width:${table.width}px"
    @pointerdown=${(event: PointerEvent) => handlers.nodeDragStart(event, table.id)}
    @pointerenter=${() => handlers.hover({ kind: 'table', id: table.id })}
    @pointerleave=${() => handlers.hover(null)}
  >
    <div class="er-head">
      <button
        type="button"
        class="er-head-select"
        data-table=${table.id}
        aria-pressed=${table.selected ? 'true' : 'false'}
        title=${`${table.id} / ${table.name}`}
        @pointerdown=${(event: PointerEvent) => handlers.nodeDragStart(event, table.id)}
        @click=${() => {
          if (!handlers.consumeDragClick()) handlers.openTable(table.id);
        }}
      >
        <span class="er-title">
          <span class="er-title-top">
            <span class="er-name">${table.id}</span>
            ${
              table.pattern === null
                ? nothing
                : html`<span class="er-pattern-badge" data-pattern=${table.pattern} title=${table.patternLabel ?? ''}
                    >${table.patternLabel}</span
                  >`
            }
          </span>
          <span class="er-label">${table.name}</span>
        </span>
        ${
          table.status === 'same'
            ? nothing
            : html`<span class="er-status"
                ><span aria-hidden="true">${table.statusSymbol}</span>${table.statusLabel}</span
              >`
        }
      </button>
    </div>
    ${
      table.fields.length === 0
        ? nothing
        : html`<div class="er-fields">${table.fields.map((field) => renderField(table, field, handlers))}</div>`
    }
    ${renderConstraints(table)} ${renderAdd(table, handlers)}
  </div>
`;

/** Reviewed through the table's own comment target. */
const renderConstraints = (table: ErTableView): TemplateResult | typeof nothing => {
  if (table.constraints.length === 0) return nothing;
  return html`<ul class="er-constraints" aria-label=${table.constraintsLabel}>
    ${table.constraints.map((constraint) => html`<li class="er-constraint">${constraint}</li>`)}
  </ul>`;
};

const renderField = (table: ErTableView, field: ErFieldView, handlers: ErCanvasHandlers): TemplateResult => html`
  <div
    class=${field.className}
    data-field=${field.id}
    data-grill-questions=${field.grillQuestions ?? nothing}
    title=${field.title}
    @pointerenter=${() => handlers.hover({ kind: 'column', table: table.id, field: field.id })}
    @pointerleave=${() => handlers.hover({ kind: 'table', id: table.id })}
  >
    <div class="er-field-line">
      <span class="er-field-mark" aria-hidden="true">${field.symbol}</span>
      <span class="er-icon" data-icon=${field.icon} role="img" aria-label=${field.iconLabel}>
        ${columnIconGlyph(field.icon)}
      </span>
      <span class="er-field-name">${field.id}${field.keys.map((key) => html`<span class="er-key">${key}</span>`)}</span>
      <span class="er-field-type">
        ${field.typeBefore === null ? field.type : html`<del>${field.typeBefore}</del><ins>${field.type}</ins>`}
      </span>
      <span class="er-field-action">
        ${
          field.editable
            ? html`<button
                type="button"
                class="dpk-icon-btn er-field-edit"
                data-action="edit-field"
                data-field=${field.id}
                aria-label=${field.editLabel}
                title=${field.editLabel}
                @click=${() => handlers.openField(table.id, field.id)}
              >
                ${PENCIL()}
              </button>`
            : nothing
        }
      </span>
    </div>
    ${field.description === null ? nothing : html`<p class="er-field-description">${field.description}</p>`}
    ${
      field.deltas.length === 0
        ? nothing
        : html`<ul class="er-deltas" aria-label=${table.changesLabel}>
            ${field.deltas.map(
              (delta) =>
                html`<li class="er-delta" data-attribute=${delta.attribute}>
                  <span class="er-delta-name">${delta.label}</span>
                  <del>${delta.before}</del><span aria-hidden="true">→</span><ins>${delta.after}</ins>
                </li>`,
            )}
          </ul>`
    }
  </div>
`;

const renderAdd = (table: ErTableView, handlers: ErCanvasHandlers): TemplateResult | typeof nothing => {
  if (!table.addable) return nothing;
  return html`<div class="er-add">
    <button
      type="button"
      class=${table.adding ? 'er-add-button is-open' : 'er-add-button'}
      data-action="add-field"
      @click=${() => handlers.addField(table.id)}
    >
      <span class="er-icon" aria-hidden="true">${PLUS()}</span><span>${table.addLabel}</span>
    </button>
  </div>`;
};
