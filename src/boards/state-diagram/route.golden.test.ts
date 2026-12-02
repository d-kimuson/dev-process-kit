import { describe, expect, it } from 'vitest';

import type { LayoutPoint, LayoutResult, PlacedNode } from '../../lib/layout/layered';

import { STATE_NODE_SIZE } from './model';
import { stateLabelPoint, withStateRoutes, type StateRouteEdge } from './route';

/**
 * The drawn polyline and label point of every transition is pinned as a
 * golden: the router is being pulled into `src/lib/layout`, and a shared
 * simplify or search must not move a single point.
 */

const node = (id: string, x: number, y: number): PlacedNode => ({ id, x, y, ...STATE_NODE_SIZE, layer: 0, order: 0 });

const edge = (id: string, from: string, to: string, title = id): StateRouteEdge => ({ id, from, to, title });

type Drawn = { readonly routes: Record<string, readonly LayoutPoint[]>; readonly labels: Record<string, LayoutPoint> };

const drawn = (nodes: readonly PlacedNode[], edges: readonly StateRouteEdge[]): Drawn => {
  const layout: LayoutResult = withStateRoutes(
    { width: 1600, height: 900, nodes, routes: edges.map(({ id }) => ({ id, points: [] })) },
    edges,
  );
  return {
    routes: Object.fromEntries(layout.routes.map((route) => [route.id, route.points])),
    labels: Object.fromEntries(
      edges.flatMap(({ id }) => {
        const point = stateLabelPoint(layout, id);
        return point === null ? [] : [[id, point] as const];
      }),
    ),
  };
};

describe('state diagram route golden', () => {
  it('pins a row of transitions with both directions, self loops and a skip', () => {
    const nodes = [node('idle', 72, 120), node('loading', 420, 120), node('done', 768, 120)];
    const edges = [
      edge('start', 'idle', 'loading', '送信する'),
      edge('fail', 'loading', 'idle', '失敗'),
      edge('finish', 'loading', 'done', '完了'),
      edge('retry', 'loading', 'loading', '再試行'),
      edge('back', 'done', 'idle', 'やり直す'),
    ];
    expect(drawn(nodes, edges)).toMatchSnapshot();
  });

  it('pins a grid whose middle state stands between two ends, with short jogs', () => {
    const nodes = [
      node('a', 72, 72),
      node('b', 420, 96),
      node('c', 420, 260),
      node('d', 72, 300),
      node('wall', 768, 168),
      node('e', 1116, 168),
    ];
    const edges = [
      edge('ab', 'a', 'b'),
      edge('ac', 'a', 'c'),
      edge('db', 'd', 'b'),
      edge('dc', 'd', 'c'),
      edge('ca', 'c', 'a'),
      edge('skip', 'a', 'e', '迂回'),
      edge('wall-e', 'wall', 'e'),
      edge('loop', 'wall', 'wall', '待機'),
    ];
    expect(drawn(nodes, edges)).toMatchSnapshot();
  });
});
