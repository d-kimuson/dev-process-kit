import * as v from 'valibot';

import type { ElementActionResult } from '../../core/element-actions';
import type { DraftAction } from '../../core/types';
import type { MatrixMessages } from './messages';

import { replayElementActions, type ElementActionStep } from '../../core/replay';
import { elementRefSegments } from '../base/model';

export const MATRIX_TONES = ['neutral', 'accent', 'blue', 'green', 'amber', 'violet', 'danger'] as const;
export type MatrixTone = (typeof MATRIX_TONES)[number];

export const MARK_GLYPHS = ['dot', 'ring', 'double-ring', 'question', 'check', 'cross', 'dash'] as const;
export type MarkGlyph = (typeof MARK_GLYPHS)[number];

export const COLUMN_HEADS = ['plain', 'stages'] as const;
export type ColumnHeads = (typeof COLUMN_HEADS)[number];

export const SET_MARK = 'SET_MARK';
export const MOVE_ITEM = 'MOVE_ITEM';
export const ADD_ITEM = 'ADD_ITEM';

const idSchema = v.pipe(v.string(), v.minLength(1));
/** A row or column id is half of a cell key `<row>:<column>`, so it cannot hold the separator. */
const axisIdSchema = v.pipe(idSchema, v.excludes(':', 'an id cannot contain ":"'));
const labelSchema = v.pipe(v.string(), v.minLength(1));
const toneSchema = v.picklist(MATRIX_TONES);
const fractionSchema = v.pipe(v.number(), v.minValue(0), v.maxValue(1));
const pointSchema = v.strictObject({ x: fractionSchema, y: fractionSchema });

const axisSchema = v.strictObject({
  label: labelSchema,
  low: v.optional(labelSchema),
  high: v.optional(labelSchema),
});

const groupSchema = v.strictObject({
  id: idSchema,
  label: labelSchema,
  description: v.optional(v.string()),
});

const rowSchema = v.strictObject({
  id: axisIdSchema,
  label: labelSchema,
  value: v.optional(v.number()),
  description: v.optional(v.string()),
  group: v.optional(idSchema),
  tags: v.optional(v.array(v.string())),
  questions: v.optional(v.string()),
});

const columnSchema = v.strictObject({
  id: axisIdSchema,
  label: labelSchema,
  value: v.optional(v.number()),
  description: v.optional(v.string()),
  questions: v.optional(v.string()),
});

const markSchema = v.strictObject({
  id: idSchema,
  label: labelSchema,
  glyph: v.picklist(MARK_GLYPHS),
  tone: v.optional(toneSchema),
  description: v.optional(v.string()),
});

const bandSchema = v.strictObject({
  min: v.number(),
  tone: toneSchema,
  label: v.optional(labelSchema),
});

const scoreSchema = v.strictObject({
  rule: v.literal('product'),
  bands: v.pipe(v.array(bandSchema), v.minLength(1)),
});

const cellSchema = v.strictObject({
  row: idSchema,
  column: idSchema,
  value: v.optional(v.union([v.string(), v.number()])),
  title: v.optional(v.string()),
  text: v.optional(v.string()),
  mark: v.optional(idSchema),
  tone: v.optional(toneSchema),
  emphasis: v.optional(v.boolean()),
  status: v.optional(v.literal('gap')),
  questions: v.optional(v.string()),
});

const itemSchema = v.strictObject({
  id: idSchema,
  label: labelSchema,
  code: v.optional(labelSchema),
  row: idSchema,
  column: idSchema,
  at: v.optional(pointSchema),
  tone: v.optional(toneSchema),
  emphasis: v.optional(v.boolean()),
  description: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  questions: v.optional(v.string()),
});

const asideEntrySchema = v.strictObject({
  id: idSchema,
  label: labelSchema,
  value: v.optional(v.union([v.string(), v.number()])),
  detail: v.optional(v.string()),
  tone: v.optional(toneSchema),
});

