import type { PreviewSheet } from './model';

/**
 * The grid a `sheet` preview draws around the author's table, and the
 * selection the reader moves through it.
 *
 * The frame's chrome lives in the shadow root while the cells are the author's
 * light DOM, so the table is read twice: its structure (rows, cells, merges,
 * formulas) from the DOM, which is what the reader's answers are made of, and
 * its sizes from the layout, which only place the strips over the cells. The
 * structure is computed without layout, so a sheet has its letters, numbers
 * and formula bar before the browser has measured anything.
 */

/** One cell of the author's table, placed where a spreadsheet would put it. */
export type SheetCell = {
  readonly element: HTMLTableCellElement;
  /** Zero-based; the first row of the table is row 1 of the sheet. */
  readonly row: number;
  readonly col: number;
  readonly rowSpan: number;
  readonly colSpan: number;
  /** Where the cell's top-left corner is, as a spreadsheet names it: `B3`. */
  readonly address: string;
  /** `data-formula`, e.g. `=SUM(B2:B9)`; the cell itself shows the value. */
  readonly formula: string | undefined;
  /** What the cell reads, whitespace collapsed. */
  readonly value: string;
};

export type SheetGrid = {
  readonly columns: number;
  /** The rows in document order, each with the cells that start in it. */
  readonly rows: readonly (readonly SheetCell[])[];
  /** Whether the table asks for its first row to stay at the top. */
  readonly frozen: boolean;
  /** The cell covering a position, merged cells included, as `row:col`. */
  readonly coverage: ReadonlyMap<string, SheetCell>;
  /** The cell an element is, to place a click on it. */
  readonly byElement: ReadonlyMap<HTMLTableCellElement, SheetCell>;
};

/** The spreadsheet name of a zero-based column: 0 is `A`, 26 is `AA`. */
export const sheetColumnName = (index: number): string => {
  let rest = index + 1;
  let name = '';
  while (rest > 0) {
    const digit = (rest - 1) % 26;
    name = String.fromCharCode(65 + digit) + name;
    rest = Math.floor((rest - 1) / 26);
  }
  return name;
};

const cellText = (cell: Element): string => (cell.textContent ?? '').replaceAll(/\s+/g, ' ').trim();

const formulaOf = (cell: Element): string | undefined => {
  const formula = cell.getAttribute('data-formula')?.trim();
  return formula === undefined || formula === '' ? undefined : formula;
};

/**
 * Reads the author's table into the grid a spreadsheet would draw: which
 * column each cell starts at (accounting for the `rowspan`s above it), its
 * address, and the formula behind its value.
 */
export const sheetGridOf = (table: HTMLTableElement): SheetGrid => {
  const cells: SheetCell[] = [];
  const rows: SheetCell[][] = [];
  const coverage = new Map<string, SheetCell>();
  const byElement = new Map<HTMLTableCellElement, SheetCell>();
  /** The positions a `rowspan` above already fills, by row. */
  const occupied = new Map<number, Set<number>>();
  const isOccupied = (row: number, col: number): boolean => occupied.get(row)?.has(col) ?? false;
  let columns = 0;

  Array.from(table.rows).forEach((rowElement, row) => {
    const starts: SheetCell[] = [];
    const spans = Array.from(rowElement.cells).filter(
      (cell): cell is HTMLTableCellElement => cell instanceof HTMLTableCellElement,
    );
    let col = 0;
    for (const cell of spans) {
      while (isOccupied(row, col)) col += 1;
      const colSpan = cell.colSpan > 0 ? cell.colSpan : 1;
      const rowSpan = cell.rowSpan > 0 ? cell.rowSpan : 1;
      const placed: SheetCell = {
        element: cell,
        row,
        col,
        rowSpan,
        colSpan,
        address: `${sheetColumnName(col)}${row + 1}`,
        formula: formulaOf(cell),
        value: cellText(cell),
      };
      starts.push(placed);
      cells.push(placed);
      byElement.set(cell, placed);
      for (let covered = row; covered < row + rowSpan; covered += 1) {
        const filled = occupied.get(covered) ?? new Set<number>();
        for (let at = col; at < col + colSpan; at += 1) {
          filled.add(at);
          coverage.set(`${covered}:${at}`, placed);
        }
        occupied.set(covered, filled);
      }
      columns = Math.max(columns, col + colSpan);
      col += colSpan;
    }
    rows.push(starts);
  });

  return {
    columns,
    rows,
    frozen: table.hasAttribute('data-freeze'),
    coverage,
    byElement,
  };
};

