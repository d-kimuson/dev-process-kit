import { describe, expect, it } from 'vitest';

import type { Box } from '../../lib/layout/box';

import { erDiagramMessages } from './messages';
import { parseErData, type ErData } from './model';
import {
  concealedRelations,
  editorVerdict,
  presentCanvas,
  presentControls,
  presentRelationDetail,
  presentTableDetail,
  statusSymbol,
  type ErCanvasSource,
} from './present';

const m = erDiagramMessages('en');

const dataOf = (input: unknown): ErData => parseErData(input);

const schema = (): ErData =>
  dataOf({
    after: {
      tables: [
        {
          id: 'users',
          name: 'Users',
          boundedContext: 'identity',
          aggregate: 'account',
          fields: [
            { id: 'id', type: 'uuid', key: 'PK' },
            { id: 'email', type: 'text', nullable: true },
          ],
        },
        {
          id: 'orders',
          name: 'Orders',
          boundedContext: 'sales',
          aggregate: 'order',
          fields: [
            { id: 'id', type: 'uuid', key: 'PK' },
            { id: 'user_id', type: 'uuid', key: 'FK', ref: 'users.id' },
          ],
        },
      ],
    },
  });

const boxes: Record<string, Box> = {
  users: { x: 0, y: 0, width: 280, height: 120 },
  orders: { x: 400, y: 0, width: 280, height: 120 },
};

const canvasInput = (data: ErData): ErCanvasSource => ({
  data,
  m,
  highlight: { tables: new Set(), edges: new Set(), columns: new Set() },
  bcFilter: null,
  concealed: new Set(),
  groupByBoundedContext: true,
  groupByAggregate: true,
  placed: (id) => boxes[id],
  routes: new Map([
    [
      'orders:orders.user_id>users.id',
      [
        { x: 280, y: 60 },
        { x: 400, y: 60 },
      ],
    ],
  ]),
  paths: new Map([['orders:orders.user_id>users.id', 'M280,60L400,60']]),
  labels: new Map(),
  isDraggingTable: () => false,
  isDraggingGroup: () => false,
  nodeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
  edgeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
  query: '',
  editor: null,
  recordable: true,
  width: 800,
  height: 400,
  commentRef: (kind, id) => `element:/er/${kind}/${id}`,
  questionsOf: (item) => item.questions?.trim() ?? null,
});

const canvas = (overrides: Partial<Parameters<typeof presentCanvas>[0]> = {}) =>
  presentCanvas({ ...canvasInput(schema()), ...overrides });

