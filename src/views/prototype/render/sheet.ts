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
 * The letters above the grid: one per column, laid where the column is drawn.
 * A sheet that has not been measured yet keeps them in a plain row, so the
 * author still sees a header before the browser has laid the table out.
 */
const renderColumns = (frame: SheetFrame): TemplateResult => {
  const { grid, geometry, selection } = frame;
  const measured = geometry.columns.length === grid.columns && grid.columns > 0;
  const letters = Array.from({ length: grid.columns }, (_, col) => {
    const column = measured ? geometry.columns[col] : undefined;
    return html`<span
      data-col=${col}
      data-active=${col === selection.col ? 'true' : nothing}
      style=${
        column === undefined
          ? nothing
          : inlineStyle({
              left: `${column.left}px`,
              width: `${column.width}px`,
            })
      }
      >${sheetColumnName(col)}</span
    >`;
  });
  return html`<div class="dpk-sheet-cols" data-measured=${measured ? 'true' : nothing}>${letters}</div>`;
};

/** The numbers down the left: one per row, laid where the row is drawn. */
const renderRows = (frame: SheetFrame): TemplateResult => {
  const { grid, geometry, selection } = frame;
  const measured = geometry.rows.length === grid.rows.length && grid.rows.length > 0;
  const numbers = Array.from({ length: grid.rows.length }, (_, row) => {
    const line = measured ? geometry.rows[row] : undefined;
    const frozen = grid.frozen && row === 0;
    return html`<span
      data-row=${row}
      data-active=${row === selection.row ? 'true' : nothing}
      data-frozen=${frozen ? 'true' : nothing}
      style=${
        line === undefined
          ? nothing
          : frozen
            ? // The frozen row holds itself under the letters (see the template's styles): a top here would win over it.
              inlineStyle({ height: `${line.height}px` })
            : inlineStyle({ top: `${line.top}px`, height: `${line.height}px` })
      }
      >${row + 1}</span
    >`;
  });
  return html`<div
    class="dpk-sheet-rows"
    data-measured=${measured ? 'true' : nothing}
    style=${
      measured ? inlineStyle({ height: `${geometry.rows.reduce((total, row) => total + row.height, 0)}px` }) : nothing
    }
  >
    ${numbers}
  </div>`;
};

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
        ${table}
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
