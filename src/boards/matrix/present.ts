import type { MatrixMessages } from './messages';

import {
  bandMax,
  bandOf,
  cellKey,
  findCell,
  findColumn,
  findItem,
  findMark,
  findRow,
  itemsIn,
  scoredItems,
  scoreOf,
  splitCellKey,
  type ColumnHeads,
  type MarkGlyph,
  type MatrixData,
  type MatrixItem,
  type MatrixItemMode,
  type MatrixMark,
  type MatrixTone,
} from './model';

export type MatrixSelectionKind = 'cell' | 'item' | 'row' | 'column';
export type MatrixSelection = { readonly kind: MatrixSelectionKind; readonly id: string };

/** The roving tab stop's key: `row:<id>`, `column:<id>` or `cell:<row>:<column>`. */
export const navKey = (kind: 'row' | 'column' | 'cell', id: string): string => `${kind}:${id}`;

export type MatrixSource = {
  readonly data: MatrixData;
  readonly m: MatrixMessages;
  readonly selection: MatrixSelection | null;
  /** The tag filter's predicate, or `null` when no tag is active. */
  readonly tagMatch: ((tags: readonly string[]) => boolean) | null;
  /** The grid position holding the tab stop; `null` falls back to the selection, then the first cell. */
  readonly focus: string | null;
  readonly dragging: string | null;
  readonly dropCell: string | null;
  /** The cell whose mark menu is open, with the option the arrows are on. */
  readonly markMenu: { readonly cell: string; readonly active: number } | null;
  readonly commentRef: (kind: MatrixSelectionKind, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string }) => string | null;
};

export type MatrixHeadView = {
  readonly id: string;
  readonly nav: string;
  readonly label: string;
  readonly value: string | null;
  readonly description: string | null;
  readonly target: string;
  readonly grillQuestions: string | null;
  readonly selected: boolean;
  readonly dimmed: boolean;
  readonly tabIndex: 0 | -1;
};

export type MatrixItemView = {
  readonly id: string;
  readonly label: string;
  readonly code: string | null;
  readonly tone: MatrixTone | null;
  readonly emphasis: boolean;
  readonly change: 'added' | 'moved' | null;
  readonly at: { readonly x: number; readonly y: number } | null;
  readonly accessibleName: string;
  readonly target: string;
  readonly grillQuestions: string | null;
  readonly selected: boolean;
  readonly dimmed: boolean;
  readonly dragging: boolean;
};

export type MatrixMarkView = {
  readonly id: string;
  readonly label: string;
  readonly glyph: MarkGlyph;
  readonly tone: MatrixTone;
};

export type MatrixMenuView = {
  readonly label: string;
  readonly active: number;
  readonly options: readonly {
    readonly id: string | null;
    readonly label: string;
    readonly mark: MatrixMarkView | null;
    readonly current: boolean;
  }[];
};

export type MatrixCellView = {
  readonly key: string;
  readonly row: string;
  readonly column: string;
  readonly nav: string;
  readonly title: string | null;
  readonly value: string | null;
  readonly text: string | null;
  readonly mark: MatrixMarkView | null;
  /** A marks board's cell with no mark: shown blank, read as "none". */
  readonly unmarked: boolean;
  readonly score: number | null;
  readonly tone: MatrixTone | null;
  readonly emphasis: boolean;
  readonly gap: boolean;
  readonly changed: boolean;
  /** No authored cell, value, mark nor item: a faint dash. */
  readonly empty: boolean;
  readonly items: readonly MatrixItemView[];
  readonly itemMode: MatrixItemMode | null;
  readonly accessibleName: string;
  readonly target: string;
  readonly grillQuestions: string | null;
  readonly selected: boolean;
  readonly dimmed: boolean;
  readonly drop: boolean;
  readonly menu: MatrixMenuView | null;
  readonly tabIndex: 0 | -1;
};

export type MatrixBodyRowView = { readonly head: MatrixHeadView; readonly cells: readonly MatrixCellView[] };

export type MatrixSectionView = {
  readonly group: { readonly id: string; readonly label: string; readonly description: string | null } | null;
  readonly rows: readonly MatrixBodyRowView[];
};

export type MatrixAxisView = { readonly label: string; readonly range: string | null };

export type MatrixLegendView = {
  readonly marks: readonly MatrixMarkView[];
  readonly bands: readonly { readonly tone: MatrixTone; readonly label: string; readonly range: string }[];
  readonly emphasis: boolean;
  readonly gap: boolean;
  readonly unmarked: string | null;
};

