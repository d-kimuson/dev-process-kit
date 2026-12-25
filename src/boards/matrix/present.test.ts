import { describe, expect, it } from 'vitest';

import { matrixMessages } from './messages';
import { parseMatrixData } from './model';
import {
  cellAccessibleName,
  itemAccessibleName,
  moveNav,
  presentLegend,
  presentMatrix,
  type MatrixSource,
} from './present';

const m = matrixMessages('ja');

const risk = parseMatrixData({
  rowAxis: { label: '発生確率', low: 'まれ', high: 'ほぼ確実' },
  columnAxis: { label: '影響度', low: '軽微', high: '重大' },
  rows: [
    { id: 'p4', label: '高い', value: 4 },
    { id: 'p1', label: 'まれ', value: 1 },
  ],
  columns: [
    { id: 'i1', label: '軽微', value: 1 },
    { id: 'i5', label: '重大', value: 5 },
  ],
  score: {
    rule: 'product',
    bands: [
      { min: 1, tone: 'green' },
      { min: 5, tone: 'amber' },
      { min: 15, tone: 'danger' },
    ],
  },
  items: [{ id: 'r3', code: 'R3', label: '決済代行の障害', row: 'p4', column: 'i5', tags: ['外部'] }],
});

const access = parseMatrixData({
  groups: [{ id: 'tasks', label: 'プロジェクトデータ' }],
  rows: [{ id: 'read', label: '閲覧', group: 'tasks' }],
  columns: [
    { id: 'member', label: '一般メンバー' },
    { id: 'vendor', label: '外部サポート' },
  ],
  marks: [
    { id: 'allow', label: '許可', glyph: 'dot', tone: 'green' },
    { id: 'excess', label: '過剰', glyph: 'double-ring', tone: 'danger' },
  ],
  cells: [{ row: 'read', column: 'vendor', mark: 'excess', emphasis: true }],
});

const source = (overrides: Partial<MatrixSource> = {}): MatrixSource => ({
  data: risk,
  m,
  selection: null,
  tagMatch: null,
  focus: null,
  dragging: null,
  dropCell: null,
  markMenu: null,
  commentRef: (kind, id) => `element:board/${kind}/${encodeURIComponent(id)}`,
  questionsOf: () => null,
  ...overrides,
});

describe('presentMatrix', () => {
  it('tints a cell by the band its score reaches and puts the tab stop on the first cell', () => {
    const view = presentMatrix(source());
    const [first, second] = view.sections[0]?.rows[0]?.cells ?? [];
    expect(first).toMatchObject({ score: 4, tone: 'green', tabIndex: 0 });
    expect(second).toMatchObject({ score: 20, tone: 'danger', tabIndex: -1 });
    expect(second?.items.map((item) => item.id)).toEqual(['r3']);
  });

  it('reads the row axis from high to low, as the rows are listed top to bottom', () => {
    expect(presentMatrix(source()).rowAxis).toEqual({ label: '発生確率', range: 'ほぼ確実 → まれ' });
  });

  it('dims the items a tag filter leaves out, keeping the axes', () => {
    const view = presentMatrix(source({ tagMatch: (tags) => tags.includes('社内') }));
    expect(view.sections[0]?.rows[0]?.cells[1]?.items[0]?.dimmed).toBe(true);
    expect(view.columns).toHaveLength(2);
  });

  it('groups rows under their group header', () => {
    const view = presentMatrix(source({ data: access }));
    expect(view.sections.map((section) => section.group?.label)).toEqual(['プロジェクトデータ']);
  });
});

describe('accessible names', () => {
  it('names an item with its axis values and score', () => {
    const item = risk.items[0];
    if (item === undefined) throw new Error('no item');
    expect(itemAccessibleName(risk, m, item)).toBe('R3 決済代行の障害: 発生確率 4, 影響度 5, スコア 20');
  });

  it('names a mark cell by its mark, an unmarked one as none', () => {
    expect(cellAccessibleName(access, m, 'read', 'vendor')).toBe('閲覧, 外部サポート: 過剰, 注目');
    expect(cellAccessibleName(access, m, 'read', 'member')).toBe('閲覧, 一般メンバー: なし');
  });
});

describe('moveNav', () => {
  it('moves across heads and cells, skipping the empty corner', () => {
    expect(moveNav(risk, 'cell:p4:i1', 'right')).toBe('cell:p4:i5');
    expect(moveNav(risk, 'cell:p4:i1', 'up')).toBe('column:i1');
    expect(moveNav(risk, 'cell:p4:i1', 'left')).toBe('row:p4');
    expect(moveNav(risk, 'row:p4', 'up')).toBe('row:p4');
    expect(moveNav(risk, 'cell:p4:i1', 'last')).toBe('cell:p1:i5');
    expect(moveNav(risk, 'cell:p1:i5', 'home')).toBe('row:p1');
  });
});

describe('presentLegend', () => {
  it('lists the bands with their ranges', () => {
    expect(presentLegend(risk, m)?.bands.map((band) => band.range)).toEqual(['1–4', '5–14', '15 以上']);
  });

  it('shows the highlight only when a cell uses it, and the blank mark as none', () => {
    expect(presentLegend(access, m)).toMatchObject({ emphasis: true, gap: false, unmarked: 'なし' });
  });
});
