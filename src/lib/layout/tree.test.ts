import { describe, expect, it } from 'vitest';

import type { LayoutPoint, PlacedNode } from './layered';

import { layoutTree, routeTree, treeLinkRouteId, type TreeNodeSpec } from './tree';

const node = (id: string, parent: string | null, width = 100, height = 36): TreeNodeSpec => ({
  id,
  parent,
  width,
  height,
});

const SPECS: readonly TreeNodeSpec[] = [
  node('root', null, 160),
  node('a', 'root'),
  node('a1', 'a'),
  node('a2', 'a'),
  node('a3', 'a'),
  node('b', 'root'),
  node('c', 'root'),
  node('c1', 'c', 140),
];

const OPTIONS = { levelGap: 48, siblingGap: 24, padding: 40 } as const;
const ROUTE = { childStub: 24, padding: 40 } as const;

const overlapping = (a: PlacedNode, b: PlacedNode): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const byId = (nodes: readonly PlacedNode[]) => new Map(nodes.map((item) => [item.id, item] as const));

const isOrthogonal = (points: readonly LayoutPoint[]): boolean =>
  points.every((point, index) => {
    const before = points[index - 1];
    return before === undefined || before.x === point.x || before.y === point.y;
  });

describe('layoutTree', () => {
  describe.each(['down', 'right'] as const)('%s', (direction) => {
    const layout = layoutTree(SPECS, [], { ...OPTIONS, direction }, { ...ROUTE, direction });
    const placed = byId(layout.nodes);
    const across = (id: string) => (direction === 'down' ? placed.get(id)!.x : placed.get(id)!.y);
    const along = (id: string) => (direction === 'down' ? placed.get(id)!.y : placed.get(id)!.x);

    it('keeps siblings in their authored order', () => {
      expect(across('a')).toBeLessThan(across('b'));
      expect(across('b')).toBeLessThan(across('c'));
      expect(across('a1')).toBeLessThan(across('a2'));
      expect(across('a2')).toBeLessThan(across('a3'));
    });

    it('never lets two nodes overlap', () => {
      const pairs = layout.nodes.flatMap((a) =>
        layout.nodes.filter((b) => a !== b && overlapping(a, b)).map((b) => `${a.id}/${b.id}`),
      );
      expect(pairs).toEqual([]);
    });

    it('puts every depth on one band, in depth order', () => {
      expect(layout.levels.map((level) => level.depth)).toEqual([0, 1, 2]);
      expect(along('a')).toBe(along('b'));
      expect(along('a1')).toBe(along('c1'));
      expect(along('root')).toBeLessThan(along('a'));
      expect(along('a')).toBeLessThan(along('a1'));
      expect(layout.levels[1]!.start - layout.levels[0]!.end).toBe(OPTIONS.levelGap);
    });

    it('centres a parent over its first and last child', () => {
      const centre = (id: string) =>
        across(id) + (direction === 'down' ? placed.get(id)!.width : placed.get(id)!.height) / 2;
      expect(centre('a')).toBeCloseTo((centre('a1') + centre('a3')) / 2);
      expect(centre('root')).toBeCloseTo((centre('a') + centre('c')) / 2);
    });

    it('draws one orthogonal bus route per child, from its parent into the child', () => {
      expect(layout.routes.map((route) => route.id).sort()).toEqual(['a', 'a1', 'a2', 'a3', 'b', 'c', 'c1']);
      for (const route of layout.routes) {
        expect(isOrthogonal(route.points)).toBe(true);
        const child = placed.get(route.id)!;
        const entry =
          direction === 'down'
            ? { x: child.x + child.width / 2, y: child.y }
            : { x: child.x, y: child.y + child.height / 2 };
        expect(route.points.at(-1)).toEqual(entry);
      }
      // Siblings share one trunk.
      const trunkOf = (id: string) => {
        const points = layout.routes.find((route) => route.id === id)!.points;
        return direction === 'down' ? points[1]!.y : points[1]!.x;
      };
      expect(trunkOf('a1')).toBe(trunkOf('a3'));
    });

    it('fits the drawing and its padding', () => {
      for (const item of layout.nodes) {
        expect(item.x + item.width).toBeLessThanOrEqual(layout.width - OPTIONS.padding);
        expect(item.y + item.height).toBeLessThanOrEqual(layout.height - OPTIONS.padding);
        expect(Math.min(item.x, item.y)).toBeGreaterThanOrEqual(OPTIONS.padding);
      }
    });
  });

  it('keeps the header room before the first node across the bands', () => {
    const layout = layoutTree(
      SPECS,
      [],
      { ...OPTIONS, direction: 'right', headerSpace: 30 },
      { ...ROUTE, direction: 'right' },
    );
    expect(Math.min(...layout.nodes.map((item) => item.y))).toBe(OPTIONS.padding + 30);
  });

  it('packs a narrow subtree under a wide one without overlapping cousins', () => {
    const specs = [
      node('r', null),
      node('x', 'r'),
      ...['x1', 'x2', 'x3', 'x4'].map((id) => node(id, 'x')),
      node('y', 'r'),
      node('y1', 'y'),
    ];
    const layout = layoutTree(specs, [], { ...OPTIONS, direction: 'down' }, { ...ROUTE, direction: 'down' });
    const placed = byId(layout.nodes);
    expect(placed.get('y1')!.x).toBeGreaterThanOrEqual(placed.get('x4')!.x + 100 + OPTIONS.siblingGap);
  });

  it('routes a cross link around the cards in between', () => {
    const layout = layoutTree(
      SPECS,
      [{ id: 'dup', from: 'a3', to: 'c1' }],
      { ...OPTIONS, direction: 'down' },
      { ...ROUTE, direction: 'down' },
    );
    const route = layout.routes.find((item) => item.id === treeLinkRouteId('dup'))!;
    expect(isOrthogonal(route.points)).toBe(true);
    const between = layout.nodes.filter((item) => item.id !== 'a3' && item.id !== 'c1');
    for (let index = 1; index < route.points.length; index++) {
      const a = route.points[index - 1]!;
      const b = route.points[index]!;
      for (const box of between) {
        const inside =
          Math.max(a.x, b.x) > box.x + 0.5 &&
          Math.min(a.x, b.x) < box.x + box.width - 0.5 &&
          Math.max(a.y, b.y) > box.y + 0.5 &&
          Math.min(a.y, b.y) < box.y + box.height - 0.5;
        expect(inside).toBe(false);
      }
    }
  });

  it('reroutes buses from where a dragged node now is', () => {
    const layout = layoutTree(SPECS, [], { ...OPTIONS, direction: 'down' }, { ...ROUTE, direction: 'down' });
    const moved = layout.nodes.map((item) => (item.id === 'b' ? { ...item, x: item.x + 37 } : item));
    const rerouted = routeTree({ ...layout, nodes: moved }, SPECS, [], { ...ROUTE, direction: 'down' });
    const b = moved.find((item) => item.id === 'b')!;
    expect(rerouted.routes.find((route) => route.id === 'b')!.points.at(-1)).toEqual({
      x: b.x + b.width / 2,
      y: b.y,
    });
  });

  it('lays out nothing for no nodes', () => {
    expect(layoutTree([], [], { ...OPTIONS, direction: 'down' }, { ...ROUTE, direction: 'down' }).nodes).toEqual([]);
  });
});