const asideSchema = v.union([
  v.strictObject({ heading: labelSchema, items: v.array(asideEntrySchema) }),
  v.strictObject({ heading: labelSchema, minScore: v.number() }),
]);

const matrixSchema = v.strictObject({
  rowAxis: v.optional(axisSchema),
  columnAxis: v.optional(axisSchema),
  columnHeads: v.optional(v.picklist(COLUMN_HEADS)),
  groups: v.optional(v.array(groupSchema)),
  rows: v.array(rowSchema),
  columns: v.array(columnSchema),
  marks: v.optional(v.array(markSchema)),
  score: v.optional(scoreSchema),
  cells: v.optional(v.array(cellSchema)),
  items: v.optional(v.array(itemSchema)),
  aside: v.optional(asideSchema),
  note: v.optional(v.string()),
});

export type MatrixAxis = { readonly label: string; readonly low: string | null; readonly high: string | null };
export type MatrixGroup = { readonly id: string; readonly label: string; readonly description: string | null };
export type MatrixRow = {
  readonly id: string;
  readonly label: string;
  readonly value: number | null;
  readonly description: string | null;
  readonly group: string | null;
  readonly tags: readonly string[];
  readonly questions?: string;
};
export type MatrixColumn = {
  readonly id: string;
  readonly label: string;
  readonly value: number | null;
  readonly description: string | null;
  readonly questions?: string;
};
export type MatrixMark = {
  readonly id: string;
  readonly label: string;
  readonly glyph: MarkGlyph;
  readonly tone: MatrixTone;
  readonly description: string | null;
};
export type MatrixBand = { readonly min: number; readonly tone: MatrixTone; readonly label: string | null };
export type MatrixScore = { readonly rule: 'product'; readonly bands: readonly MatrixBand[] };
export type MatrixCell = {
  readonly row: string;
  readonly column: string;
  readonly value: string | null;
  readonly title: string | null;
  readonly text: string | null;
  readonly mark: string | null;
  readonly tone: MatrixTone | null;
  readonly emphasis: boolean;
  readonly gap: boolean;
  readonly questions?: string;
  /** Set by a reviewer's `SET_MARK`, so the cell shows it changed. */
  readonly changed: boolean;
};
export type MatrixPoint = { readonly x: number; readonly y: number };
export type MatrixItemChange = 'added' | 'moved' | null;
export type MatrixItem = {
  readonly id: string;
  readonly label: string;
  readonly code: string | null;
  readonly row: string;
  readonly column: string;
  readonly at: MatrixPoint | null;
  readonly tone: MatrixTone | null;
  readonly emphasis: boolean;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly questions?: string;
  readonly change: MatrixItemChange;
};
export type MatrixAsideEntry = {
  readonly id: string;
  readonly label: string;
  readonly value: string | null;
  readonly detail: string | null;
  readonly tone: MatrixTone | null;
};
export type MatrixAside =
  | { readonly kind: 'list'; readonly heading: string; readonly entries: readonly MatrixAsideEntry[] }
  | { readonly kind: 'score'; readonly heading: string; readonly minScore: number };
/** `packed` items line up as chips; `placed` items sit at a fraction of their cell. */
export type MatrixItemMode = 'packed' | 'placed';

export type MatrixData = {
  readonly rowAxis: MatrixAxis | null;
  readonly columnAxis: MatrixAxis | null;
  readonly columnHeads: ColumnHeads;
  readonly groups: readonly MatrixGroup[];
  readonly rows: readonly MatrixRow[];
  readonly columns: readonly MatrixColumn[];
  readonly marks: readonly MatrixMark[];
  readonly score: MatrixScore | null;
  readonly cells: readonly MatrixCell[];
  readonly items: readonly MatrixItem[];
  readonly itemMode: MatrixItemMode | null;
  readonly aside: MatrixAside | null;
  readonly note: string | null;
};

export const emptyMatrixData = (): MatrixData => ({
  rowAxis: null,
  columnAxis: null,
  columnHeads: 'plain',
  groups: [],
  rows: [],
  columns: [],
  marks: [],
  score: null,
  cells: [],
  items: [],
  itemMode: null,
  aside: null,
  note: null,
});

