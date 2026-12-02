import { describe, expect, it } from 'vitest';

import { stateDiagramMessages } from './messages';
import { parseStateData, type StateDiagramData } from './model';
import { nameOf, presentCanvas, presentDetail, presentPaths, transitionTooltip, type StateSource } from './present';

const m = stateDiagramMessages('en');

const data = (): StateDiagramData =>
  parseStateData({
    states: [
      { id: 'pending', name: 'Pending', code: 'pending', kind: 'initial', position: { x: 0, y: 0 } },
      { id: 'paid', name: 'Paid', description: 'Awaiting shipment', position: { x: 300, y: 0 } },
      { id: 'cancelled', name: 'Cancelled', kind: 'terminal', position: { x: 0, y: 200 } },
    ],
    transitions: [
      { id: 'pending-paid', from: 'pending', to: 'paid', title: 'pay', effect: 'reserve stock' },
      { id: 'paid-cancelled', from: 'paid', to: 'cancelled', title: 'cancel', kind: 'exception', guard: 'not shipped' },
    ],
  });

const routeOf = (id: string) =>
  id === 'pending-paid'
    ? [
        { x: 100, y: 0 },
        { x: 300, y: 0 },
      ]
    : [
        { x: 300, y: 100 },
        { x: 100, y: 200 },
      ];

const source = (overrides: Partial<StateSource> = {}): StateSource => {
  const items = data();
  return {
    data: items,
    visible: items,
    paths: presentPaths({ edges: items.edges, routeOf, dragging: false, cache: null, radius: 8 }).paths,
    layout: null,
    routeOf,
    placed: (id) => ({ x: id === 'paid' ? 300 : 0, y: id === 'cancelled' ? 200 : 0 }),
    nodeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
    edgeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
    isDragging: () => false,
    commentRef: (kind, id) => `element:/state/${kind}/${id}`,
    questionsOf: (item) => item.questions ?? null,
    m,
    ...overrides,
  };
};

describe('state-diagram presentation', () => {
  it('names a state, falling back to the raw id', () => {
    expect(nameOf(data().nodes, 'paid')).toBe('Paid');
    expect(nameOf(data().nodes, 'gone')).toBe('gone');
  });

  it('shortens a tooltip to the guard and effect, else the title', () => {
    const items = data();
    expect(transitionTooltip(items.edges[0]!)).toBe('reserve stock');
    expect(transitionTooltip(items.edges[1]!)).toBe('not shipped');
    expect(transitionTooltip({ ...items.edges[0]!, effect: null })).toBe('pay');
  });

  it('marks an exception transition, its dashed line, and the selected state', () => {
    const view = presentCanvas(
      source({
        nodeState: (id) => ({ selected: id === 'paid', related: false, dimmed: false, depth: null }),
        edgeState: () => ({ selected: false, related: true, dimmed: false, depth: null }),
      }),
    );
    const exception = view.transitions.find((transition) => transition.id === 'paid-cancelled');
    expect(exception?.className).toContain('is-exception');
    expect(exception?.className).toContain('is-dashed');
    expect(exception?.className).toContain('is-flowing');
    expect(view.states.find((state) => state.id === 'paid')?.className).toContain('is-selected');
    expect(view.states.find((state) => state.id === 'paid')?.titleText).toBe('Awaiting shipment');
    expect(view.states.find((state) => state.id === 'pending')?.initial).toBe(true);
    expect(view.states.find((state) => state.id === 'cancelled')?.terminal).toBe(true);
  });

  it('places a label at its own point and caps its width to its text', () => {
    const view = presentCanvas(source());
    const label = view.labels.find((entry) => entry.id === 'pending-paid');
    expect(label?.x).toBe(200);
    expect(label?.y).toBe(0);
    expect(label?.maxWidth).toBeGreaterThan(0);
    expect(label?.title).toBe('pay');
  });

  it('reuses the jumped paths while the routes hold still, and draws them plain mid-drag', () => {
    const items = data();
    const first = presentPaths({ edges: items.edges, routeOf, dragging: false, cache: null, radius: 8 });
    expect(first.cache).not.toBeNull();
    expect(first.paths.get('pending-paid')).toMatch(/^M100 0/);
    const second = presentPaths({ edges: items.edges, routeOf, dragging: false, cache: first.cache, radius: 8 });
    expect(second.cache).toBe(first.cache);
    const dragged = presentPaths({ edges: items.edges, routeOf, dragging: true, cache: first.cache, radius: 8 });
    expect(dragged.cache).toBeNull();
  });

  it('describes a state and a transition', () => {
    const items = data();
    expect(presentDetail(items, { kind: 'node', id: 'pending' }, m)).toEqual({
      kind: m.node,
      name: 'Pending',
      fields: [
        { label: m.detailCode, value: 'pending' },
        { label: m.detailDescription, value: null },
      ],
    });
    expect(presentDetail(items, { kind: 'edge', id: 'paid-cancelled' }, m)).toEqual({
      kind: m.edge,
      name: 'cancel',
      fields: [
        { label: m.detailFrom, value: 'Paid' },
        { label: m.detailTo, value: 'Cancelled' },
        { label: m.detailGuard, value: 'not shipped' },
        { label: m.detailEffect, value: null },
      ],
    });
  });
});
