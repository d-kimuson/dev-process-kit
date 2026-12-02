import { html, nothing, type TemplateResult } from 'lit';

import type { PrototypeMessages } from '../messages';
import type { PrototypePreview } from '../model';

import {
  sheetColumnName,
  type SheetCell,
  type SheetGeometry,
  type SheetGrid,
  type SheetRect,
  type SheetSelection,
  type SheetTabView,
} from '../sheet';

/**
 * The spreadsheet window a `sheet` preview draws around the author's table:
 * the file's title bar, the formula bar, the column letters and row numbers
 * that stay put while the grid scrolls, and the tabs along the bottom. The
 * table itself is the author's light DOM, slotted into the grid.
 */
export type SheetFrame = {
  readonly grid: SheetGrid;
  readonly geometry: SheetGeometry;
  readonly selection: SheetSelection;
  readonly selected: SheetCell | undefined;
  readonly outline: SheetRect | undefined;
  readonly tabs: readonly SheetTabView[];
  /** The file in the title bar, e.g. `在庫棚卸_2027-01.xlsx`. */
  readonly file: string;
};

const inlineStyle = (style: Readonly<Record<string, string | undefined>>): string => {
  return Object.entries(style)
    .flatMap(([property, value]) => (value === undefined ? [] : [`${property}:${value}`]))
    .join(';');
};

/**
 * The letters above the grid: one per column, laid where the column is drawn,
 * and, past the author's data, the empty columns that keep the sheet going.
 * A sheet the browser has not measured yet draws none: a guessed width would
 * put a letter over another column's cells.
 */
const renderColumns = (frame: SheetFrame): TemplateResult => {
  const { grid, geometry, selection } = frame;
  const measured = measuredColumns(frame);
  const letter = (col: number, place: { left: number; width: number } | undefined, active: boolean): TemplateResult => {
    return html`<span
      data-col=${col}
      data-active=${active ? 'true' : nothing}
      style=${place === undefined ? nothing : inlineStyle({ left: `${place.left}px`, width: `${place.width}px` })}
      >${sheetColumnName(col)}</span
    >`;
  };
  const letters = measured
    ? [
        ...Array.from({ length: grid.columns }, (_, col) => letter(col, geometry.columns[col], col === selection.col)),
        ...geometry.blankColumns.map((place, index) => letter(grid.columns + index, place, false)),
      ]
    : [];
  const width = measured ? extentOf(geometry).width : undefined;
  return html`<div
    class="dpk-sheet-cols"
    data-measured=${measured ? 'true' : nothing}
    style=${width === undefined ? nothing : inlineStyle({ width: `${width}px` })}
  >
    ${letters}
  </div>`;
};

/** The numbers down the left: one per row, laid where the row is drawn, and the empty rows after the data. */
const renderRows = (frame: SheetFrame): TemplateResult => {
  const { grid, geometry, selection } = frame;
  const measured = measuredRows(frame);
  const number = (row: number, place: { top: number; height: number } | undefined): TemplateResult => {
    const frozen = grid.frozen && row === 0;
    return html`<span
      data-row=${row}
      data-active=${row === selection.row ? 'true' : nothing}
      data-frozen=${frozen ? 'true' : nothing}
      style=${
        place === undefined
          ? nothing
          : frozen
            ? // The frozen row holds itself under the letters (see the template's styles): a top here would win over it.
              inlineStyle({ height: `${place.height}px` })
            : inlineStyle({ top: `${place.top}px`, height: `${place.height}px` })
      }
      >${row + 1}</span
    >`;
  };
  const numbers = measured
    ? [
        ...Array.from({ length: grid.rows.length }, (_, row) => number(row, geometry.rows[row])),
        ...geometry.blankRows.map((place, index) => number(grid.rows.length + index, place)),
      ]
    : [];
  const height = measured ? extentOf(geometry).height : undefined;
  return html`<div
    class="dpk-sheet-rows"
    data-measured=${measured ? 'true' : nothing}
    style=${height === undefined ? nothing : inlineStyle({ height: `${height}px` })}
  >
    ${numbers}
  </div>`;
};

/**
 * The grid lines of the empty part of the sheet, past the last column and the
 * last row of the author's table. One path each way keeps the drawn sheet a
 * single element instead of a cell per empty position.
 */
const renderLattice = (frame: SheetFrame): TemplateResult | typeof nothing => {
  const { geometry } = frame;
  if (geometry.blankColumns.length === 0 && geometry.blankRows.length === 0) return nothing;
  const { width, height, dataWidth, dataHeight } = extentsOf(geometry);
  const vertical = [
    ...geometry.columns.map((column) => column.left),
    dataWidth,
    ...geometry.blankColumns.map((column) => column.left),
    width,
  ];
  const horizontal = [
    ...geometry.rows.map((row) => row.top),
    dataHeight,
    ...geometry.blankRows.map((row) => row.top),
    height,
  ];
  const path = [
    ...vertical.map((x) => `M${x} ${x > dataWidth ? 0 : dataHeight}V${height}`),
    ...horizontal.map((y) => `M${y > dataHeight ? 0 : dataWidth} ${y}H${width}`),
  ].join('');
  return html`<svg
    class="dpk-sheet-lattice"
    aria-hidden="true"
    width=${width}
    height=${height}
    viewBox=${`0 0 ${width} ${height}`}
  >
    <path d=${path} />
  </svg>`;
};