export const cellKey = (row: string, column: string): string => `${row}:${column}`;

export const splitCellKey = (key: string): { readonly row: string; readonly column: string } | null => {
  const parts = key.split(':');
  const [row, column] = parts;
  return parts.length === 2 && row !== undefined && column !== undefined && row !== '' && column !== ''
    ? { row, column }
    : null;
};

const text = (value: string | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? null : (value ?? null);
};

const questionsOf = (questions: string | undefined): { readonly questions?: string } =>
  questions === undefined ? {} : { questions };

const axisOf = (axis: v.InferOutput<typeof axisSchema> | undefined): MatrixAxis | null =>
  axis === undefined ? null : { label: axis.label, low: axis.low ?? null, high: axis.high ?? null };

const valueText = (value: string | number | undefined): string | null =>
  value === undefined ? null : typeof value === 'number' ? value.toLocaleString('en-US') : text(value);

class MatrixDataError extends Error {
  constructor(path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = 'MatrixDataError';
  }
}

const fail = (path: string, message: string): never => {
  throw new MatrixDataError(path, message);
};

const uniqueIds = (path: string, ids: readonly string[]): void => {
  const seen = new Set<string>();
  ids.forEach((id, index) => {
    if (seen.has(id)) fail(`${path}[${index}].id`, `duplicate id "${id}"`);
    seen.add(id);
  });
};

