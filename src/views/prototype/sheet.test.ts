// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import {
  clampSheetSelection,
  firstSheetSelection,
  moveSheetSelection,
  sheetCellAt,
  sheetColumnName,
  sheetGeometryOf,
  sheetGridOf,
  sheetSelectionView,
  sheetSignature,
  sheetTabsOf,
} from './sheet';

const tableOf = (markup: string): HTMLTableElement => {
  const parsed = new DOMParser().parseFromString(`<table>${markup}</table>`, 'text/html');
  const table = parsed.querySelector('table');
  if (table === null) throw new Error('a table is expected');
  return document.adoptNode(table) as HTMLTableElement;
};

/** A table with a header row of five columns and three rows of stock counts. */
const stockTable = (): HTMLTableElement =>
  tableOf(`
    <thead>
      <tr><th>コード</th><th>商品</th><th>理論</th><th>実在</th><th>差異</th></tr>
    </thead>
    <tbody>
      <tr><td>SM-01</td><td>クロス</td><td>120</td><td>118</td><td data-formula="=D2-C2">-2</td></tr>
      <tr><td>SM-02</td><td>マグ</td><td>64</td><td>66</td><td data-formula="=D3-C3">2</td></tr>
    </tbody>`);

describe('sheet column names', () => {
  it('names columns the way a spreadsheet does, past Z', () => {
    expect(sheetColumnName(0)).toBe('A');
    expect(sheetColumnName(25)).toBe('Z');
    expect(sheetColumnName(26)).toBe('AA');
    expect(sheetColumnName(27)).toBe('AB');
  });
});

describe('the grid of a sheet', () => {
  it('places each cell at its address, reading its value and the formula behind it', () => {
    const grid = sheetGridOf(stockTable());
    expect(grid.columns).toBe(5);
    expect(grid.rows).toHaveLength(3);
    const formulaCell = grid.coverage.get('1:4');
    expect(formulaCell?.address).toBe('E2');
    expect(formulaCell?.value).toBe('-2');
    expect(formulaCell?.formula).toBe('=D2-C2');
    expect(grid.coverage.get('0:0')?.address).toBe('A1');
    expect(grid.coverage.get('2:1')?.value).toBe('マグ');
  });

  it('keeps a merged cell where it starts and lets it cover the span', () => {
    const grid = sheetGridOf(
      tableOf(`
        <tbody>
          <tr><td rowspan="2">まとめ</td><td>1</td><td>2</td></tr>
          <tr><td>3</td><td>4</td></tr>
          <tr><td>5</td><td colspan="2">6</td></tr>
        </tbody>`),
    );
    expect(grid.columns).toBe(3);
    expect(grid.coverage.get('0:0')?.address).toBe('A1');
    expect(grid.coverage.get('1:0')?.address).toBe('A1');
    expect(grid.coverage.get('1:1')?.address).toBe('B2');
    expect(grid.coverage.get('2:1')?.address).toBe('B3');
    expect(grid.coverage.get('2:2')?.address).toBe('B3');
  });

  it('freezes its first row only when the table asks for it', () => {
    expect(sheetGridOf(stockTable()).frozen).toBe(false);
    const frozen = stockTable();
    frozen.setAttribute('data-freeze', '');
    expect(sheetGridOf(frozen).frozen).toBe(true);
  });
});

