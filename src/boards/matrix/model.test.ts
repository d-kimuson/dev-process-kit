import { describe, expect, it } from 'vitest';

import type { DraftAction } from '../../core/types';

import { matrixMessages } from './messages';
import {
  ADD_ITEM,
  bandOf,
  findCell,
  findItem,
  MOVE_ITEM,
  parseMatrixData,
  reduceMatrixActions,
  scoredItems,
  scoreOf,
  SET_MARK,
} from './model';

const m = matrixMessages('en');

const risk = {
  rowAxis: { label: 'Likelihood' },
  columnAxis: { label: 'Impact' },
  rows: [
    { id: 'l5', label: 'Almost certain', value: 5 },
    { id: 'l1', label: 'Rare', value: 1 },
  ],
  columns: [
    { id: 'i1', label: 'Minor', value: 1 },
    { id: 'i5', label: 'Severe', value: 5 },
  ],
  score: {
    rule: 'product',
    bands: [
      { min: 1, tone: 'green' },
      { min: 5, tone: 'amber' },
      { min: 15, tone: 'danger' },
    ],
  },
  items: [
    { id: 'r1', code: 'R1', label: 'Vendor outage', row: 'l5', column: 'i5' },
    { id: 'r2', code: 'R2', label: 'Typo', row: 'l1', column: 'i1' },
    { id: 'r3', code: 'R3', label: 'Data loss', row: 'l1', column: 'i5' },
  ],
  aside: { heading: 'Top risks', minScore: 5 },
};

const access = {
  groups: [
    { id: 'records', label: 'Records' },
    { id: 'billing', label: 'Billing' },
  ],
  rows: [
    { id: 'read', label: 'Read', group: 'records' },
    { id: 'write', label: 'Write', group: 'records' },
    { id: 'confirm', label: 'Confirm', group: 'billing' },
  ],
  columns: [
    { id: 'staff', label: 'Staff' },
    { id: 'admin', label: 'Admin' },
  ],
  marks: [
    { id: 'allow', label: 'Allowed', glyph: 'dot', tone: 'green' },
    { id: 'own', label: 'Own only', glyph: 'ring' },
  ],
  cells: [{ row: 'read', column: 'staff', mark: 'own' }],
};

const action = (type: string, target: string, payload: unknown, id = 'a1'): DraftAction => ({
  id,
  type,
  target: { type: 'element', id: `board/${target}` },
  payload,
  createdAt: '2026-12-25T00:00:00.000Z',
});

describe('parseMatrixData', () => {
  it('reads a scored board: items are packed and scores come from the axis values', () => {
    const data = parseMatrixData(risk);
    expect(data.itemMode).toBe('packed');
    expect(scoreOf(data, 'l5', 'i5')).toBe(25);
    expect(bandOf(data.score, 25)?.tone).toBe('danger');
    expect(bandOf(data.score, 5)?.tone).toBe('amber');
    expect(bandOf(data.score, 0)).toBeNull();
  });

  it('lists the derived aside highest score first, at or above minScore', () => {
    const data = parseMatrixData(risk);
    expect(scoredItems(data, 5).map(({ item, score }) => [item.id, score])).toEqual([
      ['r1', 25],
      ['r3', 5],
    ]);
  });

  it.each([
    ['a duplicate row id', { ...risk, rows: [...risk.rows, { id: 'l5', label: 'Again', value: 3 }] }, 'rows[2].id'],
    ['a ":" in a column id', { rows: [{ id: 'a', label: 'A' }], columns: [{ id: 'x:y', label: 'X' }] }, 'columns.0.id'],
    [
      'a score without row values',
      { ...risk, rows: [{ id: 'l5', label: 'Almost certain' }, ...risk.rows.slice(1)] },
      'rows[0].value',
    ],
    ['a derived aside without a score', { ...risk, score: undefined }, 'aside.minScore'],
    [
      'items that mix "at" and none',
      { ...risk, items: [{ ...risk.items[0], at: { x: 0.5, y: 0.5 } }, risk.items[1]] },
      'items[1].at',
    ],
    ['an unknown item row', { ...risk, items: [{ id: 'x', label: 'X', row: 'nope', column: 'i1' }] }, 'items[0].row'],
    ['an unknown mark', { ...access, cells: [{ row: 'read', column: 'staff', mark: 'nope' }] }, 'cells[0].mark'],
    [
      'a second cell for one position',
      { ...access, cells: [...access.cells, { row: 'read', column: 'staff' }] },
      'cells[1]',
    ],
    [
      'rows of a group that are not contiguous',
      {
        ...access,
        rows: [access.rows[0], access.rows[2], { id: 'delete', label: 'Delete', group: 'records' }],
        cells: [],
      },
      'rows[2].group',
    ],
    ['a strict-schema stray key', { ...access, extra: true }, 'extra'],
  ])('rejects %s, naming the path', (_name, input, path) => {
    expect(() => parseMatrixData(input)).toThrow(path);
  });
});