export type SheetRect = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

/** Where one column of the drawn table starts and how wide it is, in the frame's grid. */
export type SheetColumnGeometry = { readonly left: number; readonly width: number };

/** Where one row of the drawn table starts and how tall it is, in the frame's grid. */
export type SheetRowGeometry = { readonly top: number; readonly height: number };

/**
 * The drawn table's sizes, in the coordinates of the frame's grid: the strips
 * of letters and numbers are laid over the cells with these, and the blank
 * columns and rows past the table fill the rest of the reader's view.
 */
export type SheetGeometry = {
  readonly columns: readonly SheetColumnGeometry[];
  readonly rows: readonly SheetRowGeometry[];
  readonly cells: ReadonlyMap<HTMLTableCellElement, SheetRect>;
  /** The columns drawn past the author's table, which hold no data. */
  readonly blankColumns: readonly SheetColumnGeometry[];
  /** The rows drawn past the author's table, which hold no data. */
  readonly blankRows: readonly SheetRowGeometry[];
};

/** The width of a blank column and the height of a blank row, as a spreadsheet's default. */
export const BLANK_COLUMN_WIDTH = 84;
export const BLANK_ROW_HEIGHT = 28;

/** The room a blank column or row needs to be worth drawing (a letter, a number). */
const BLANK_MIN_COLUMN = 28;
const BLANK_MIN_ROW = 8;

/** How far the blank columns and rows may reach: the reader's view of the grid, less a hair. */
export type SheetViewport = { readonly width: number; readonly height: number };

const round = (value: number): number => Math.round(value * 10) / 10;

const rectIn = (element: Element, origin: DOMRect, scale: number): SheetRect => {
  const rect = element.getBoundingClientRect();
  return {
    left: round((rect.left - origin.left) / scale),
    top: round((rect.top - origin.top) / scale),
    width: round(rect.width / scale),
    height: round(rect.height / scale),
  };
};

/**
 * One column boundary per edge the cells really share. Two cells that meet at
 * the same edge report it a hair apart once the sizes are rounded, so edges
 * within `SLACK` pixels are one boundary — otherwise a table of six columns
 * would measure as many more.
 */
const SLACK = 0.6;
const cluster = (edges: Iterable<number>): number[] => {
  const sorted = [...edges].sort((a, b) => a - b);
  const out: number[] = [];
  let group: number[] = [];
  const flush = (): void => {
    const sum = group.reduce((total, edge) => total + edge, 0);
    if (group.length > 0) out.push(round(sum / group.length));
    group = [];
  };
  for (const edge of sorted) {
    const last = group[group.length - 1];
    if (last !== undefined && edge - last > SLACK) flush();
    group.push(edge);
  }
  flush();
  return out;
};

/**
 * Fills the room past `from` with steps of `size`, the last one clipped to what
 * is left. It stops a hair short of `view` so that the blanks never give the
 * sheet a scrollbar of its own, which would then change the room again.
 */
const fillPast = (from: number, view: number, size: number, least: number): number[] => {
  const sizes: number[] = [];
  const limit = view - 1;
  let at = from;
  while (at + size <= limit) {
    sizes.push(size);
    at += size;
  }
  const rest = limit - at;
  if (rest >= least) sizes.push(round(rest));
  return sizes;
};

/**
 * Measures the drawn table inside `origin`, the element the strips sit in.
 * Every cell edge is a column boundary and every row a row boundary, so a
 * merged cell simply spans the boundaries its neighbours set.
 *
 * The app view draws a device smaller with `zoom`. The strips are laid out in
 * the frame's own CSS pixels, so measured client pixels are scaled back to
 * them (`offsetWidth` stays in CSS pixels under a zoom). `view` is the room
 * the grid has on screen, which the blank columns and rows fill up.
 */
