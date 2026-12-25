import { html, nothing, svg, type SVGTemplateResult, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { BoardChrome } from '../../base/element';
import type { DiagramMessages } from '../../base/messages';
import type { MatrixMessages } from '../messages';
import type { MarkGlyph } from '../model';
import type {
  MatrixAsideView,
  MatrixCellView,
  MatrixHeadView,
  MatrixItemView,
  MatrixLegendView,
  MatrixMarkView,
  MatrixMenuView,
  MatrixView,
} from '../present';

import { classNames } from '../../base/model';

export type MatrixHandlers = {
  readonly selectHead: (kind: 'row' | 'column', id: string) => void;
  readonly clickCell: (event: MouseEvent, key: string) => void;
  readonly gridKey: (event: KeyboardEvent, nav: string) => void;
  readonly gridFocus: (nav: string) => void;
  readonly clickItem: (event: MouseEvent, id: string) => void;
  readonly itemKey: (event: KeyboardEvent, id: string) => void;
  readonly pickMark: (cell: string, mark: string | null) => void;
  readonly menuKey: (event: KeyboardEvent, cell: string) => void;
  readonly dragStart: (event: DragEvent, id: string) => void;
  readonly dragEnd: () => void;
  readonly dragOver: (event: DragEvent, cell: string) => void;
  readonly dragLeave: (event: DragEvent) => void;
  readonly drop: (event: DragEvent, cell: string) => void;
  readonly selectItem: (id: string) => void;
  readonly closeComposer: () => void;
};

export type MatrixShellProps = {
  readonly shellClass: string;
  readonly chrome: BoardChrome | typeof nothing;
  readonly frameControls: boolean;
  readonly heading: string | typeof nothing;
  readonly toolbar: TemplateResult | typeof nothing;
  readonly dataError: string | null;
  readonly empty: string | null;
  readonly matrix: MatrixView | null;
  readonly selection: TemplateResult | typeof nothing;
  readonly m: DiagramMessages;
  readonly mm: MatrixMessages;
};

export const renderShell = (props: MatrixShellProps, handlers: MatrixHandlers): TemplateResult => html`
  <dpk-dialog-panel
    class=${props.shellClass}
    chrome=${props.chrome}
    header="none"
    ?maximizable=${props.frameControls}
    ?resizable=${props.frameControls}
    heading=${props.heading}
    @dpk-maximize-change=${() => handlers.closeComposer()}
  >
    ${props.toolbar}
    ${
      props.dataError !== null
        ? html`<p class="matrix-notice" role="alert">${props.m.dataError}<br />${props.dataError}</p>`
        : props.empty !== null
          ? html`<p class="matrix-empty">${props.empty}</p>`
          : props.matrix === null
            ? nothing
            : renderMatrix(props.matrix, props.mm, handlers)
    }
  </dpk-dialog-panel>
  ${props.selection}
`;

const GLYPHS: Readonly<Record<MarkGlyph, SVGTemplateResult>> = {
  dot: svg`<circle cx="8" cy="8" r="5" fill="currentColor" />`,
  ring: svg`<circle cx="8" cy="8" r="4.75" fill="none" stroke="currentColor" stroke-width="1.8" />`,
  'double-ring': svg`<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5" /><circle cx="8" cy="8" r="2.75" fill="none" stroke="currentColor" stroke-width="1.5" />`,
  question: svg`<path d="M5.6 5.9a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2.9-1.2 1.7v.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /><circle cx="8" cy="12.6" r="1.1" fill="currentColor" />`,
  check: svg`<path d="M3.5 8.4 6.6 11.4 12.5 4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`,
  cross: svg`<path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />`,
  dash: svg`<path d="M4 8h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />`,
};

export const renderGlyph = (mark: MatrixMarkView): TemplateResult =>
  html`<svg class="matrix-glyph" data-tone=${mark.tone} viewBox="0 0 16 16" aria-hidden="true">
    ${GLYPHS[mark.glyph]}
  </svg>`;

const renderMatrix = (view: MatrixView, m: MatrixMessages, handlers: MatrixHandlers): TemplateResult => html`
  <div class="matrix-body">
    <div class="matrix-main">
      <div class="matrix-scroll">
        <table
          role="grid"
          class=${classNames('matrix-table', view.columnHeads === 'stages' && 'has-stages')}
          aria-rowcount=${view.rowCount + 1}
          aria-colcount=${view.columnCount + 1}
        >
          <thead>
            ${
              view.columnAxis === null
                ? nothing
                : html`<tr class="matrix-axis-row">
                    <td class="matrix-corner-spacer"></td>
                    <th scope="colgroup" colspan=${view.columnCount} class="matrix-axis">
                      <span class="matrix-axis-label">${view.columnAxis.label}</span>
                      ${view.columnAxis.range === null ? nothing : html`<span class="matrix-axis-range">${view.columnAxis.range}</span>`}
                    </th>
                  </tr>`
            }
            <tr>
              <td class="matrix-corner">
                ${
                  view.rowAxis === null
                    ? nothing
                    : html`<span class="matrix-axis-label">${view.rowAxis.label}</span>
                        ${view.rowAxis.range === null ? nothing : html`<span class="matrix-axis-range">${view.rowAxis.range}</span>`}`
                }
              </td>
              ${repeat(
                view.columns,
                (column) => column.id,
                (column) => renderHead(column, 'column', handlers),
              )}
            </tr>
          </thead>
          ${view.sections.map(
            (section) => html`<tbody class=${classNames('matrix-section', section.group !== null && 'is-grouped')}>
              ${
                section.group === null
                  ? nothing
                  : html`<tr class="matrix-group">
                      <th
                        scope="rowgroup"
                        colspan=${view.columnCount + 1}
                        title=${section.group.description ?? nothing}
                      >
                        ${section.group.label}
                      </th>
                    </tr>`
              }
              ${repeat(
                section.rows,
                (row) => row.head.id,
                (row) => html`<tr class=${classNames('matrix-row', row.head.dimmed && 'is-dimmed')}>
                  ${renderHead(row.head, 'row', handlers)}
                  ${repeat(
                    row.cells,
                    (cell) => cell.key,
                    (cell) => renderCell(cell, m, handlers),
                  )}
                </tr>`,
              )}
            </tbody>`,
          )}
        </table>
      </div>
      ${view.note === null ? nothing : html`<p class="matrix-note">${view.note}</p>`}
      ${view.legend === null ? nothing : renderLegend(view.legend, m)}
    </div>
    ${view.aside === null ? nothing : renderAside(view.aside, handlers)}
  </div>
`;

const renderHead = (head: MatrixHeadView, kind: 'row' | 'column', handlers: MatrixHandlers): TemplateResult => html`<th
  scope=${kind === 'row' ? 'row' : 'col'}
  class=${classNames(`matrix-head matrix-${kind}-head`, head.selected && 'is-selected', head.dimmed && 'is-dimmed')}
  tabindex=${head.tabIndex}
  aria-selected=${head.selected ? 'true' : 'false'}
  data-nav=${head.nav}
  data-dpk-target=${head.target}
  data-grill-questions=${head.grillQuestions ?? nothing}
  title=${head.description ?? nothing}
  @click=${() => handlers.selectHead(kind, head.id)}
  @keydown=${(event: KeyboardEvent) => handlers.gridKey(event, head.nav)}
  @focus=${() => handlers.gridFocus(head.nav)}
>
  <span class="matrix-head-inner">
    ${head.value === null ? nothing : html`<span class="matrix-head-value">${head.value}</span>`}
    <span class="matrix-head-label">${head.label}</span>
  </span>
</th> `;

const renderCell = (cell: MatrixCellView, m: MatrixMessages, handlers: MatrixHandlers): TemplateResult => html`<td
  class=${classNames(
    'matrix-cell',
    cell.selected && 'is-selected',
    cell.emphasis && 'is-emphasis',
    cell.gap && 'is-gap',
    cell.changed && 'is-changed',
    cell.dimmed && 'is-dimmed',
    cell.drop && 'is-drop',
    cell.empty && 'is-empty',
  )}
  data-tone=${cell.tone ?? nothing}
  data-cell=${cell.key}
  data-nav=${cell.nav}
  data-dpk-target=${cell.target}
  data-grill-questions=${cell.grillQuestions ?? nothing}
  tabindex=${cell.tabIndex}
  aria-label=${cell.accessibleName}
  aria-selected=${cell.selected ? 'true' : 'false'}
  aria-haspopup=${cell.unmarked || cell.mark !== null ? 'listbox' : nothing}
  aria-expanded=${cell.menu === null ? nothing : 'true'}
  @click=${(event: MouseEvent) => handlers.clickCell(event, cell.key)}
  @keydown=${(event: KeyboardEvent) => handlers.gridKey(event, cell.nav)}
  @focus=${(event: FocusEvent) => {
    if (event.target === event.currentTarget) handlers.gridFocus(cell.nav);
  }}
  @dragover=${(event: DragEvent) => handlers.dragOver(event, cell.key)}
  @dragleave=${(event: DragEvent) => handlers.dragLeave(event)}
  @drop=${(event: DragEvent) => handlers.drop(event, cell.key)}
>
  ${
    cell.score !== null && cell.value === null
      ? html`<span class="matrix-cell-score" aria-hidden="true">${cell.score}</span>`
      : nothing
  }
  <div class="matrix-cell-inner">
    ${cell.title === null ? nothing : html`<span class="matrix-cell-title">${cell.title}</span>`}
    ${cell.value === null ? nothing : html`<span class="matrix-cell-value">${cell.value}</span>`}
    ${cell.mark === null ? nothing : html`<span class="matrix-mark">${renderGlyph(cell.mark)}</span>`}
    ${cell.text === null ? nothing : html`<span class="matrix-cell-text">${cell.text}</span>`}
    ${cell.empty ? html`<span class="matrix-cell-dash" aria-hidden="true">—</span>` : nothing}
    ${
      cell.itemMode === 'placed'
        ? html`<div class="matrix-plane">
            ${repeat(
              cell.items,
              (item) => item.id,
              (item) => renderItem(item, handlers),
            )}
          </div>`
        : cell.items.length === 0
          ? nothing
          : html`<div class="matrix-chips">
              ${repeat(
                cell.items,
                (item) => item.id,
                (item) => renderItem(item, handlers),
              )}
            </div>`
    }
  </div>
  ${cell.menu === null ? nothing : renderMenu(cell.key, cell.menu, m, handlers)}
</td> `;

const renderItem = (item: MatrixItemView, handlers: MatrixHandlers): TemplateResult => html`
  <span
    role="button"
    tabindex="-1"
    draggable="true"
    class=${classNames(
      'matrix-item',
      item.selected && 'is-selected',
      item.emphasis && 'is-emphasis',
      item.change !== null && 'is-moved',
      item.dimmed && 'is-dimmed',
      item.dragging && 'is-dragging',
      item.at !== null && 'is-placed',
    )}
    style=${item.at === null ? nothing : `--x: ${item.at.x}; --y: ${item.at.y}`}
    data-tone=${item.tone ?? nothing}
    data-item=${item.id}
    data-dpk-target=${item.target}
    data-grill-questions=${item.grillQuestions ?? nothing}
    aria-label=${item.accessibleName}
    aria-pressed=${item.selected ? 'true' : 'false'}
    title=${item.accessibleName}
    @click=${(event: MouseEvent) => handlers.clickItem(event, item.id)}
    @keydown=${(event: KeyboardEvent) => handlers.itemKey(event, item.id)}
    @dragstart=${(event: DragEvent) => handlers.dragStart(event, item.id)}
    @dragend=${() => handlers.dragEnd()}
  >
    ${item.code === null ? nothing : html`<span class="matrix-item-code">${item.code}</span>`}
    <span class="matrix-item-label">${item.label}</span>
  </span>
`;

const renderMenu = (
  cell: string,
  menu: MatrixMenuView,
  _m: MatrixMessages,
  handlers: MatrixHandlers,
): TemplateResult => html`
  <div
    class="matrix-menu"
    role="listbox"
    tabindex="-1"
    aria-label=${menu.label}
    aria-activedescendant=${`matrix-menu-${menu.active}`}
    @keydown=${(event: KeyboardEvent) => handlers.menuKey(event, cell)}
    @click=${(event: MouseEvent) => event.stopPropagation()}
  >
    ${menu.options.map(
      (option, index) => html`<div
        id=${`matrix-menu-${index}`}
        role="option"
        class=${classNames('matrix-menu-option', index === menu.active && 'is-active')}
        aria-selected=${option.current ? 'true' : 'false'}
        @click=${() => handlers.pickMark(cell, option.id)}
      >
        <span class="matrix-mark">${option.mark === null ? nothing : renderGlyph(option.mark)}</span>
        <span>${option.label}</span>
      </div>`,
    )}
  </div>
`;

const renderLegend = (legend: MatrixLegendView, m: MatrixMessages): TemplateResult => html`
  <section class="matrix-legend" aria-label=${m.legend}>
    <ul>
      ${legend.marks.map(
        (mark) => html`<li><span class="matrix-mark">${renderGlyph(mark)}</span><span>${mark.label}</span></li>`,
      )}
      ${
        legend.unmarked === null
          ? nothing
          : html`<li>
              <span class="matrix-mark matrix-mark-blank" aria-hidden="true"></span><span>${legend.unmarked}</span>
            </li>`
      }
      ${legend.bands.map(
        (band) => html`<li>
          <span class="matrix-swatch" data-tone=${band.tone} aria-hidden="true"></span>
          <span
            >${band.label === band.range ? band.range : html`${band.label} <span class="matrix-legend-range">${band.range}</span>`}</span
          >
        </li>`,
      )}
      ${
        legend.emphasis
          ? html`<li><span class="matrix-swatch is-emphasis" aria-hidden="true"></span><span>${m.emphasis}</span></li>`
          : nothing
      }
      ${legend.gap ? html`<li><span class="matrix-swatch is-gap" aria-hidden="true"></span><span>${m.gap}</span></li>` : nothing}
    </ul>
  </section>
`;

const renderAside = (aside: MatrixAsideView, handlers: MatrixHandlers): TemplateResult => html`
  <aside class="matrix-aside">
    <h3 class="matrix-aside-heading">${aside.heading}</h3>
    <ol class="matrix-aside-list">
      ${aside.entries.map((entry) => {
        const body = html`
          ${entry.value === null ? nothing : html`<span class="matrix-aside-value" data-tone=${entry.tone ?? nothing}>${entry.value}</span>`}
          <span class="matrix-aside-text">
            <span class="matrix-aside-label"
              >${entry.code === null ? nothing : html`<span class="matrix-item-code">${entry.code}</span>`}${entry.label}</span
            >
            ${entry.detail === null ? nothing : html`<span class="matrix-aside-detail">${entry.detail}</span>`}
          </span>
        `;
        const item = entry.item;
        return html`<li>
          ${
            item === null
              ? html`<div class="matrix-aside-entry">${body}</div>`
              : html`<button
                  type="button"
                  class=${classNames('matrix-aside-entry', entry.selected && 'is-selected')}
                  aria-pressed=${entry.selected ? 'true' : 'false'}
                  @click=${() => handlers.selectItem(item)}
                >
                  ${body}
                </button>`
          }
        </li>`;
      })}
    </ol>
  </aside>
`;