/** Authored JSON → the board's data; every error names the JSON path it is about. */
export const parseMatrixData = (input: unknown): MatrixData => {
  const result = v.safeParse(matrixSchema, input);
  if (!result.success) {
    const [issue] = result.issues;
    const path = v.getDotPath(issue) ?? '(root)';
    return fail(path, issue.message);
  }
  const parsed = result.output;
  const groups = (parsed.groups ?? []).map((group): MatrixGroup => ({
    id: group.id,
    label: group.label,
    description: text(group.description),
  }));
  uniqueIds(
    'groups',
    groups.map((group) => group.id),
  );
  uniqueIds(
    'rows',
    parsed.rows.map((row) => row.id),
  );
  uniqueIds(
    'columns',
    parsed.columns.map((column) => column.id),
  );
  const groupIds = new Set(groups.map((group) => group.id));
  const finishedGroups = new Set<string>();
  let currentGroup: string | null = null;
  const rows = parsed.rows.map((row, index): MatrixRow => {
    if (groups.length > 0) {
      if (row.group === undefined) fail(`rows[${index}].group`, 'every row needs a group when groups are given');
      else if (!groupIds.has(row.group)) fail(`rows[${index}].group`, `unknown group "${row.group}"`);
      else if (row.group !== currentGroup) {
        if (finishedGroups.has(row.group))
          fail(`rows[${index}].group`, `the rows of group "${row.group}" are not contiguous`);
        if (currentGroup !== null) finishedGroups.add(currentGroup);
        currentGroup = row.group;
      }
    } else if (row.group !== undefined) fail(`rows[${index}].group`, 'no groups are defined');
    return {
      id: row.id,
      label: row.label,
      value: row.value ?? null,
      description: text(row.description),
      group: row.group ?? null,
      tags: row.tags ?? [],
      ...questionsOf(row.questions),
    };
  });
  const columns = parsed.columns.map((column): MatrixColumn => ({
    id: column.id,
    label: column.label,
    value: column.value ?? null,
    description: text(column.description),
    ...questionsOf(column.questions),
  }));
  const marks = (parsed.marks ?? []).map((mark): MatrixMark => ({
    id: mark.id,
    label: mark.label,
    glyph: mark.glyph,
    tone: mark.tone ?? 'neutral',
    description: text(mark.description),
  }));
  uniqueIds(
    'marks',
    marks.map((mark) => mark.id),
  );
  let score: MatrixScore | null = null;
  if (parsed.score !== undefined) {
    rows.forEach((row, index) => {
      if (row.value === null) fail(`rows[${index}].value`, 'a score needs a numeric value on every row');
    });
    columns.forEach((column, index) => {
      if (column.value === null) fail(`columns[${index}].value`, 'a score needs a numeric value on every column');
    });
    parsed.score.bands.forEach((band, index, bands) => {
      const previous = bands[index - 1];
      if (previous !== undefined && band.min <= previous.min)
        fail(`score.bands[${index}].min`, 'bands are listed in ascending order of min');
    });
    score = {
      rule: parsed.score.rule,
      bands: parsed.score.bands.map((band) => ({ min: band.min, tone: band.tone, label: band.label ?? null })),
    };
  }
  const rowIds = new Set(rows.map((row) => row.id));
  const columnIds = new Set(columns.map((column) => column.id));
  const markIds = new Set(marks.map((mark) => mark.id));
  const cellKeys = new Set<string>();
  const cells = (parsed.cells ?? []).map((cell, index): MatrixCell => {
    const path = `cells[${index}]`;
    if (!rowIds.has(cell.row)) fail(`${path}.row`, `unknown row "${cell.row}"`);
    if (!columnIds.has(cell.column)) fail(`${path}.column`, `unknown column "${cell.column}"`);
    const key = cellKey(cell.row, cell.column);
    if (cellKeys.has(key)) fail(path, `a second cell for row "${cell.row}" and column "${cell.column}"`);
    cellKeys.add(key);
    if (cell.mark !== undefined && !markIds.has(cell.mark)) fail(`${path}.mark`, `unknown mark "${cell.mark}"`);
    return {
      row: cell.row,
      column: cell.column,
      value: valueText(cell.value),
      title: text(cell.title),
      text: text(cell.text),
      mark: cell.mark ?? null,
      tone: cell.tone ?? null,
      emphasis: cell.emphasis === true,
      gap: cell.status === 'gap',
      ...questionsOf(cell.questions),
      changed: false,
    };
  });
  const authoredItems = parsed.items ?? [];
  uniqueIds(
    'items',
    authoredItems.map((item) => item.id),
  );
  const placed = authoredItems.filter((item) => item.at !== undefined).length;
  if (placed > 0 && placed < authoredItems.length) {
    const index = authoredItems.findIndex((item) => item.at === undefined);
    fail(`items[${index}].at`, 'either every item has "at" or none does');
  }
  const items = authoredItems.map((item, index): MatrixItem => {
    if (!rowIds.has(item.row)) fail(`items[${index}].row`, `unknown row "${item.row}"`);
    if (!columnIds.has(item.column)) fail(`items[${index}].column`, `unknown column "${item.column}"`);
    return {
      id: item.id,
      label: item.label,
      code: item.code ?? null,
      row: item.row,
      column: item.column,
      at: item.at ?? null,
      tone: item.tone ?? null,
      emphasis: item.emphasis === true,
      description: text(item.description),
      tags: item.tags ?? [],
      ...questionsOf(item.questions),
      change: null,
    };
  });
  let aside: MatrixAside | null = null;
  if (parsed.aside !== undefined) {
    if ('minScore' in parsed.aside) {
      if (score === null) fail('aside.minScore', 'a derived list needs "score"');
      aside = { kind: 'score', heading: parsed.aside.heading, minScore: parsed.aside.minScore };
    } else {
      uniqueIds(
        'aside.items',
        parsed.aside.items.map((entry) => entry.id),
      );
      aside = {
        kind: 'list',
        heading: parsed.aside.heading,
        entries: parsed.aside.items.map((entry) => ({
          id: entry.id,
          label: entry.label,
          value: valueText(entry.value),
          detail: text(entry.detail),
          tone: entry.tone ?? null,
        })),
      };
    }
  }
  return {
    rowAxis: axisOf(parsed.rowAxis),
    columnAxis: axisOf(parsed.columnAxis),
    columnHeads: parsed.columnHeads ?? 'plain',
    groups,
    rows,
    columns,
    marks,
    score,
    cells,
    items,
    itemMode: items.length === 0 ? null : placed > 0 ? 'placed' : 'packed',
    aside,
    note: text(parsed.note),
  };
};