export const sheetGeometryOf = (
  origin: Element,
  table: HTMLTableElement,
  grid: SheetGrid,
  view: SheetViewport = { width: 0, height: 0 },
): SheetGeometry => {
  const box = origin.getBoundingClientRect();
  const layoutWidth = origin instanceof HTMLElement ? origin.offsetWidth : 0;
  const scale = layoutWidth > 0 && box.width > 0 ? box.width / layoutWidth : 1;
  const edges: number[] = [];
  for (const cell of grid.byElement.keys()) {
    const rect = rectIn(cell, box, scale);
    if (rect.width <= 0) continue;
    edges.push(rect.left, round(rect.left + rect.width));
  }

  const boundaries = cluster(edges);
  const columns = boundaries.flatMap((left, index) => {
    const right = boundaries[index + 1];
    return right === undefined || right <= left ? [] : [{ left, width: round(right - left) }];
  });

  // Rows are stacked from the top rather than read from their rects: a frozen
  // row sticks under the letters, so its drawn position is not its place in
  // the grid, and the grid is measured while the reader may have scrolled.
  let top = 0;
  const rows = Array.from(table.rows).flatMap((row) => {
    const height = round(row.getBoundingClientRect().height / scale);
    if (height <= 0) return [];
    const placed = { top, height };
    top = round(top + height);
    return [placed];
  });

  // A cell's box follows from the columns and rows it spans, so a merged cell
  // covers its span and nothing has to be re-measured as the sheet scrolls.
  const span = (from: number, count: number, of: readonly { start: number; size: number }[]): number => {
    const first = of[from];
    const last = of[from + count - 1];
    return first === undefined || last === undefined ? 0 : round(last.start + last.size - first.start);
  };
  const columnsSpan = columns.map((column) => ({ start: column.left, size: column.width }));
  const rowsSpan = rows.map((row) => ({ start: row.top, size: row.height }));
  const cells = new Map<HTMLTableCellElement, SheetRect>();
  for (const cell of grid.byElement.values()) {
    const column = columns[cell.col];
    const row = rows[cell.row];
    if (column === undefined || row === undefined) continue;
    cells.set(cell.element, {
      left: column.left,
      top: row.top,
      width: span(cell.col, cell.colSpan, columnsSpan),
      height: span(cell.row, cell.rowSpan, rowsSpan),
    });
  }

  // Past the data the frame keeps the sheet going: empty columns and rows up to
  // the edge of what the reader can see.
  const dataWidth = columns.reduce((total, column) => round(total + column.width), 0);
  const dataHeight = rows.reduce((total, row) => round(total + row.height), 0);
  const blankColumns: SheetColumnGeometry[] = [];
  let left = dataWidth;
  for (const width of fillPast(dataWidth, view.width, BLANK_COLUMN_WIDTH, BLANK_MIN_COLUMN)) {
    blankColumns.push({ left, width });
    left = round(left + width);
  }
  const blankRows: SheetRowGeometry[] = [];
  let bottom = dataHeight;
  for (const height of fillPast(dataHeight, view.height, BLANK_ROW_HEIGHT, BLANK_MIN_ROW)) {
    blankRows.push({ top: bottom, height });
    bottom = round(bottom + height);
  }

  return { columns, rows, cells, blankColumns, blankRows };
};

/** A cell of the sheet on screen: a position in the grid, never inside a merged cell's span. */
export type SheetSelection = { readonly row: number; readonly col: number };

const EMPTY_SELECTION: SheetSelection = { row: 0, col: 0 };

/** The cell a position belongs to, the merged cell it is part of included. */
export const sheetCellAt = (grid: SheetGrid, selection: SheetSelection): SheetCell | undefined => {
  return grid.coverage.get(`${selection.row}:${selection.col}`);
};