export type MatrixAsideView = {
  readonly heading: string;
  readonly entries: readonly {
    readonly id: string;
    readonly label: string;
    readonly code: string | null;
    readonly value: string | null;
    readonly detail: string | null;
    readonly tone: MatrixTone | null;
    /** The item a derived entry selects. */
    readonly item: string | null;
    readonly selected: boolean;
  }[];
};

export type MatrixView = {
  readonly columnHeads: ColumnHeads;
  readonly rowAxis: MatrixAxisView | null;
  readonly columnAxis: MatrixAxisView | null;
  readonly columns: readonly MatrixHeadView[];
  readonly sections: readonly MatrixSectionView[];
  readonly legend: MatrixLegendView | null;
  readonly aside: MatrixAsideView | null;
  readonly note: string | null;
  readonly rowCount: number;
  readonly columnCount: number;
};

const markView = (mark: MatrixMark): MatrixMarkView => ({
  id: mark.id,
  label: mark.label,
  glyph: mark.glyph,
  tone: mark.tone,
});

const axisView = (axis: MatrixData['rowAxis'], reversed: boolean): MatrixAxisView | null => {
  if (axis === null) return null;
  const ends = reversed ? [axis.high, axis.low] : [axis.low, axis.high];
  const range = ends.every((end) => end === null) ? null : ends.map((end) => end ?? '').join(' → ');
  return { label: axis.label, range };
};

const headValue = (value: number | null, label: string): string | null =>
  value === null || String(value) === label ? null : String(value);

/** The grid's focusable positions, row by row: column heads first, then each body row's head and cells. */
export const navGrid = (data: MatrixData): readonly (readonly (string | null)[])[] => [
  [null, ...data.columns.map((column) => navKey('column', column.id))],
  ...data.rows.map((row) => [
    navKey('row', row.id),
    ...data.columns.map((column) => navKey('cell', cellKey(row.id, column.id))),
  ]),
];

export type NavMove = 'up' | 'down' | 'left' | 'right' | 'home' | 'end' | 'first' | 'last';

/** The position an arrow, Home or End key lands on; the empty corner is skipped. */
export const moveNav = (data: MatrixData, from: string, move: NavMove): string => {
  const grid = navGrid(data);
  const rowIndex = grid.findIndex((row) => row.includes(from));
  if (rowIndex === -1) return from;
  const row = grid[rowIndex] ?? [];
  const columnIndex = row.indexOf(from);
  const at = (r: number, c: number): string | null => grid[r]?.[c] ?? null;
  const last = grid.length - 1;
  const width = row.length - 1;
  const target = ((): string | null => {
    switch (move) {
      case 'up':
        return at(rowIndex - 1, columnIndex);
      case 'down':
        return at(rowIndex + 1, columnIndex);
      case 'left':
        return at(rowIndex, columnIndex - 1);
      case 'right':
        return at(rowIndex, columnIndex + 1);
      case 'home':
        return at(rowIndex, 0) ?? at(rowIndex, 1);
      case 'end':
        return at(rowIndex, width);
      case 'first':
        return at(1, 1);
      case 'last':
        return at(last, width);
    }
  })();
  return target ?? from;
};

/** The grid position a selection stands on, so the tab stop follows it. */
export const navOfSelection = (data: MatrixData, selection: MatrixSelection | null): string | null => {
  if (selection === null) return null;
  if (selection.kind === 'item') {
    const item = findItem(data, selection.id);
    return item === undefined ? null : navKey('cell', cellKey(item.row, item.column));
  }
  return navKey(selection.kind, selection.id);
};

const tabStop = (source: MatrixSource): string | null => {
  const { data } = source;
  const grid = navGrid(data);
  const valid = (key: string | null): key is string => key !== null && grid.some((row) => row.includes(key));
  if (valid(source.focus)) return source.focus;
  const fromSelection = navOfSelection(data, source.selection);
  if (valid(fromSelection)) return fromSelection;
  return grid[1]?.[1] ?? null;
};

/** What an item is read as: its code and name, then where it sits on the axes. */
const headName = (axis: MatrixData['rowAxis'], m: MatrixMessages, label: string, value: number | null): string =>
  axis !== null && value !== null ? m.axisValue(axis.label, value) : label;

const rowName = (data: MatrixData, m: MatrixMessages, id: string): string => {
  const row = findRow(data, id);
  return row === undefined ? id : headName(data.rowAxis, m, row.label, row.value);
};

const columnName = (data: MatrixData, m: MatrixMessages, id: string): string => {
  const column = findColumn(data, id);
  return column === undefined ? id : headName(data.columnAxis, m, column.label, column.value);
};