export const findRow = (data: MatrixData, id: string): MatrixRow | undefined => data.rows.find((row) => row.id === id);

export const findColumn = (data: MatrixData, id: string): MatrixColumn | undefined =>
  data.columns.find((column) => column.id === id);

export const findCell = (data: MatrixData, row: string, column: string): MatrixCell | undefined =>
  data.cells.find((cell) => cell.row === row && cell.column === column);

export const findItem = (data: MatrixData, id: string): MatrixItem | undefined =>
  data.items.find((item) => item.id === id);

export const findMark = (data: MatrixData, id: string | null): MatrixMark | undefined =>
  id === null ? undefined : data.marks.find((mark) => mark.id === id);

export const itemsIn = (data: MatrixData, row: string, column: string): readonly MatrixItem[] =>
  data.items.filter((item) => item.row === row && item.column === column);

/** `row.value × column.value` on a board that scores; `null` otherwise. */
export const scoreOf = (data: MatrixData, row: string, column: string): number | null => {
  if (data.score === null) return null;
  const rowValue = findRow(data, row)?.value ?? null;
  const columnValue = findColumn(data, column)?.value ?? null;
  return rowValue === null || columnValue === null ? null : rowValue * columnValue;
};

/** The highest band whose `min` the score reaches. */
export const bandOf = (score: MatrixScore | null, value: number | null): MatrixBand | null => {
  if (score === null || value === null) return null;
  return score.bands.filter((band) => band.min <= value).at(-1) ?? null;
};

/** The upper bound of a band: one below the next band's `min`, or `null` for the last band. */
export const bandMax = (score: MatrixScore, band: MatrixBand): number | null => {
  const next = score.bands[score.bands.indexOf(band) + 1];
  return next === undefined ? null : next.min - 1;
};

export type ScoredItem = { readonly item: MatrixItem; readonly score: number };

/** The derived aside: items at or above `minScore`, highest score first, ties in data order. */
export const scoredItems = (data: MatrixData, minScore: number): readonly ScoredItem[] =>
  data.items
    .flatMap((item) => {
      const score = scoreOf(data, item.row, item.column);
      return score === null || score < minScore ? [] : [{ item, score }];
    })
    .sort((a, b) => b.score - a.score);

type Step = ElementActionStep<MatrixData>;

const targetSegments = (action: DraftAction, kind: 'cell' | 'item'): string | null => {
  const segments = elementRefSegments(action.target.id);
  return segments?.length === 3 && segments[1] === kind ? (segments[2] ?? null) : null;
};

const setMarkPayloadSchema = v.object({ mark: v.nullable(idSchema) });

const movePayloadSchema = v.object({
  row: idSchema,
  column: idSchema,
  at: v.optional(pointSchema),
});

const addPayloadSchema = v.object({ id: idSchema, label: labelSchema });

const cellOf = (data: MatrixData, action: DraftAction): { readonly row: string; readonly column: string } | null => {
  const key = targetSegments(action, 'cell');
  const cell = key === null ? null : splitCellKey(key);
  if (cell === null || findRow(data, cell.row) === undefined || findColumn(data, cell.column) === undefined)
    return null;
  return cell;
};

const setMark = (m: MatrixMessages, data: MatrixData, action: DraftAction): Step => {
  const title = m.setMarkTitle;
  const cell = cellOf(data, action);
  if (cell === null) return { stale: 'target-missing', title };
  const payload = v.safeParse(setMarkPayloadSchema, action.payload);
  if (!payload.success || data.marks.length === 0) return { stale: 'constraint-violated', title };
  const mark = payload.output.mark;
  const found = findMark(data, mark);
  if (mark !== null && found === undefined) return { stale: 'constraint-violated', title };
  const existing = findCell(data, cell.row, cell.column);
  const next: MatrixCell = {
    ...(existing ?? {
      row: cell.row,
      column: cell.column,
      value: null,
      title: null,
      text: null,
      tone: null,
      emphasis: false,
      gap: false,
    }),
    mark,
    changed: true,
  };
  const cells =
    existing === undefined
      ? [...data.cells, next]
      : data.cells.map((candidate) => (candidate === existing ? next : candidate));
  const rowLabel = findRow(data, cell.row)?.label ?? cell.row;
  const columnLabel = findColumn(data, cell.column)?.label ?? cell.column;
  return {
    data: { ...data, cells },
    title,
    summary: m.setMarkSummary(rowLabel, columnLabel, found?.label ?? m.noMark),
    tone: 'update',
  };
};

