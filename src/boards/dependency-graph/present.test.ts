import { describe, expect, it } from 'vitest';

import type { LayoutResult } from '../../lib/layout/layered';

import { dependencyGraphMessages } from './messages';
import { parseDependencyData, type DependencyData } from './model';
import {
  presentCanvas,
  presentCommentLabel,
  presentDetail,
  presentDrawn,
  presentLegend,
  presentToolbar,
  type DependencySource,
} from './present';

const m = dependencyGraphMessages('en');

const data = (): DependencyData =>
  parseDependencyData({
    modules: [
      { id: 'core', name: 'core', path: 'src/core', layer: 'core' },
      { id: 'ui', name: 'ui', path: 'src/ui', layer: 'ui', description: 'Components' },
    ],
    dependencies: [
      { id: 'ui-core', from: 'ui', to: 'core', contract: 'ViewElement' },
      { id: 'core-ui', from: 'core', to: 'ui' },
    ],
  });

const layout = { nodes: [], routes: [], width: 400, height: 300 } as unknown as LayoutResult;

const routeOf = (id: string) =>
  id === 'ui-core'
    ? [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ]
    : [
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ];

const source = (overrides: Partial<DependencySource> = {}): DependencySource => {
  const items = data();
  return {
    data: items,
    visible: items,
    membership: new Map([['core', 1]]),
    outgoing: { nodes: new Map([['core', 1]]), edges: new Set(['ui-core']) },
    incoming: { nodes: new Map<string, number>(), edges: new Set<string>() },
    selection: null,
    drawn: presentDrawn({ links: items.edges, routeOf, dragging: false, cache: null, radius: 8 }).drawn,
    routeOf,
    placed: (id) => ({ x: id === 'ui' ? 200 : 0, y: 0 }),
    nodeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
    edgeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
    isDragging: () => false,
    isCycleEdge: (link) => link.id === 'core-ui',
    commentRef: (kind, id) => `element:/dep/${kind}/${id}`,
    questionsOf: (item) => item.questions ?? null,
    m,
    layout,
    ...overrides,
  };
};

describe('dependency-graph presentation', () => {
  it('marks the pressed direction and disables the cycle toggle when there is none', () => {
    const view = presentToolbar(m, { direction: 'incoming', transitive: true, cyclesOnly: false, cycles: 0 });
    expect(view.directions.filter((direction) => direction.pressed).map((direction) => direction.id)).toEqual([
      'incoming',
    ]);
    expect(view.transitive.pressed).toBe(true);
    expect(view.cycles.disabled).toBe(true);
    expect(view.cycles.label).toBe(m.cyclesCount(0));
    expect(view.cycles.ariaLabel).toBe(m.cyclesToggleLabel(0));
    expect(
      presentToolbar(m, { direction: 'both', transitive: false, cyclesOnly: true, cycles: 2 }).cycles.disabled,
    ).toBe(false);
  });

  it('labels the legend', () => {
    expect(presentLegend(m)).toEqual({
      direction: m.legendDirection,
      outgoing: m.legendOutgoing,
      incoming: m.legendIncoming,
      cycle: m.legendCycle,
    });
  });

  it('paints the plain edges first and the highlighted one last', () => {
    const view = presentCanvas(source());
    expect(view.edges.map((edge) => edge.id)).toEqual(['core-ui', 'ui-core']);
    expect(view.edges[0]?.className).toContain('is-cycle');
    expect(view.edges[1]?.className).toContain('is-outgoing');
    expect(view.edges[1]?.className).toContain('is-flowing');
  });

  it('marks a cyclic module and the modules a selection reaches', () => {
    const view = presentCanvas(source());
    const core = view.nodes.find((node) => node.id === 'core');
    expect(core?.className).toContain('is-cyclic');
    expect(core?.className).toContain('is-dependency');
    expect(core?.ariaLabel).toBe(m.cyclicSuffix('core'));
    expect(core?.cycleBadge).toBe(m.cycleBadge);
    expect(view.nodes.find((node) => node.id === 'ui')?.className).not.toContain('is-cyclic');
  });

  it('keeps the signed routes in the drawn path set and reuses its cache', () => {
    const items = data();
    const first = presentDrawn({ links: items.edges, routeOf, dragging: false, cache: null, radius: 8 });
    expect(first.cache).not.toBeNull();
    expect(first.drawn.get('ui-core')?.d).toMatch(/^M0 0/);
    const second = presentDrawn({ links: items.edges, routeOf, dragging: false, cache: first.cache, radius: 8 });
    expect(second.cache).toBe(first.cache);
    const dragged = presentDrawn({ links: items.edges, routeOf, dragging: true, cache: first.cache, radius: 8 });
    expect(dragged.cache).toBeNull();
  });

  it('describes a module and a link', () => {
    const items = data();
    expect(presentDetail(items, { kind: 'node', id: 'ui' }, m)).toEqual({
      kind: m.node,
      name: 'ui',
      fields: [
        { label: m.detailPath, value: 'src/ui' },
        { label: m.detailLayer, value: 'ui' },
        { label: m.detailDescription, value: 'Components' },
      ],
    });
    expect(presentDetail(items, { kind: 'edge', id: 'ui-core' }, m)).toEqual({
      kind: m.edge,
      name: m.edgeLabel('ui', 'core'),
      fields: [
        { label: m.detailFrom, value: 'ui' },
        { label: m.detailTo, value: 'core' },
        { label: m.detailContract, value: 'ViewElement' },
        { label: m.detailDescription, value: null },
      ],
    });
    expect(presentCommentLabel(items, 'core')).toBe('core');
    expect(presentCommentLabel(items, 'missing')).toBe('missing');
  });
});