export const itemAccessibleName = (data: MatrixData, m: MatrixMessages, item: MatrixItem): string => {
  const name = [item.code, item.label].filter((part) => part !== null).join(' ');
  const rowPart = rowName(data, m, item.row);
  const columnPart = columnName(data, m, item.column);
  const score = scoreOf(data, item.row, item.column);
  const parts = [rowPart, columnPart, ...(score === null ? [] : [m.scoreValue(score)])];
  return `${name}: ${parts.join(', ')}`;
};

const hasMarks = (data: MatrixData): boolean => data.marks.length > 0;

/** What a cell is read as: its row and column, then everything it shows. */
export const cellAccessibleName = (data: MatrixData, m: MatrixMessages, row: string, column: string): string => {
  const cell = findCell(data, row, column);
  const mark = findMark(data, cell?.mark ?? null);
  const score = scoreOf(data, row, column);
  const items = itemsIn(data, row, column);
  const content = [
    cell?.title ?? null,
    cell?.value ?? null,
    cell?.text ?? null,
    mark?.label ?? (hasMarks(data) ? m.noMark : null),
    score === null ? null : m.scoreValue(score),
    items.length === 0 ? null : m.itemCount(items.length),
    cell?.gap === true ? m.gap : null,
    cell?.emphasis === true ? m.emphasis : null,
  ].filter((part) => part !== null);
  return m.cellName(
    rowName(data, m, row),
    columnName(data, m, column),
    content.length === 0 ? m.emptyCell : content.join(', '),
  );
};

/** The mark menu's options: every mark, then "none". */
export const markOptions = (
  data: MatrixData,
  m: MatrixMessages,
): readonly { readonly id: string | null; readonly label: string; readonly mark: MatrixMarkView | null }[] => [
  ...data.marks.map((mark) => ({ id: mark.id, label: mark.label, mark: markView(mark) })),
  { id: null, label: m.noMark, mark: null },
];

export const presentMatrix = (source: MatrixSource): MatrixView => {
  const { data, m, selection, tagMatch } = source;
  const stop = tabStop(source);
  const isSelected = (kind: MatrixSelectionKind, id: string): boolean =>
    selection !== null && selection.kind === kind && selection.id === id;
  const dimmedBy = (tags: readonly string[]): boolean => tagMatch !== null && !tagMatch(tags);
  const marks = hasMarks(data);
  const columns = data.columns.map((column): MatrixHeadView => ({
    id: column.id,
    nav: navKey('column', column.id),
    label: column.label,
    value: headValue(column.value, column.label),
    description: column.description,
    target: source.commentRef('column', column.id),
    grillQuestions: source.questionsOf(column),
    selected: isSelected('column', column.id),
    dimmed: false,
    tabIndex: stop === navKey('column', column.id) ? 0 : -1,
  }));
  const itemView = (item: MatrixItem): MatrixItemView => ({
    id: item.id,
    label: item.label,
    code: item.code,
    tone: item.tone,
    emphasis: item.emphasis,
    change: item.change,
    at: item.at,
    accessibleName: itemAccessibleName(data, m, item),
    target: source.commentRef('item', item.id),
    grillQuestions: source.questionsOf(item),
    selected: isSelected('item', item.id),
    dimmed: dimmedBy(item.tags),
    dragging: source.dragging === item.id,
  });
  const options = markOptions(data, m);
  const bodyRow = (rowIndex: number): MatrixBodyRowView | null => {
    const row = data.rows[rowIndex];
    if (row === undefined) return null;
    const rowDimmed = row.tags.length > 0 && dimmedBy(row.tags);
    const cells = data.columns.map((column): MatrixCellView => {
      const key = cellKey(row.id, column.id);
      const cell = findCell(data, row.id, column.id);
      const mark = findMark(data, cell?.mark ?? null);
      const score = scoreOf(data, row.id, column.id);
      const items = itemsIn(data, row.id, column.id).map(itemView);
      const tone = cell?.tone ?? bandOf(data.score, score)?.tone ?? null;
      const shown = cell !== undefined && (cell.value !== null || cell.title !== null || cell.text !== null);
      const menu = source.markMenu?.cell === key ? source.markMenu : null;
      return {
        key,
        row: row.id,
        column: column.id,
        nav: navKey('cell', key),
        title: cell?.title ?? null,
        value: cell?.value ?? null,
        text: cell?.text ?? null,
        mark: mark === undefined ? null : markView(mark),
        unmarked: marks && mark === undefined,
        score,
        tone,
        emphasis: cell?.emphasis === true,
        gap: cell?.gap === true,
        changed: cell?.changed === true,
        empty: !marks && !shown && score === null && items.length === 0 && data.itemMode === null,
        items,
        itemMode: data.itemMode,
        accessibleName: cellAccessibleName(data, m, row.id, column.id),
        target: source.commentRef('cell', key),
        grillQuestions: cell === undefined ? null : source.questionsOf(cell),
        selected: isSelected('cell', key),
        dimmed: rowDimmed,
        drop: source.dropCell === key,
        menu:
          menu === null || !marks
            ? null
            : {
                label: m.markMenu(`${row.label} × ${column.label}`),
                active: Math.min(Math.max(menu.active, 0), options.length - 1),
                options: options.map((option) => ({ ...option, current: option.id === (cell?.mark ?? null) })),
              },
        tabIndex: stop === navKey('cell', key) ? 0 : -1,
      };
    });
    return {
      head: {
        id: row.id,
        nav: navKey('row', row.id),
        label: row.label,
        value: headValue(row.value, row.label),
        description: row.description,
        target: source.commentRef('row', row.id),
        grillQuestions: source.questionsOf(row),
        selected: isSelected('row', row.id),
        dimmed: rowDimmed,
        tabIndex: stop === navKey('row', row.id) ? 0 : -1,
      },
      cells,
    };
  };
  const sections: MatrixSectionView[] = [];
  data.rows.forEach((row, index) => {
    const view = bodyRow(index);
    if (view === null) return;
    const last = sections.at(-1);
    if (last !== undefined && (last.group?.id ?? null) === row.group) {
      sections[sections.length - 1] = { ...last, rows: [...last.rows, view] };
      return;
    }
    const group = row.group === null ? undefined : data.groups.find((candidate) => candidate.id === row.group);
    sections.push({
      group: group === undefined ? null : { id: group.id, label: group.label, description: group.description },
      rows: [view],
    });
  });
  return {
    columnHeads: data.columnHeads,
    rowAxis: axisView(data.rowAxis, true),
    columnAxis: axisView(data.columnAxis, false),
    columns,
    sections,
    legend: presentLegend(data, m),
    aside: presentAside(data, selection),
    note: data.note,
    rowCount: data.rows.length,
    columnCount: data.columns.length,
  };
};