describe('the selection of a sheet', () => {
  const grid = sheetGridOf(stockTable());

  it('starts on the first cell', () => {
    expect(firstSheetSelection(grid)).toEqual({ row: 0, col: 0 });
    expect(sheetSelectionView(grid, firstSheetSelection(grid))).toEqual({
      address: 'A1',
      formula: undefined,
      value: 'コード',
    });
  });

  it('moves one cell at a time and stops at the edge of the table', () => {
    expect(moveSheetSelection(grid, { row: 0, col: 0 }, 0, 1)).toEqual({ row: 1, col: 0 });
    expect(moveSheetSelection(grid, { row: 1, col: 0 }, 1, 0)).toEqual({ row: 1, col: 1 });
    expect(moveSheetSelection(grid, { row: 0, col: 0 }, 0, -1)).toEqual({ row: 0, col: 0 });
    expect(moveSheetSelection(grid, { row: 2, col: 4 }, 1, 0)).toEqual({ row: 2, col: 4 });
  });

  it('moves a merged cell as one, and lands on the anchor of the cell it reaches', () => {
    const merged = sheetGridOf(
      tableOf(`
        <tbody>
          <tr><td>A</td><td>B</td><td>C</td><td>I</td></tr>
          <tr><td>D</td><td rowspan="2" colspan="2">M</td><td>J</td></tr>
          <tr><td>E</td><td>K</td></tr>
        </tbody>`),
    );
    // The merge covers B2:C3; a step into it selects the whole cell, at its anchor.
    expect(merged.coverage.get('2:2')?.address).toBe('B2');
    expect(moveSheetSelection(merged, { row: 0, col: 1 }, 0, 1)).toEqual({ row: 1, col: 1 });
    // From the merge's anchor, one step right leaves it rather than entering its own span.
    expect(moveSheetSelection(merged, { row: 1, col: 1 }, 1, 0)).toEqual({ row: 1, col: 3 });
    expect(moveSheetSelection(merged, { row: 1, col: 1 }, -1, 0)).toEqual({ row: 1, col: 0 });
  });

  it('clamps a selection the author table no longer has', () => {
    expect(clampSheetSelection(grid, { row: 9, col: 9 })).toEqual({ row: 2, col: 4 });
    expect(clampSheetSelection(grid, { row: -1, col: -1 })).toEqual({ row: 0, col: 0 });
  });

  it('reports a missing position as no cell', () => {
    expect(sheetCellAt(grid, { row: 3, col: 0 })).toBeUndefined();
  });
});