describe('er-diagram presentation', () => {
  it('shows the diff symbol of each status', () => {
    expect(statusSymbol('added')).toBe('+');
    expect(statusSymbol('removed')).toBe('−');
    expect(statusSymbol('changed')).toBe('~');
    expect(statusSymbol('same')).toBe('');
  });

  it('marks a selected table, its lit fields and its relation', () => {
    const relation = schema().edges[0]!;
    const view = canvas({
      nodeState: (id) => ({ selected: id === 'users', related: false, dimmed: false, depth: null }),
      highlight: {
        tables: new Set(['users']),
        edges: new Set([relation.id]),
        columns: new Set(['users.id']),
      },
      routes: new Map([
        [
          relation.id,
          [
            { x: 280, y: 60 },
            { x: 400, y: 60 },
          ],
        ],
      ]),
      paths: new Map([[relation.id, 'M280,60L400,60']]),
    });
    const users = view.tables.find((table) => table.id === 'users');
    expect(users?.className).toContain('is-selected');
    expect(users?.className).toContain('is-lit');
    expect(users?.selected).toBe(true);
    const id = users?.fields.find((field) => field.id === 'id');
    expect(id?.className).toContain('is-lit');
    expect(id?.icon).toBe('primary');
    expect(id?.keys).toEqual([]);
    const email = users?.fields.find((field) => field.id === 'email');
    expect(email?.icon).toBe('nullable');
    expect(view.relations[0]?.className).toContain('is-lit');
  });

  it('dims what a bounded-context filter leaves out', () => {
    const view = canvas({ bcFilter: { active: ['BC:identity'], match: 'all' } });
    expect(view.tables.find((table) => table.id === 'users')?.className).not.toContain('is-bc-dimmed');
    expect(view.tables.find((table) => table.id === 'orders')?.className).toContain('is-bc-dimmed');
    expect(view.relations[0]?.className).toContain('is-bc-dimmed');
    expect(view.frames.find((frame) => frame.label === 'sales')?.className).toContain('is-bc-dimmed');
  });

  it('orders lit relations last so the hovered line keeps the pointer', () => {
    const data = dataOf({
      after: {
        tables: [
          { id: 'a', name: 'A', fields: [{ id: 'id', type: 'uuid', key: 'PK' }] },
          {
            id: 'b',
            name: 'B',
            fields: [
              { id: 'id', type: 'uuid', key: 'PK' },
              { id: 'a_id', type: 'uuid', ref: 'a.id' },
            ],
          },
          {
            id: 'c',
            name: 'C',
            fields: [
              { id: 'id', type: 'uuid', key: 'PK' },
              { id: 'a_id', type: 'uuid', ref: 'a.id' },
            ],
          },
        ],
      },
    });
    const [first, second] = data.edges;
    expect(second).toBeDefined();
    const view = presentCanvas({
      ...canvasInput(data),
      highlight: { tables: new Set(), edges: new Set([first!.id]), columns: new Set() },
      routes: new Map(),
      paths: new Map(),
    });
    expect(view.relations.map((relation) => relation.id)).toEqual([second!.id, first!.id]);
  });

  it('conceals the relations that leave their frame, and only those', () => {
    const data = schema();
    const scope = concealedRelations('bounded-context', data.nodes, data.edges);
    expect([...scope]).toEqual([data.edges[0]!.id]);
    expect(concealedRelations('all', data.nodes, data.edges).size).toBe(0);
  });

  it('conceals nothing by a frame the diagram draws none of', () => {
    const done = schema();
    const ungrouped = dataOf({
      after: {
        tables: [
          { id: 'users', name: 'Users', fields: [{ id: 'id', type: 'uuid', key: 'PK' }] },
          {
            id: 'orders',
            name: 'Orders',
            fields: [
              { id: 'id', type: 'uuid', key: 'PK' },
              { id: 'user_id', type: 'uuid', key: 'FK', ref: 'users.id' },
            ],
          },
        ],
      },
    });
    expect(ungrouped.edges).toHaveLength(1);
    expect(concealedRelations('bounded-context', ungrouped.nodes, ungrouped.edges).size).toBe(0);
    expect(concealedRelations('aggregate', ungrouped.nodes, ungrouped.edges).size).toBe(0);
    // One frame is enough for the other relations to leave it.
    expect(concealedRelations('aggregate', done.nodes, done.edges).size).toBe(1);
  });

  it('marks the pressed scope and grouping options', () => {
    const view = presentControls(m, {
      relationScope: 'aggregate',
      groupByBoundedContext: false,
      groupByAggregate: true,
    });
    expect(view.scopes.filter((scope) => scope.pressed).map((scope) => scope.value)).toEqual(['aggregate']);
    expect(view.groupings.filter((option) => option.pressed).map((option) => option.label)).toEqual([m.aggregateLabel]);
  });

  it('keeps save disabled for a relation column and reports the relations a delete carries', () => {
    const data = schema();
    const orders = data.nodes[1]!;
    const spec = presentTableDetail({
      table: orders,
      items: data,
      recordable: true,
      returnTo: null,
      editor: {
        kind: 'edit',
        table: 'orders',
        field: 'user_id',
        type: 'uuid',
        nullable: false,
        description: '',
        failed: false,
      },
      m,
      comment: 'ref',
    });
    expect(spec.key).toBe('edit:orders:user_id');
    expect(spec.title).toBe('orders.user_id');
    expect(spec.view.kind).toBe('column');
    if (spec.view.kind !== 'column') return;
    expect(spec.view.deleteRelations).toBe(1);
    expect(editorVerdict(spec.view.editor, orders).ready).toBe(false);
  });

  it('offers a fresh cardinality editor for a relation', () => {
    const data = schema();
    const relation = data.edges[0]!;
    const spec = presentRelationDetail({ relation, cardinality: null, recordable: true, m, comment: 'ref' });
    expect(spec.title).toBe(`${relation.from} → ${relation.to}`);
    expect(spec.view.kind).toBe('relation');
    if (spec.view.kind !== 'relation') return;
    expect(spec.view.cardinality?.cardinality).toBe('1:0..N');
  });
});
