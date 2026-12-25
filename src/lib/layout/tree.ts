/**
 * A tidy tree: children keep their authored order, every depth gets one band
 * of uniform size, and a parent sits centred over its first and last child.
 * Subtrees pack as close as their per-depth contours allow
 * (Reingold–Tilford), so a narrow branch never claims a wide one's room.
 *
 * Coordinates are worked out in a "down" frame, with depth along y and breadth
 * along x, then turned for `right`.
 */

import type { LayoutPoint, LayoutResult, LayoutRoute, PlacedNode } from './layered';

import { segmentsOf, type Box, type Segment } from './box';
import { routeAroundObstacles } from './orthogonal-router';
import { simplifyRoute } from './simplify';

export type TreeDirection = 'down' | 'right';

export type TreeNodeSpec = {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  /** `null` for the root. Nodes come parent first, children in their order. */
  readonly parent: string | null;
};

export type TreeLinkSpec = { readonly id: string; readonly from: string; readonly to: string };

export type TreeLayoutOptions = {
  readonly direction: TreeDirection;
  /** Gap between two depth bands. */
  readonly levelGap: number;
  /** Gap between two siblings. */
  readonly siblingGap: number;
  /** Gap between two subtrees that are not siblings. Defaults to `siblingGap * 1.5`. */
  readonly subtreeGap?: number;
  readonly padding: number;
  /** Room kept before the first node across the depth bands, for the depth headers. */
  readonly headerSpace?: number;
};

/** One depth band along the depth axis: y for `down`, x for `right`. */
export type TreeLevel = { readonly depth: number; readonly start: number; readonly end: number };

export type TreeLayout = LayoutResult & {
  readonly levels: readonly TreeLevel[];
};

export type TreeRouteOptions = {
  readonly direction: TreeDirection;
  /** Length of the run from the bus into each child. */
  readonly childStub: number;
  readonly padding: number;
};

type Contour = { min: number; max: number }[];

type Frame = {
  readonly depthSize: (node: TreeNodeSpec) => number;
  readonly breadthSize: (node: TreeNodeSpec) => number;
};

const frameOf = (direction: TreeDirection): Frame =>
  direction === 'down'
    ? { depthSize: (node) => node.height, breadthSize: (node) => node.width }
    : { depthSize: (node) => node.width, breadthSize: (node) => node.height };

/** Route id of a link, kept apart from the tree edges, whose ids are their child's. */
export const treeLinkRouteId = (id: string): string => `link:${id}`;