/** Marks, score bands with their ranges, and the highlight and gap rings only when a cell uses them. */
export const presentLegend = (data: MatrixData, m: MatrixMessages): MatrixLegendView | null => {
  const score = data.score;
  const bands =
    score === null
      ? []
      : score.bands.map((band) => {
          const range = m.bandRange(band.min, bandMax(score, band));
          return { tone: band.tone, label: band.label ?? range, range };
        });
  const emphasis = data.cells.some((cell) => cell.emphasis) || data.items.some((item) => item.emphasis);
  const gap = data.cells.some((cell) => cell.gap);
  const legend: MatrixLegendView = {
    marks: data.marks.map(markView),
    bands,
    emphasis,
    gap,
    unmarked: data.marks.length > 0 ? m.noMark : null,
  };
  return legend.marks.length === 0 && bands.length === 0 && !emphasis && !gap ? null : legend;
};

export const presentAside = (data: MatrixData, selection: MatrixSelection | null): MatrixAsideView | null => {
  const aside = data.aside;
  if (aside === null) return null;
  if (aside.kind === 'list') {
    return {
      heading: aside.heading,
      entries: aside.entries.map((entry) => ({
        id: entry.id,
        label: entry.label,
        code: null,
        value: entry.value,
        detail: entry.detail,
        tone: entry.tone,
        item: null,
        selected: false,
      })),
    };
  }
  return {
    heading: aside.heading,
    entries: scoredItems(data, aside.minScore).map(({ item, score }) => ({
      id: item.id,
      label: item.label,
      code: item.code,
      value: String(score),
      detail: null,
      tone: bandOf(data.score, score)?.tone ?? null,
      item: item.id,
      selected: selection?.kind === 'item' && selection.id === item.id,
    })),
  };
};

export type MatrixDetailField = { readonly label: string; readonly value: string | null };