const moveItem = (m: MatrixMessages, data: MatrixData, action: DraftAction): Step => {
  const title = m.moveItemTitle;
  const id = targetSegments(action, 'item');
  const item = id === null ? undefined : findItem(data, id);
  if (item === undefined) return { stale: 'target-missing', title };
  const payload = v.safeParse(movePayloadSchema, action.payload);
  if (!payload.success) return { stale: 'constraint-violated', title };
  const { row, column, at } = payload.output;
  const toRow = findRow(data, row);
  const toColumn = findColumn(data, column);
  if (toRow === undefined || toColumn === undefined) return { stale: 'constraint-violated', title };
  if (data.itemMode === 'packed' && at !== undefined) return { stale: 'constraint-violated', title };
  const moved: MatrixItem = {
    ...item,
    row,
    column,
    at: data.itemMode === 'placed' ? (at ?? item.at) : null,
    change: item.change ?? 'moved',
  };
  // A packed item joins the end of its new cell; a placed one keeps its place in the list.
  const items =
    data.itemMode === 'packed' && (item.row !== row || item.column !== column)
      ? [...data.items.filter((candidate) => candidate !== item), moved]
      : data.items.map((candidate) => (candidate === item ? moved : candidate));
  return {
    data: { ...data, items },
    title,
    summary: m.moveItemSummary(item.code ?? item.label, toRow.label, toColumn.label),
    tone: 'move',
  };
};

const addItem = (m: MatrixMessages, data: MatrixData, action: DraftAction): Step => {
  const title = m.addItemTitle;
  const cell = cellOf(data, action);
  if (cell === null) return { stale: 'target-missing', title };
  const payload = v.safeParse(addPayloadSchema, action.payload);
  if (!payload.success || findItem(data, payload.output.id) !== undefined)
    return { stale: 'constraint-violated', title };
  const mode = data.itemMode ?? 'packed';
  const item: MatrixItem = {
    id: payload.output.id,
    label: payload.output.label,
    code: null,
    row: cell.row,
    column: cell.column,
    at: mode === 'placed' ? { x: 0.5, y: 0.5 } : null,
    tone: null,
    emphasis: false,
    description: null,
    tags: [],
    change: 'added',
  };
  const rowLabel = findRow(data, cell.row)?.label ?? cell.row;
  const columnLabel = findColumn(data, cell.column)?.label ?? cell.column;
  return {
    data: { ...data, items: [...data.items, item], itemMode: mode },
    title,
    summary: m.addItemSummary(item.label, rowLabel, columnLabel),
    tone: 'create',
  };
};

const STEPS: Readonly<Record<string, (m: MatrixMessages, data: MatrixData, action: DraftAction) => Step>> = {
  [SET_MARK]: setMark,
  [MOVE_ITEM]: moveItem,
  [ADD_ITEM]: addItem,
};

export const applyMatrixElementAction = (
  m: MatrixMessages,
  data: MatrixData,
  action: DraftAction,
): ElementActionStep<MatrixData> | null => STEPS[action.type]?.(m, data, action) ?? null;

export const reduceMatrixActions = (
  m: MatrixMessages,
  data: MatrixData,
  actions: readonly DraftAction[],
): { readonly data: MatrixData; readonly results: readonly ElementActionResult[] } =>
  replayElementActions(data, actions, (matrix, action) => applyMatrixElementAction(m, matrix, action));