export const layoutTree = (
  specs: readonly TreeNodeSpec[],
  links: readonly TreeLinkSpec[],
  options: TreeLayoutOptions,
  route: TreeRouteOptions,
): TreeLayout => {
  if (specs.length === 0) return { width: 0, height: 0, nodes: [], routes: [], levels: [] };
  const frame = frameOf(options.direction);
  const byId = new Map(specs.map((spec) => [spec.id, spec] as const));
  const children = new Map<string, string[]>();
  const depth = new Map<string, number>();
  for (const spec of specs) {
    children.set(spec.id, []);
    const parentDepth = spec.parent === null ? -1 : (depth.get(spec.parent) ?? -1);
    depth.set(spec.id, parentDepth + 1);
    if (spec.parent !== null) children.get(spec.parent)?.push(spec.id);
  }
  const root = specs.find((spec) => spec.parent === null) ?? specs[0]!;

  const bands: number[] = [];
  for (const spec of specs) {
    const d = depth.get(spec.id) ?? 0;
    bands[d] = Math.max(bands[d] ?? 0, frame.depthSize(spec));
  }
  const levels: TreeLevel[] = [];
  let cursor = options.padding;
  bands.forEach((size, index) => {
    levels.push({ depth: index, start: cursor, end: cursor + size });
    cursor += size + options.levelGap;
  });

  const siblingGap = options.siblingGap;
  const subtreeGap = options.subtreeGap ?? options.siblingGap * 1.5;
  // Breadth centre of every node relative to its subtree root, and the subtree's contour per relative depth.
  const offsets = new Map<string, number>();
  const pack = (id: string): Contour => {
    const spec = byId.get(id)!;
    const half = frame.breadthSize(spec) / 2;
    const kids = children.get(id) ?? [];
    if (kids.length === 0) {
      offsets.set(id, 0);
      return [{ min: -half, max: half }];
    }
    const merged: Contour = [];
    const shifts: number[] = [];
    for (const kid of kids) {
      const contour = pack(kid);
      let shift = 0;
      if (merged.length > 0) {
        shift = -Infinity;
        for (let level = 0; level < Math.min(merged.length, contour.length); level++) {
          const gap = level === 0 ? siblingGap : subtreeGap;
          shift = Math.max(shift, merged[level]!.max - contour[level]!.min + gap);
        }
      }
      shifts.push(shift);
      contour.forEach((range, level) => {
        const current = merged[level];
        merged[level] = {
          min: Math.min(current?.min ?? Infinity, range.min + shift),
          max: Math.max(current?.max ?? -Infinity, range.max + shift),
        };
      });
    }
    const centre = ((shifts[0] ?? 0) + (shifts.at(-1) ?? 0)) / 2;
    kids.forEach((kid, index) => offsets.set(kid, (shifts[index] ?? 0) - centre));
    offsets.set(id, 0);
    return [
      { min: -half, max: half },
      ...merged.map((range) => ({ min: range.min - centre, max: range.max - centre })),
    ];
  };
  const contour = pack(root.id);

  const breadthStart = options.padding + (options.headerSpace ?? 0);
  const rootCentre = breadthStart - Math.min(...contour.map((range) => range.min));
  const centres = new Map<string, number>();
  const place = (id: string, at: number): void => {
    centres.set(id, at);
    for (const kid of children.get(id) ?? []) place(kid, at + (offsets.get(kid) ?? 0));
  };
  place(root.id, rootCentre);

  const nodes: PlacedNode[] = specs.map((spec) => {
    const d = depth.get(spec.id) ?? 0;
    const along = levels[d]?.start ?? 0;
    const across = (centres.get(spec.id) ?? 0) - frame.breadthSize(spec) / 2;
    const order = spec.parent === null ? 0 : (children.get(spec.parent)?.indexOf(spec.id) ?? 0);
    return options.direction === 'down'
      ? { id: spec.id, x: across, y: along, width: spec.width, height: spec.height, layer: d, order }
      : { id: spec.id, x: along, y: across, width: spec.width, height: spec.height, layer: d, order };
  });
  const placement: LayoutResult = { width: 0, height: 0, nodes, routes: [] };
  return { ...routeTree(placement, specs, links, route), levels };
};

const directionOf = (a: LayoutPoint, b: LayoutPoint): 'h' | 'v' => (a.y === b.y ? 'h' : 'v');

const crossingsOf = (route: readonly Segment[], others: readonly Segment[]): number => {
  let count = 0;
  for (const [a, b] of route) {
    for (const [c, d] of others) {
      const ha = directionOf(a, b) === 'h';
      const hc = directionOf(c, d) === 'h';
      if (ha === hc) {
        // Running along another line reads as one line: worse than a crossing.
        const same = ha ? a.y === c.y : a.x === c.x;
        if (!same) continue;
        const [lo1, hi1] = ha ? [Math.min(a.x, b.x), Math.max(a.x, b.x)] : [Math.min(a.y, b.y), Math.max(a.y, b.y)];
        const [lo2, hi2] = ha ? [Math.min(c.x, d.x), Math.max(c.x, d.x)] : [Math.min(c.y, d.y), Math.max(c.y, d.y)];
        if (Math.min(hi1, hi2) - Math.max(lo1, lo2) > 1) count += 3;
        continue;
      }
      const [h1, h2, v1, v2] = ha ? [a, b, c, d] : [c, d, a, b];
      const x = v1.x;
      const y = h1.y;
      if (
        x > Math.min(h1.x, h2.x) &&
        x < Math.max(h1.x, h2.x) &&
        y > Math.min(v1.y, v2.y) &&
        y < Math.max(v1.y, v2.y)
      ) {
        count += 1;
      }
    }
  }
  return count;
};

type Side = 'top' | 'bottom' | 'left' | 'right';

const SIDES: readonly Side[] = ['right', 'left', 'bottom', 'top'];

const portOf = (box: Box, side: Side, out: number): { readonly port: LayoutPoint; readonly stub: LayoutPoint } => {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  switch (side) {
    case 'top':
      return { port: { x: cx, y: box.y }, stub: { x: cx, y: box.y - out } };
    case 'bottom':
      return { port: { x: cx, y: box.y + box.height }, stub: { x: cx, y: box.y + box.height + out } };
    case 'left':
      return { port: { x: box.x, y: cy }, stub: { x: box.x - out, y: cy } };
    case 'right':
      return { port: { x: box.x + box.width, y: cy }, stub: { x: box.x + box.width + out, y: cy } };
  }
};

const lengthOf = (points: readonly LayoutPoint[]): number =>
  segmentsOf(points).reduce((sum, [a, b]) => sum + Math.abs(b.x - a.x) + Math.abs(b.y - a.y), 0);