export type MatrixDetailView = {
  readonly key: string;
  readonly kind: string;
  readonly title: string;
  readonly fields: readonly MatrixDetailField[];
  /** A cell on a marks board: the picker's options and the current mark. */
  readonly marks: {
    readonly cell: string;
    readonly current: string | null;
    readonly options: readonly {
      readonly id: string | null;
      readonly label: string;
      readonly mark: MatrixMarkView | null;
    }[];
  } | null;
  /** An item: where it can move. */
  readonly move: {
    readonly item: string;
    readonly row: string;
    readonly column: string;
    readonly rowLabel: string;
    readonly columnLabel: string;
    readonly rows: readonly { readonly id: string; readonly label: string }[];
    readonly columns: readonly { readonly id: string; readonly label: string }[];
  } | null;
  /** A cell on a board with items: a new item can be added to it. */
  readonly add: { readonly cell: string } | null;
  /** The items a cell holds, each opening its own detail. */
  readonly items: readonly { readonly id: string; readonly label: string }[];
};

const itemName = (item: MatrixItem): string => [item.code, item.label].filter((part) => part !== null).join(' ');

/** The panel's detail for a selection, or `null` when it no longer exists. */
export const presentDetail = (
  data: MatrixData,
  m: MatrixMessages,
  selection: MatrixSelection,
): MatrixDetailView | null => {
  const scoreField = (row: string, column: string): MatrixDetailField => {
    const score = scoreOf(data, row, column);
    return { label: m.score, value: score === null ? null : String(score) };
  };
  if (selection.kind === 'row' || selection.kind === 'column') {
    const head = selection.kind === 'row' ? findRow(data, selection.id) : findColumn(data, selection.id);
    if (head === undefined) return null;
    const axis = selection.kind === 'row' ? data.rowAxis : data.columnAxis;
    const asRow = selection.kind === 'row' ? findRow(data, selection.id) : undefined;
    const group = asRow?.group === null ? undefined : data.groups.find((candidate) => candidate.id === asRow?.group);
    const tags = asRow?.tags ?? [];
    return {
      key: `${selection.kind}:${head.id}`,
      kind: selection.kind === 'row' ? m.kindRow : m.kindColumn,
      title: head.label,
      fields: [
        { label: axis?.label ?? m.valueField, value: head.value === null ? null : String(head.value) },
        { label: m.groupField, value: group?.label ?? null },
        { label: m.descriptionField, value: head.description },
        { label: m.tagsField, value: tags.length === 0 ? null : tags.join(', ') },
      ],
      marks: null,
      move: null,
      add: null,
      items: [],
    };
  }
  if (selection.kind === 'item') {
    const item = findItem(data, selection.id);
    if (item === undefined) return null;
    return {
      key: `item:${item.id}`,
      kind: m.kindItem,
      title: item.label,
      fields: [
        { label: m.codeField, value: item.code },
        { label: data.rowAxis?.label ?? m.rowField, value: findRow(data, item.row)?.label ?? item.row },
        { label: data.columnAxis?.label ?? m.columnField, value: findColumn(data, item.column)?.label ?? item.column },
        scoreField(item.row, item.column),
        { label: m.descriptionField, value: item.description },
        { label: m.tagsField, value: item.tags.length === 0 ? null : item.tags.join(', ') },
      ],
      marks: null,
      move: {
        item: item.id,
        row: item.row,
        column: item.column,
        rowLabel: data.rowAxis?.label ?? m.rowField,
        columnLabel: data.columnAxis?.label ?? m.columnField,
        rows: data.rows.map((row) => ({ id: row.id, label: row.label })),
        columns: data.columns.map((column) => ({ id: column.id, label: column.label })),
      },
      add: null,
      items: [],
    };
  }
  const position = splitCellKey(selection.id);
  if (position === null) return null;
  const row = findRow(data, position.row);
  const column = findColumn(data, position.column);
  if (row === undefined || column === undefined) return null;
  const cell = findCell(data, row.id, column.id);
  const items = itemsIn(data, row.id, column.id);
  return {
    key: `cell:${selection.id}`,
    kind: m.kindCell,
    title: cell?.title ?? `${row.label} × ${column.label}`,
    fields: [
      { label: data.rowAxis?.label ?? m.rowField, value: row.label },
      { label: data.columnAxis?.label ?? m.columnField, value: column.label },
      { label: m.valueField, value: cell?.value ?? null },
      scoreField(row.id, column.id),
      { label: m.descriptionField, value: cell?.text ?? null },
      {
        label: m.statusField,
        value:
          [cell?.gap === true ? m.gap : null, cell?.changed === true ? m.changed : null]
            .filter((part) => part !== null)
            .join(', ') || null,
      },
    ],
    marks: hasMarks(data) ? { cell: selection.id, current: cell?.mark ?? null, options: markOptions(data, m) } : null,
    move: null,
    add: data.itemMode === null ? null : { cell: selection.id },
    items: items.map((item) => ({ id: item.id, label: itemName(item) })),
  };
};