/** Keeps a selection inside the grid, e.g. after the author's table shrank. */
export const clampSheetSelection = (grid: SheetGrid, selection: SheetSelection): SheetSelection => {
  const row = Math.min(Math.max(selection.row, 0), Math.max(grid.rows.length - 1, 0));
  const col = Math.min(Math.max(selection.col, 0), Math.max(grid.columns - 1, 0));
  return { row, col };
};

/** The selection to start from: the cell the grid has, else its first position. */
export const firstSheetSelection = (grid: SheetGrid): SheetSelection => {
  const first = sheetCellAt(grid, EMPTY_SELECTION);
  return first === undefined ? EMPTY_SELECTION : { row: first.row, col: first.col };
};

/**
 * The selection one step from `from`: a merged cell moves as one, and the
 * selection lands on the anchor of whatever cell it reaches.
 */
export const moveSheetSelection = (grid: SheetGrid, from: SheetSelection, dx: number, dy: number): SheetSelection => {
  const start = clampSheetSelection(grid, from);
  const startCell = sheetCellAt(grid, start);
  const stepRow = dy === 0 ? 0 : Math.sign(dy);
  const stepCol = dx === 0 ? 0 : Math.sign(dx);
  if (stepRow === 0 && stepCol === 0) return start;
  const limit = Math.max(grid.rows.length, grid.columns) + 1;
  let row = start.row;
  let col = start.col;
  for (let step = 0; step < limit; step += 1) {
    row += stepRow;
    col += stepCol;
    if (row < 0 || col < 0 || row >= grid.rows.length || col >= grid.columns) return start;
    const cell = sheetCellAt(grid, { row, col });
    if (cell === undefined) return { row, col };
    // Still inside the merged cell the reader is on: keep going past it.
    if (cell === startCell) continue;
    return { row: cell.row, col: cell.col };
  }
  return start;
};

/** What the formula bar says about the selected cell. */
export type SheetSelectionView = {
  readonly address: string;
  /** The formula, when the cell has one: the bar shows it instead of the value. */
  readonly formula: string | undefined;
  readonly value: string;
};

export const sheetSelectionView = (grid: SheetGrid, selection: SheetSelection): SheetSelectionView | undefined => {
  const cell = sheetCellAt(grid, selection);
  if (cell === undefined) return undefined;
  return { address: cell.address, formula: cell.formula, value: cell.value };
};

/** One tab along the bottom of the sheet. */
export type SheetTabView = {
  readonly label: string;
  readonly active: boolean;
  readonly screen?: string;
};

/** The sheet's tabs, the first marked active when the author marks none. */
export const sheetTabsOf = (sheet: PreviewSheet | undefined): readonly SheetTabView[] => {
  const tabs = sheet?.tabs ?? [];
  if (tabs.length === 0) return [];
  const marked = tabs.findIndex((tab) => tab.active === true);
  const active = marked === -1 ? 0 : marked;
  return tabs.map((tab, index) => ({
    label: tab.label,
    active: index === active,
    ...(tab.screen === undefined ? {} : { screen: tab.screen }),
  }));
};

/**
 * A cheap description of what the frame must draw again. The strips only move
 * when a size or a value changes, so an update that leaves the table alone
 * does not ask for another render.
 */
export const sheetSignature = (grid: SheetGrid, geometry: SheetGeometry): string => {
  const cells = [...grid.byElement.values()]
    .map((cell) => `${cell.address}|${cell.formula ?? ''}|${cell.value}|${cell.colSpan}x${cell.rowSpan}`)
    .join(';');
  const columns = geometry.columns.map((column) => `${column.left}:${column.width}`).join(',');
  const rows = geometry.rows.map((row) => `${row.top}:${row.height}`).join(',');
  const blankColumns = geometry.blankColumns.map((column) => `${column.left}:${column.width}`).join(',');
  const blankRows = geometry.blankRows.map((row) => `${row.top}:${row.height}`).join(',');
  return `${grid.columns}/${grid.rows.length}/${grid.frozen ? 'frozen' : 'free'}|${cells}|${columns}|${rows}|${blankColumns}|${blankRows}`;
};