const entersAny = (points: readonly LayoutPoint[], boxes: readonly Box[]): boolean =>
  segmentsOf(points).some(([a, b]) =>
    boxes.some(
      (box) =>
        Math.max(a.x, b.x) > box.x + 0.5 &&
        Math.min(a.x, b.x) < box.x + box.width - 0.5 &&
        Math.max(a.y, b.y) > box.y + 0.5 &&
        Math.min(a.y, b.y) < box.y + box.height - 0.5,
    ),
  );

/** Room a link keeps from the cards it passes. */
const LINK_MARGIN = 14;
const LINK_STUB = 16;

/**
 * Bus routes for every parent→child edge and obstacle-avoiding routes for the
 * cross links, worked out from wherever the nodes are now, so a node the reader
 * dragged keeps sensible lines.
 */
export const routeTree = (
  placement: LayoutResult,
  specs: readonly TreeNodeSpec[],
  links: readonly TreeLinkSpec[],
  options: TreeRouteOptions,
): LayoutResult => {
  const placed = new Map(placement.nodes.map((node) => [node.id, node] as const));
  const down = options.direction === 'down';
  const kids = new Map<string, PlacedNode[]>();
  for (const spec of specs) {
    if (spec.parent === null) continue;
    const child = placed.get(spec.id);
    if (child === undefined || !placed.has(spec.parent)) continue;
    const list = kids.get(spec.parent) ?? [];
    list.push(child);
    kids.set(spec.parent, list);
  }
  const routes: LayoutRoute[] = [];
  for (const [parentId, children] of kids) {
    const parent = placed.get(parentId)!;
    const far = down ? parent.y + parent.height : parent.x + parent.width;
    const near = Math.min(...children.map((child) => (down ? child.y : child.x)));
    const trunk = Math.max(far + Math.min(12, (near - far) / 2), near - options.childStub);
    const start = down ? { x: parent.x + parent.width / 2, y: far } : { x: far, y: parent.y + parent.height / 2 };
    for (const child of children) {
      const points = down
        ? [
            start,
            { x: start.x, y: trunk },
            { x: child.x + child.width / 2, y: trunk },
            { x: child.x + child.width / 2, y: child.y },
          ]
        : [
            start,
            { x: trunk, y: start.y },
            { x: trunk, y: child.y + child.height / 2 },
            { x: child.x, y: child.y + child.height / 2 },
          ];
      routes.push({ id: child.id, points: simplifyRoute(points) });
    }
  }

  const boxes = placement.nodes.map((node) => ({ id: node.id, box: node as Box }));
  const avoid: Segment[] = routes.flatMap((route) => segmentsOf(route.points));
  for (const link of links) {
    const from = placed.get(link.from);
    const to = placed.get(link.to);
    if (from === undefined || to === undefined || link.from === link.to) continue;
    const obstacles = boxes.filter((entry) => entry.id !== link.from && entry.id !== link.to).map((entry) => entry.box);
    let best: { readonly points: readonly LayoutPoint[]; readonly score: number } | null = null;
    for (const fromSide of SIDES) {
      for (const toSide of SIDES) {
        const a = portOf(from, fromSide, LINK_STUB);
        const b = portOf(to, toSide, LINK_STUB);
        const middle = routeAroundObstacles(a.stub, b.stub, obstacles, LINK_MARGIN, avoid, [], [from, to]);
        const points = simplifyRoute([a.port, ...middle, b.port]);
        const segments = segmentsOf(points);
        const score =
          (entersAny(points, obstacles) ? 10_000 : 0) +
          (entersAny(points.slice(1, -1), [from, to]) ? 5_000 : 0) +
          crossingsOf(segments, avoid) * 160 +
          (points.length - 2) * 30 +
          lengthOf(points) * 0.1;
        if (best === null || score < best.score) best = { points, score };
      }
    }
    if (best === null) continue;
    const id = treeLinkRouteId(link.id);
    routes.push({ id, points: best.points });
    avoid.push(...segmentsOf(best.points));
  }

  const xs = [
    ...placement.nodes.map((node) => node.x + node.width),
    ...routes.flatMap((route) => route.points.map((point) => point.x)),
  ];
  const ys = [
    ...placement.nodes.map((node) => node.y + node.height),
    ...routes.flatMap((route) => route.points.map((point) => point.y)),
  ];
  return {
    ...placement,
    width: Math.max(0, ...xs) + options.padding,
    height: Math.max(0, ...ys) + options.padding,
    routes,
  };
};