/** Whether the letters can be laid where the columns are drawn. */
const measuredColumns = (frame: SheetFrame): boolean =>
  frame.grid.columns > 0 && frame.geometry.columns.length === frame.grid.columns;

/** Whether the numbers can be laid where the rows are drawn. */
const measuredRows = (frame: SheetFrame): boolean =>
  frame.grid.rows.length > 0 && frame.geometry.rows.length === frame.grid.rows.length;

/** How far the sheet is drawn: the author's table and the empty part after it. */
type SheetExtents = {
  readonly width: number;
  readonly height: number;
  readonly dataWidth: number;
  readonly dataHeight: number;
};

const tenth = (value: number): number => Math.round(value * 10) / 10;

const extentsOf = (geometry: SheetGeometry): SheetExtents => {
  const dataWidth = tenth(geometry.columns.reduce((total, column) => total + column.width, 0));
  const dataHeight = tenth(geometry.rows.reduce((total, row) => total + row.height, 0));
  const width = tenth(geometry.blankColumns.reduce((total, column) => total + column.width, dataWidth));
  const height = tenth(geometry.blankRows.reduce((total, row) => total + row.height, dataHeight));
  return { width, height, dataWidth, dataHeight };
};

const extentOf = (geometry: SheetGeometry): { readonly width: number; readonly height: number } => extentsOf(geometry);

/** The selection ring, laid over the cell the reader is on. */
const renderSelection = (outline: SheetRect | undefined): TemplateResult | typeof nothing => {
  if (outline === undefined) return nothing;
  return html`<div
    class="dpk-sheet-selection"
    aria-hidden="true"
    style=${inlineStyle({
      left: `${outline.left}px`,
      top: `${outline.top}px`,
      width: `${outline.width}px`,
      height: `${outline.height}px`,
    })}
  ></div>`;
};

const renderTabs = (m: PrototypeMessages, tabs: readonly SheetTabView[]): TemplateResult | typeof nothing => {
  if (tabs.length === 0) return nothing;
  return html`<div class="dpk-sheet-tabs" role="tablist" aria-label=${m.sheetTabs}>
    ${tabs.map((tab) =>
      tab.screen === undefined
        ? html`<span
            class="dpk-sheet-tab"
            data-current=${tab.active ? 'true' : nothing}
            role="tab"
            aria-selected=${tab.active ? 'true' : 'false'}
            >${tab.label}</span
          >`
        : html`<a
            class="dpk-sheet-tab"
            data-current=${tab.active ? 'true' : nothing}
            role="tab"
            aria-selected=${tab.active ? 'true' : 'false'}
            href=${`#screen=${tab.screen}`}
            data-dpk-navigate=${`screen=${tab.screen}`}
            >${tab.label}</a
          >`,
    )}
  </div>`;
};

export type SheetRenderOptions = {
  readonly m: PrototypeMessages;
  readonly preview: PrototypePreview;
  /** `null` until the author's table has been read, e.g. while the preview has none. */
  readonly frame: SheetFrame | null;
  readonly hasContent: boolean;
};

export const renderSheet = (options: SheetRenderOptions): TemplateResult => {
  const { m, preview, frame, hasContent } = options;
  const slot = html`<slot name=${`preview:${preview.id}`}></slot>`;
  const table = frame === null ? slot : html`${slot}${renderSelection(frame.outline)}`;
  return html`<div class="dpk-sheet" data-preview=${preview.id}>
    <div class="dpk-sheet-titlebar">
      <span class="dpk-sheet-mark" aria-hidden="true"></span>
      <span class="dpk-sheet-file">${frame?.file ?? ''}</span>
    </div>
    <div class="dpk-sheet-formula" aria-label=${m.sheetFormula}>
      <span class="dpk-sheet-address">${frame?.selected?.address ?? ''}</span>
      <span class="dpk-sheet-fx" aria-hidden="true">fx</span>
      <span class="dpk-sheet-formula-text"
        >${frame?.selected === undefined ? '' : (frame.selected.formula ?? frame.selected.value)}</span
      >
    </div>
    <div class="dpk-sheet-body" tabindex="0" aria-label=${m.sheetGrid}>
      <div class="dpk-sheet-corner" aria-hidden="true"></div>
      ${frame === null ? nothing : html`${renderColumns(frame)}${renderRows(frame)}`}
      <div class="dpk-sheet-grid" data-sheet=${preview.id}>
        ${table} ${frame === null ? nothing : renderLattice(frame)}
        ${
          hasContent
            ? nothing
            : html`<div class="frame-placeholder">
                <span class="dpk-label">light dom preview</span>
                <code>&lt;div slot="preview" data-preview-id="${preview.id}"&gt;</code>
              </div>`
        }
      </div>
    </div>
    ${renderTabs(m, frame?.tabs ?? [])}
  </div>`;
};