describe('element actions', () => {
  it('sets a mark on a cell with or without an authored cell, and clears it with null', () => {
    const data = parseMatrixData(access);
    const { data: next, results } = reduceMatrixActions(m, data, [
      action(SET_MARK, 'cell/write:admin', { mark: 'allow' }, 'a1'),
      action(SET_MARK, 'cell/read:staff', { mark: null }, 'a2'),
    ]);
    expect(results.map((result) => result.stale ?? null)).toEqual([null, null]);
    expect(findCell(next, 'write', 'admin')).toMatchObject({ mark: 'allow', changed: true });
    expect(findCell(next, 'read', 'staff')).toMatchObject({ mark: null, changed: true });
  });

  it('marks a SET_MARK stale when the cell is gone or the mark is unknown', () => {
    const data = parseMatrixData(access);
    const { results } = reduceMatrixActions(m, data, [
      action(SET_MARK, 'cell/gone:admin', { mark: 'allow' }, 'a1'),
      action(SET_MARK, 'cell/read:admin', { mark: 'nope' }, 'a2'),
    ]);
    expect(results.map((result) => result.stale)).toEqual(['target-missing', 'constraint-violated']);
  });

  it('moves a packed item to the end of its new cell, marking it moved', () => {
    const data = parseMatrixData(risk);
    const { data: next } = reduceMatrixActions(m, data, [action(MOVE_ITEM, 'item/r2', { row: 'l5', column: 'i5' })]);
    expect(findItem(next, 'r2')).toMatchObject({ row: 'l5', column: 'i5', change: 'moved', at: null });
    expect(next.items.map((item) => item.id)).toEqual(['r1', 'r3', 'r2']);
  });

  it('rejects a move to an unknown cell, or with "at" on a packed board', () => {
    const data = parseMatrixData(risk);
    const { results } = reduceMatrixActions(m, data, [
      action(MOVE_ITEM, 'item/gone', { row: 'l5', column: 'i5' }, 'a1'),
      action(MOVE_ITEM, 'item/r1', { row: 'nope', column: 'i5' }, 'a2'),
      action(MOVE_ITEM, 'item/r1', { row: 'l1', column: 'i5', at: { x: 0.1, y: 0.2 } }, 'a3'),
    ]);
    expect(results.map((result) => result.stale)).toEqual([
      'target-missing',
      'constraint-violated',
      'constraint-violated',
    ]);
  });

  it('keeps a placed item at its new fraction of the cell', () => {
    const placed = parseMatrixData({
      rows: [{ id: 'hi', label: 'High' }],
      columns: [
        { id: 'lo', label: 'Low' },
        { id: 'hi', label: 'High' },
      ],
      items: [{ id: 'cfo', label: 'CFO', row: 'hi', column: 'lo', at: { x: 0.2, y: 0.8 } }],
    });
    const { data: next } = reduceMatrixActions(m, placed, [
      action(MOVE_ITEM, 'item/cfo', { row: 'hi', column: 'hi', at: { x: 0.6, y: 0.4 } }),
    ]);
    expect(findItem(next, 'cfo')).toMatchObject({ column: 'hi', at: { x: 0.6, y: 0.4 } });
  });

  it('adds an item to a cell, and rejects a duplicate id', () => {
    const data = parseMatrixData(risk);
    const { data: next, results } = reduceMatrixActions(m, data, [
      action(ADD_ITEM, 'cell/l1:i1', { id: 'r9', label: 'New risk' }, 'a1'),
      action(ADD_ITEM, 'cell/l1:i1', { id: 'r1', label: 'Again' }, 'a2'),
    ]);
    expect(results.map((result) => result.stale ?? null)).toEqual([null, 'constraint-violated']);
    expect(findItem(next, 'r9')).toMatchObject({ row: 'l1', column: 'i1', change: 'added' });
  });

  it('leaves another board type to its own reducer', () => {
    const data = parseMatrixData(risk);
    const { results } = reduceMatrixActions(m, data, [action('MOVE_CARD', 'item/r1', {})]);
    expect(results[0]?.stale).toBe('unsupported-action-type');
  });
});
