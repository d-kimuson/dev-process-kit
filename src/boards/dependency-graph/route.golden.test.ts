import { describe, expect, it } from 'vitest';

import type { LayoutPoint, LayoutResult, PlacedNode } from '../../lib/layout/layered';

import { MODULE_SIZE } from './model';
import { withDependencyRoutes } from './route';

/**
 * The drawn polyline of every edge is pinned as a golden: the router is being
 * pulled into `src/lib/layout`, and a shared simplify or search must not move
 * a single point.
 */

type Edge = { readonly id: string; readonly from: string; readonly to: string };

const node = (id: string, column: number, row: number): PlacedNode => ({
  id,
  x: 48 + column * (MODULE_SIZE.width + 132),
  y: 48 + row * (MODULE_SIZE.height + 60),
  ...MODULE_SIZE,
  layer: column,
  order: row,
});

const placementOf = (nodes: readonly PlacedNode[], edges: readonly Edge[]): LayoutResult => ({
  width: 2000,
  height: 1200,
  nodes,
  routes: edges.map((edge) => ({ id: edge.id, points: [] })),
});

const drawn = (nodes: readonly PlacedNode[], edges: readonly Edge[]): Record<string, readonly LayoutPoint[]> => {
  const routed = withDependencyRoutes(placementOf(nodes, edges), edges);
  return Object.fromEntries(routed.routes.map((route) => [route.id, route.points]));
};

describe('dependency graph route golden', () => {
  it('pins a fan-out with a mutual pair, a skipped rank and a self dependency', () => {
    const nodes = [
      node('app', 0, 1),
      node('core', 1, 0),
      node('store', 1, 1),
      node('http', 1, 2),
      node('util', 2, 0),
      node('ops', 2, 2),
    ];
    const edges: readonly Edge[] = [
      { id: 'app-core', from: 'app', to: 'core' },
      { id: 'app-store', from: 'app', to: 'store' },
      { id: 'app-http', from: 'app', to: 'http' },
      { id: 'core-app', from: 'core', to: 'app' },
      { id: 'core-util', from: 'core', to: 'util' },
      { id: 'store-util', from: 'store', to: 'util' },
      { id: 'util-ops', from: 'util', to: 'ops' },
      { id: 'ops-app', from: 'ops', to: 'app' },
      { id: 'app-app', from: 'app', to: 'app' },
    ];
    expect(drawn(nodes, edges)).toMatchSnapshot();
  });

  it('pins three dependencies into one module and a module dragged out of its rank', () => {
    const nodes = [
      node('a', 0, 0),
      node('b', 0, 1),
      node('c', 0, 2),
      { ...node('hub', 1, 1), x: 331, y: 297 },
      node('d', 2, 1),
    ];
    const edges: readonly Edge[] = [
      { id: 'a-hub', from: 'a', to: 'hub' },
      { id: 'b-hub', from: 'b', to: 'hub' },
      { id: 'c-hub', from: 'c', to: 'hub' },
      { id: 'hub-d', from: 'hub', to: 'd' },
      { id: 'd-a', from: 'd', to: 'a' },
      { id: 'b-d', from: 'b', to: 'd' },
    ];
    expect(drawn(nodes, edges)).toMatchSnapshot();
  });
});