describe('the drawn geometry of a sheet', () => {
  const rect = (left: number, top: number, width: number, height: number) => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  });

  const place = (element: Element, box: ReturnType<typeof rect>): void => {
    element.getBoundingClientRect = () => box as DOMRect;
  };

  it('takes each cell edge as a column boundary, so merged cells span them', () => {
    const table = tableOf(`
      <tbody>
        <tr><td>A</td><td>B</td><td colspan="2">C</td></tr>
        <tr><td>D</td><td>E</td><td>F</td><td>G</td></tr>
      </tbody>`);
    const origin = document.createElement('div');
    place(origin, rect(0, 0, 400, 100));
    const rows = Array.from(table.rows);
    place(rows[0]!, rect(0, 0, 400, 20));
    place(rows[1]!, rect(0, 20, 400, 20));
    const [first, second, third] = Array.from(rows[0]!.cells);
    const secondRow = Array.from(rows[1]!.cells);
    place(first!, rect(0, 0, 100, 20));
    place(second!, rect(100, 0, 100, 20));
    place(third!, rect(200, 0, 200, 20));
    place(secondRow[0]!, rect(0, 20, 100, 20));
    place(secondRow[1]!, rect(100, 20, 100, 20));
    place(secondRow[2]!, rect(200, 20, 100, 20));
    place(secondRow[3]!, rect(300, 20, 100, 20));

    const geometry = sheetGeometryOf(origin, table, sheetGridOf(table));
    expect(geometry.columns.map((column) => [column.left, column.width])).toEqual([
      [0, 100],
      [100, 100],
      [200, 100],
      [300, 100],
    ]);
    expect(geometry.rows.map((row) => [row.top, row.height])).toEqual([
      [0, 20],
      [20, 20],
    ]);
    const merged = geometry.cells.get(third as HTMLTableCellElement);
    expect(merged).toEqual({ left: 200, top: 0, width: 200, height: 20 });
  });

  it('reads the edges two cells share as one column, however the pixels round', () => {
    const table = tableOf(
      `<tbody><tr><td>A</td><td>B</td><td>C</td></tr><tr><td>D</td><td>E</td><td>F</td></tr></tbody>`,
    );
    const origin = document.createElement('div');
    place(origin, rect(0, 0, 300, 40));
    const rows = Array.from(table.rows);
    place(rows[0]!, rect(0, 0, 300, 20));
    place(rows[1]!, rect(0, 20, 300, 20));
    // The same edge reported a hair apart by the two cells that meet there.
    const [a, b, c] = Array.from(rows[0]!.cells);
    place(a!, rect(0, 0, 84.54, 20));
    place(b!, rect(84.56, 0, 130.02, 20));
    place(c!, rect(214.58, 0, 85.42, 20));
    const [d, e, f] = Array.from(rows[1]!.cells);
    place(d!, rect(0, 20, 84.51, 20));
    place(e!, rect(84.5, 20, 130.1, 20));
    place(f!, rect(214.6, 20, 85.4, 20));

    const grid = sheetGridOf(table);
    const geometry = sheetGeometryOf(origin, table, grid);
    expect(grid.columns).toBe(3);
    expect(geometry.columns).toHaveLength(3);
    expect(geometry.columns.map((column) => column.width)).toEqual([84.5, 130.1, 85.4]);
  });

  it('fills the room left on screen with empty columns and rows past the data', () => {
    const table = stockTable();
    const origin = document.createElement('div');
    Object.defineProperty(origin, 'offsetWidth', { value: 400 });
    place(origin, rect(0, 0, 400, 200));
    for (const [index, row] of Array.from(table.rows).entries()) place(row, rect(0, index * 20, 400, 20));
    const cells = Array.from(table.querySelectorAll('th, td'));
    for (const [index, cell] of cells.entries())
      place(cell, rect((index % 5) * 80, Math.floor(index / 5) * 20, 80, 20));

    const geometry = sheetGeometryOf(origin, table, sheetGridOf(table), { width: 520, height: 300 });
    // The data ends at 400: one full column, then the rest of the room, a hair short of the edge.
    expect(geometry.blankColumns).toEqual([
      { left: 400, width: 84 },
      { left: 484, width: 35 },
    ]);
    expect(geometry.blankRows[0]?.top).toBe(60);
    const bottom = geometry.blankRows.reduce((total, row) => total + row.height, 0);
    // Down to the hair short of the bottom edge, so the blanks never give the sheet a scrollbar.
    expect(60 + bottom).toBe(300 - 1);
    expect(geometry.blankRows.length).toBeGreaterThan(7);

    // A sheet with no room on screen draws no empty part at all.
    expect(sheetGeometryOf(origin, table, sheetGridOf(table)).blankColumns).toEqual([]);
    expect(sheetGeometryOf(origin, table, sheetGridOf(table)).blankRows).toEqual([]);
  });

  it('scales back the sizes of a device the app view draws with zoom', () => {
    const table = tableOf(`<tbody><tr><td>A</td><td>B</td></tr></tbody>`);
    const origin = document.createElement('div');
    Object.defineProperty(origin, 'offsetWidth', { value: 800 });
    place(origin, rect(0, 0, 600, 60));
    const [row] = Array.from(table.rows);
    place(row!, rect(0, 0, 600, 15));
    const [first, second] = Array.from(row!.cells);
    place(first!, rect(0, 0, 300, 15));
    place(second!, rect(300, 0, 300, 15));

    const geometry = sheetGeometryOf(origin, table, sheetGridOf(table));
    // 600 client pixels wide at 0.75 zoom is 800 CSS pixels, as the frame lays it out.
    expect(geometry.columns.map((column) => [column.left, column.width])).toEqual([
      [0, 400],
      [400, 400],
    ]);
    expect(geometry.rows).toEqual([{ top: 0, height: 20 }]);
    expect(geometry.cells.get(first as HTMLTableCellElement)).toEqual({ left: 0, top: 0, width: 400, height: 20 });
  });

  it('draws again when a value, a size or the freeze changes', () => {
    const table = stockTable();
    const grid = sheetGridOf(table);
    const origin = document.createElement('div');
    const geometry = sheetGeometryOf(origin, table, grid);
    const before = sheetSignature(grid, geometry);
    expect(sheetSignature(sheetGridOf(stockTable()), sheetGeometryOf(origin, stockTable(), grid))).toBe(before);
    const changed = stockTable();
    changed.rows[2]!.cells[1]!.textContent = '別の商品';
    expect(sheetSignature(sheetGridOf(changed), geometry)).not.toBe(before);
    changed.setAttribute('data-freeze', '');
    expect(sheetSignature(sheetGridOf(changed), geometry)).not.toBe(
      sheetSignature(sheetGridOf(stockTable()), geometry),
    );
  });
});

describe('the tabs of a sheet', () => {
  it('marks the first tab active when the author marks none', () => {
    expect(sheetTabsOf({ tabs: [{ label: '棚卸表' }, { label: '差異一覧' }] })).toEqual([
      { label: '棚卸表', active: true },
      { label: '差異一覧', active: false },
    ]);
  });

  it('keeps the marked tab and the screen a tab opens', () => {
    expect(
      sheetTabsOf({
        tabs: [{ label: '棚卸表' }, { label: '差異一覧', active: true, screen: 'admin-inventory' }],
      }),
    ).toEqual([
      { label: '棚卸表', active: false },
      { label: '差異一覧', active: true, screen: 'admin-inventory' },
    ]);
  });

  it('has no tabs when the preview names none', () => {
    expect(sheetTabsOf(undefined)).toEqual([]);
    expect(sheetTabsOf({ file: 'x.xlsx' })).toEqual([]);
  });
});
