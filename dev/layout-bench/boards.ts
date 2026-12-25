/**
 * The board half of the layout bench: each fixture runs its board's own parse,
 * place and route pipeline and hands the geometry to `scoreLayout`.
 *
 * The placed figure is not the element's: every board here is placed with
 * `fixedLayout` at `padding: 0`, so the figure padding the element keeps is not
 * scored, and the state diagram is placed from its authored positions even
 * where the reader would get an automatic placement. An architecture map is
 * routed without the element's label-driven relane: the scored geometry has no
 * labels, so the lane that a caption would prefer is not an input the metric
 * can judge.
 */
import type { LayoutGeometry } from '../../src/lib/layout/metrics';
import type { BoardFixture } from './fixtures/boards';

import { boundaryBoxes, parseArchitectureData, SERVICE_SIZE } from '../../src/boards/architecture-map/model';
import { boundaryTitleBox } from '../../src/boards/base/card-map/labels';
import { withFacingRoutes } from '../../src/boards/base/card-map/route';
import { bpmnPlacement } from '../../src/boards/bpmn/layout';
import { parseBpmnData } from '../../src/boards/bpmn/model';
import { withBpmnRoutes } from '../../src/boards/bpmn/route';
import { parseStateData } from '../../src/boards/state-diagram/model';
import { withStateRoutes } from '../../src/boards/state-diagram/route';
import { placeTree } from '../../src/boards/tree-diagram/layout';
import { parseTreeData } from '../../src/boards/tree-diagram/model';
import { fixedLayout, type LayoutNodeSpec, type LayoutResult } from '../../src/lib/layout/layered';
import { treeLinkRouteId } from '../../src/lib/layout/tree';
import { cpuNow } from './geometry';

export type BoardGeometryResult = {
  readonly geometry: LayoutGeometry;
  readonly width: number;
  readonly height: number;
  readonly layoutMs: number;
  readonly routingMs: number;
};

/** One placement's nodes as the metric expects them. */
const boxesOf = (layout: LayoutResult): LayoutGeometry['nodes'] =>
  layout.nodes.map((node) => ({
    id: node.id,
    box: { x: node.x, y: node.y, width: node.width, height: node.height },
  }));

const routesOf = (layout: LayoutResult): ReadonlyMap<string, readonly { readonly x: number; readonly y: number }[]> =>
  new Map(layout.routes.map((route) => [route.id, route.points]));

const edgesOf = (
  layout: LayoutResult,
  edges: readonly { readonly id: string; readonly from: string; readonly to: string }[],
): LayoutGeometry['edges'] => {
  const routes = routesOf(layout);
  return edges.map((edge) => ({ id: edge.id, from: edge.from, to: edge.to, points: routes.get(edge.id) ?? [] }));
};

const place = (nodes: readonly LayoutNodeSpec[], edges: readonly { id: string; from: string; to: string }[]) => {
  const started = cpuNow();
  const layout = fixedLayout(nodes, edges, { padding: 0 });
  return { layout, layoutMs: cpuNow() - started };
};

const bpmn = (input: unknown): BoardGeometryResult => {
  const data = parseBpmnData(input);
  const placedAt = cpuNow();
  const { placement, bands } = bpmnPlacement(data);
  const layoutMs = cpuNow() - placedAt;
  const routedAt = cpuNow();
  const layout = withBpmnRoutes(placement, data, bands);
  const routingMs = cpuNow() - routedAt;
  const poolOf = new Map(data.nodes.map((node) => [node.id, node.pool] as const));
  return {
    geometry: {
      nodes: boxesOf(layout),
      edges: edgesOf(layout, data.edges),
      frames: bands.pools.map((pool) => ({
        id: pool.id,
        box: { x: 0, y: pool.y, width: layout.width, height: pool.height },
        members: layout.nodes.flatMap((node) => (poolOf.get(node.id) === pool.id ? [node.id] : [])),
      })),
    },
    width: layout.width,
    height: layout.height,
    layoutMs,
    routingMs,
  };
};

const stateDiagram = (input: unknown): BoardGeometryResult => {
  const data = parseStateData(input);
  const { layout, layoutMs } = place(
    data.nodes.map((node) => ({
      id: node.id,
      width: node.width,
      height: node.height,
      ...(node.position === undefined ? {} : { position: node.position }),
    })),
    data.edges,
  );
  const routedAt = cpuNow();
  const routed = withStateRoutes(layout, data.edges);
  const routingMs = cpuNow() - routedAt;
  return {
    geometry: { nodes: boxesOf(routed), edges: edgesOf(routed, data.edges), frames: [] },
    width: routed.width,
    height: routed.height,
    layoutMs,
    routingMs,
  };
};

const architectureMap = (input: unknown): BoardGeometryResult => {
  const data = parseArchitectureData(input);
  const { layout, layoutMs } = place(
    data.nodes.map((node) => ({
      id: node.id,
      ...SERVICE_SIZE,
      ...(node.position === null ? {} : { position: node.position }),
    })),
    data.edges,
  );
  const positions = new Map(layout.nodes.map((node) => [node.id, node] as const));
  const placed = data.nodes.flatMap((node) => {
    const position = positions.get(node.id);
    return position === undefined ? [] : [{ ...node, position: { x: position.x, y: position.y } }];
  });
  const boundaries = boundaryBoxes(placed, data.boundaries);
  const frames = boundaries.map((box) => ({ box, title: boundaryTitleBox(box, box.boundary.label) }));
  const routedAt = cpuNow();
  const routed = withFacingRoutes(layout, data.edges, { frames });
  const routingMs = cpuNow() - routedAt;
  return {
    geometry: {
      nodes: boxesOf(routed),
      edges: edgesOf(routed, data.edges),
      frames: boundaries.map((box) => ({
        id: box.boundary.id,
        box: { x: box.x, y: box.y, width: box.width, height: box.height },
        members: placed.flatMap((node) => (node.boundary === box.boundary.id ? [node.id] : [])),
      })),
    },
    width: routed.width,
    height: routed.height,
    layoutMs,
    routingMs,
  };
};

/** The tree places and routes in one pass, so its whole cost is `layoutMs`. */
const treeDiagram = (input: unknown): BoardGeometryResult => {
  const data = parseTreeData(input);
  const started = cpuNow();
  const layout = placeTree(data, 0);
  const layoutMs = cpuNow() - started;
  const routes = routesOf(layout);
  return {
    geometry: {
      nodes: boxesOf(layout),
      edges: [
        ...edgesOf(layout, data.edges),
        ...data.links.map((link) => ({
          id: link.id,
          from: link.from,
          to: link.to,
          points: routes.get(treeLinkRouteId(link.id)) ?? [],
        })),
      ],
      frames: [],
    },
    width: layout.width,
    height: layout.height,
    layoutMs,
    routingMs: 0,
  };
};

/** Runs the board's own parse → place → route pipeline for one fixture. */
export const boardGeometryOf = (fixture: BoardFixture): BoardGeometryResult => {
  switch (fixture.board) {
    case 'bpmn':
      return bpmn(fixture.input);
    case 'state-diagram':
      return stateDiagram(fixture.input);
    case 'architecture-map':
      return architectureMap(fixture.input);
    case 'tree-diagram':
      return treeDiagram(fixture.input);
  }
};
