import { clamp } from 'es-toolkit/math';

import type { LayoutPoint } from '../../lib/layout/layered';

import { centreOf, segmentsOf, type Box } from '../../lib/layout/box';
import {
  crossingsAgainst,
  horizontalBlocked,
  parallelOverlapAgainst,
  routeAroundObstacles,
  verticalBlocked,
  type RouteSegment,
} from '../../lib/layout/orthogonal-router';
import { roundedSteps, stepsData, type PathStep } from '../../lib/layout/path-steps';
import { nudgeParallelRoutes, type NudgeInput } from '../../lib/layout/route-nudge';
import { simplifyRoute } from '../../lib/layout/simplify';
import { END_GLYPH_REACH } from './notation';

export { aggregateGroups, boundedContextGroups } from './present';
export type { AggregateGroup, BoundedContextGroup } from './present';

type RouteSide = 'left' | 'right' | 'top' | 'bottom';

/** The dominant axis first, so a mostly horizontal relation leaves sideways. */
const facingSide = (from: Box, to: Box): RouteSide => {
  const a = centreOf(from);
  const b = centreOf(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
};

/** Kept this far from a card corner, so the glyph never spills off the edge. */
const PORT_INSET = 12;

/**
 * On left/right the anchor's own y (the FK column's row) is preserved; on
 * top/bottom the same row fraction picks an x, so two relations leaving
 * different columns still separate.
 */
const portOnSide = (box: Box, side: RouteSide, anchor: LayoutPoint): LayoutPoint => {
  const innerY = clamp(anchor.y - box.y, PORT_INSET, Math.max(PORT_INSET, box.height - PORT_INSET));
  const rowFraction = box.height <= 0 ? 0.5 : innerY / box.height;
  const alongEdge = box.x + clamp(rowFraction * box.width, PORT_INSET, Math.max(PORT_INSET, box.width - PORT_INSET));
  switch (side) {
    case 'left':
      return { x: box.x, y: box.y + innerY };
    case 'right':
      return { x: box.x + box.width, y: box.y + innerY };
    case 'top':
      return { x: alongEdge, y: box.y };
    case 'bottom':
      return { x: alongEdge, y: box.y + box.height };
    default:
      return { x: box.x + box.width, y: box.y + innerY };
  }
};

const directedPorts = (
  relation: { readonly from: string; readonly to: string },
  points: readonly LayoutPoint[],
  tables: readonly { readonly id: string; readonly box: Box }[],
): {
  readonly start: LayoutPoint;
  readonly end: LayoutPoint;
  readonly startSide: RouteSide;
  readonly endSide: RouteSide;
  readonly source: Box;
  readonly target: Box;
} | null => {
  const start = points[0];
  const end = points.at(-1);
  if (start === undefined || end === undefined || relation.from === relation.to) return null;
  const source = tables.find((table) => table.id === relation.from)?.box;
  const target = tables.find((table) => table.id === relation.to)?.box;
  if (source === undefined || target === undefined) return null;
  const startSide = facingSide(source, target);
  const endSide = facingSide(target, source);
  return {
    start: portOnSide(source, startSide, start),
    end: portOnSide(target, endSide, end),
    startSide,
    endSide,
    source,
    target,
  };
};

/**
 * The end glyph's whole footprint (`notation.ts`'s `END_GLYPH_REACH`). The glyph
 * is laid out along the port's own direction, unaware of where the line bends,
 * so the route must stay straight underneath it or the glyph is drawn past the
 * corner. The router's escape and the path builders share this one number.
 *
 * Bounded above by the lane margin (half the smallest card gap): a longer escape
 * would put the route's first point inside the next card's margin-inflated box.
 */
export const PORT_STRAIGHT = END_GLYPH_REACH;

const outward = (side: RouteSide): LayoutPoint => {
  switch (side) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'top':
      return { x: 0, y: -1 };
    case 'bottom':
      return { x: 0, y: 1 };
  }
};

/**
 * `avoid`: segments of other edges already routed earlier in the same batch, so
 * the router can pick the less-crossing of two otherwise-equal shapes. Empty by
 * default, so a single edge can still be routed in isolation.
 */
export const detourRoute = (
  start: LayoutPoint,
  end: LayoutPoint,
  boxes: readonly Box[],
  margin: number,
  avoid: readonly RouteSegment[] = [],
  outlines: readonly Box[] = [],
  blocked: readonly Box[] = [],
): readonly LayoutPoint[] => routeAroundObstacles(start, end, boxes, margin, avoid, outlines, blocked);

/**
 * The layered layout's default loop wraps around the card and crosses every other
 * relation leaving the same table — on a hub table the largest crossing source.
 * This tries the four sides and keeps the loop with the fewest crossings, then
 * the least shared lane, then the shortest.
 */
const selfLoopRoute = (
  relation: { readonly from: string; readonly to: string },
  points: readonly LayoutPoint[],
  tables: readonly { readonly id: string; readonly box: Box }[],
  margin: number,
  avoid: readonly RouteSegment[],
): readonly LayoutPoint[] => {
  const box = tables.find((table) => table.id === relation.from)?.box;
  const start = points[0];
  const end = points.at(-1);
  if (box === undefined || start === undefined || end === undefined) return points;
  const y1 = clamp(start.y, box.y + PORT_INSET, Math.max(box.y + PORT_INSET, box.y + box.height - PORT_INSET));
  const y2 = clamp(end.y, box.y + PORT_INSET, Math.max(box.y + PORT_INSET, box.y + box.height - PORT_INSET));
  const x1 = clamp(start.x, box.x + PORT_INSET, Math.max(box.x + PORT_INSET, box.x + box.width - PORT_INSET));
  const x2 = clamp(end.x, box.x + PORT_INSET, Math.max(box.x + PORT_INSET, box.x + box.width - PORT_INSET));
  const obstacles = tables.filter((table) => table.id !== relation.from).map((table) => table.box);
  const channel = margin + PORT_STRAIGHT;
  const candidates: readonly (readonly LayoutPoint[])[] = [
    simplifyRoute([
      { x: box.x + box.width, y: y1 },
      { x: box.x + box.width + channel, y: y1 },
      { x: box.x + box.width + channel, y: y2 },
      { x: box.x + box.width, y: y2 },
    ]),
    simplifyRoute([
      { x: box.x, y: y1 },
      { x: box.x - channel, y: y1 },
      { x: box.x - channel, y: y2 },
      { x: box.x, y: y2 },
    ]),
    simplifyRoute([
      { x: x1, y: box.y + box.height },
      { x: x1, y: box.y + box.height + channel },
      { x: x2, y: box.y + box.height + channel },
      { x: x2, y: box.y + box.height },
    ]),
    simplifyRoute([
      { x: x1, y: box.y },
      { x: x1, y: box.y - channel },
      { x: x2, y: box.y - channel },
      { x: x2, y: box.y },
    ]),
  ].filter((candidate) => {
    const segments = candidate.slice(1).map((point, index) => [candidate[index]!, point] as const);
    return segments.every(([a, b]) =>
      a.x === b.x
        ? !verticalBlocked(a.x, Math.min(a.y, b.y), Math.max(a.y, b.y), obstacles)
        : !horizontalBlocked(a.y, Math.min(a.x, b.x), Math.max(a.x, b.x), obstacles),
    );
  });
  if (candidates.length === 0) return points;
  const best = candidates.reduce((a, b) => {
    const aCross = crossingsAgainst(a, avoid);
    const bCross = crossingsAgainst(b, avoid);
    if (aCross !== bCross) return bCross < aCross ? b : a;
    const aParallel = parallelOverlapAgainst(a, avoid);
    const bParallel = parallelOverlapAgainst(b, avoid);
    if (aParallel !== bParallel) return bParallel < aParallel ? b : a;
    return b.length < a.length ? b : a;
  });
  return best;
};

/**
 * Frames are soft outlines, not walls: as a hard obstacle a frame forces every
 * cross-context line all the way around a whole context instead of through the
 * gutter beside its tables. They still feed the router as `outlines`, so a lane
 * along a border is rejected. Shared by the live view and the bench.
 */
export const relationRoute = (
  relation: { readonly from: string; readonly to: string },
  points: readonly LayoutPoint[],
  tables: readonly { readonly id: string; readonly box: Box }[],
  margin: number,
  frames: readonly { readonly box: Box; readonly members: readonly string[] }[] = [],
  avoid: readonly RouteSegment[] = [],
): readonly LayoutPoint[] => {
  if (relation.from === relation.to) return selfLoopRoute(relation, points, tables, margin, avoid);
  const ports = directedPorts(relation, points, tables);
  if (ports === null) return points;
  const tableObstacles = tables
    .filter((table) => table.id !== relation.from && table.id !== relation.to)
    .map((t) => t.box);
  // Just this relation's own table(s) and every frame's outline: blind to them,
  // the router routes right along one of their borders. Crossing a frame is
  // normal; running along one is not.
  const ownTables = tables.filter((table) => table.id === relation.from || table.id === relation.to).map((t) => t.box);
  // Checking every frame on every candidate was the routing pass's dominant
  // cost, so keep this edge's own frames plus any within a generous window of
  // the two ports.
  const ownFrames = frames
    .filter((frame) => frame.members.includes(relation.from) || frame.members.includes(relation.to))
    .map((frame) => frame.box);
  const OUTLINE_WINDOW = margin * 12;
  const left = Math.min(ports.start.x, ports.end.x) - OUTLINE_WINDOW;
  const right = Math.max(ports.start.x, ports.end.x) + OUTLINE_WINDOW;
  const top = Math.min(ports.start.y, ports.end.y) - OUTLINE_WINDOW;
  const bottom = Math.max(ports.start.y, ports.end.y) + OUTLINE_WINDOW;
  const nearbyFrames = frames
    .filter(
      (frame) =>
        frame.box.x < right &&
        frame.box.x + frame.box.width > left &&
        frame.box.y < bottom &&
        frame.box.y + frame.box.height > top,
    )
    .map((frame) => frame.box);
  const outlines = [...new Set([...ownTables, ...ownFrames, ...nearbyFrames])];
  // Leave each card straight out of its chosen side before turning, or a route
  // whose first move is parallel to the edge occupies the border's own
  // row/column. The escape is `PORT_STRAIGHT` long, so the end glyph sits on a
  // straight tail rather than past a corner it cannot see.
  const startNormal = outward(ports.startSide);
  const endNormal = outward(ports.endSide);
  const startEscape = {
    x: ports.start.x + startNormal.x * PORT_STRAIGHT,
    y: ports.start.y + startNormal.y * PORT_STRAIGHT,
  };
  const endEscape = {
    x: ports.end.x + endNormal.x * PORT_STRAIGHT,
    y: ports.end.y + endNormal.y * PORT_STRAIGHT,
  };
  const middle = detourRoute(startEscape, endEscape, tableObstacles, margin, avoid, outlines, ownTables);
  return simplifyRoute([ports.start, ...middle, ports.end]);
};

/** Manhattan port-to-port distance: the proxy for routing order. */
const manhattanSpan = (points: readonly LayoutPoint[]): number => {
  const start = points[0];
  const end = points.at(-1);
  if (start === undefined || end === undefined) return 0;
  return Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
};

/**
 * Routed short-first, so a later longer edge detours around an earlier shorter
 * one, each aware of the edges already routed via `avoid`; then
 * `nudgeParallelRoutes` pulls routes sharing a corridor into their own tracks.
 * Nudging's output is kept even where it adds a crossing: a per-edge revert
 * discarded most of its fixes on corpora with wide shared corridors.
 *
 * Shared by the live view and the layout-complexity bench, so the metric scores
 * exactly what the view draws.
 */
export const relationRoutes = (
  relations: readonly { readonly id: string; readonly from: string; readonly to: string }[],
  pointsById: ReadonlyMap<string, readonly LayoutPoint[]>,
  tables: readonly { readonly id: string; readonly box: Box }[],
  margin: number,
  frames: readonly { readonly box: Box; readonly members: readonly string[] }[] = [],
): ReadonlyMap<string, readonly LayoutPoint[]> => {
  // Group by source table, then route the farthest target of each source first:
  // edges leaving one card share its exit corridor, so the one that turns last
  // must take the inner lane. Groups stay short-first, so a long cross-context
  // edge still detours around the short local ones. Ties fall back to the id.
  const span = (relation: { readonly id: string }): number => manhattanSpan(pointsById.get(relation.id) ?? []);
  const groupSpan = new Map<string, number>();
  for (const relation of relations) {
    const current = groupSpan.get(relation.from);
    if (current === undefined || span(relation) < current) groupSpan.set(relation.from, span(relation));
  }
  const order = [...relations].sort(
    (a, b) =>
      (groupSpan.get(a.from) ?? 0) - (groupSpan.get(b.from) ?? 0) ||
      a.from.localeCompare(b.from) ||
      span(b) - span(a) ||
      a.id.localeCompare(b.id),
  );

  const routeFor = (
    relation: { readonly id: string; readonly from: string; readonly to: string },
    avoid: readonly RouteSegment[],
  ): readonly LayoutPoint[] =>
    relationRoute(relation, pointsById.get(relation.id) ?? [], tables, margin, frames, avoid);

  // The `avoid` list is appended to rather than rebuilt per edge (rebuilding was
  // O(edges²) segment copies on the densest schema).
  const routed = new Map<string, readonly LayoutPoint[]>();
  const avoid: RouteSegment[] = [];
  for (const relation of order) {
    const points = routeFor(relation, avoid);
    routed.set(relation.id, points);
    avoid.push(...segmentsOf(points));
  }

  const inputs: NudgeInput[] = relations.map((relation) => {
    const tableObstacles = tables
      .filter((table) => table.id !== relation.from && table.id !== relation.to)
      .map((table) => table.box);
    // Own table(s) first, same as `relationRoute`'s own `outlines`.
    const ownFrames: Box[] = tables
      .filter((table) => table.id === relation.from || table.id === relation.to)
      .map((table) => table.box);
    const frameObstacles: Box[] = [];
    for (const frame of frames) {
      const owns = frame.members.includes(relation.from) || frame.members.includes(relation.to);
      (owns ? ownFrames : frameObstacles).push(frame.box);
    }
    return {
      id: relation.id,
      points: routed.get(relation.id) ?? [],
      obstacles: [...tableObstacles, ...frameObstacles],
      ownFrames,
    };
  });
  return nudgeParallelRoutes(inputs, { minPortRun: PORT_STRAIGHT });
};

const CORNER_RADIUS = 10;

/**
 * A forward route becomes level runs joined by smooth S-curves, each reaching at
 * most `reach` to either side of its jog, so a curve stays inside the gap its jog
 * sits in. Anything else keeps its channels, with rounded corners.
 *
 * `straight` (default `PORT_STRAIGHT`) is the run at either end that no bend may
 * touch, so the end glyphs stay under a straight stroke.
 */
export const relationPath = (points: readonly LayoutPoint[], reach: number, straight: number = PORT_STRAIGHT): string =>
  stepsData(relationSteps(points, reach, straight));

/** {@link relationPath} as drawing steps, for `lib/layout/line-jumps.ts`. */
export const relationSteps = (
  points: readonly LayoutPoint[],
  reach: number,
  straight: number = PORT_STRAIGHT,
): readonly PathStep[] => {
  const start = points[0];
  const end = points.at(-1);
  if (start === undefined || end === undefined || !isForward(points))
    return roundedSteps(points, { radius: CORNER_RADIUS, keepStart: straight, keepEnd: straight });
  const steps: PathStep[] = [{ kind: 'move', to: start }];
  let at = start;
  const lineTo = (next: LayoutPoint) => {
    if (next.x !== at.x || next.y !== at.y) steps.push({ kind: 'line', to: next });
    at = next;
  };
  for (let index = 1; index + 1 < points.length; index += 2) {
    const top = points[index];
    const bottom = points[index + 1];
    if (top === undefined || bottom === undefined) continue;
    const share = (run: number, shared: boolean) => (shared ? run / 2 : run);
    // Reserve the glyph's own straight tail at each port before the curve may
    // begin; zero leaves a plain corner.
    const firstRun = index === 1;
    const lastRun = index + 2 === points.length - 1;
    const keep = (run: number, reserved: boolean) => (reserved ? Math.max(0, run - straight) : run);
    const before = keep(share(top.x - (points[index - 1]?.x ?? top.x), index - 1 > 0), firstRun);
    const after = keep(share((points[index + 2]?.x ?? bottom.x) - bottom.x, index + 2 < points.length - 1), lastRun);
    const r = round(Math.min(reach, before, after));
    if (r === 0) {
      lineTo(top);
      lineTo(bottom);
      continue;
    }
    lineTo({ x: round(top.x - r), y: top.y });
    at = { x: round(bottom.x + r), y: bottom.y };
    steps.push({ kind: 'cubic', control1: top, control2: bottom, to: at });
  }
  lineTo(end);
  return steps;
};

export const isForward = (points: readonly LayoutPoint[]): boolean =>
  points.length >= 2 &&
  points.length % 2 === 0 &&
  points.every((p, index) => {
    const previous = points[index - 1];
    if (previous === undefined) return true;
    return index % 2 === 1 ? p.y === previous.y && p.x >= previous.x : p.x === previous.x;
  }) &&
  (points.at(-1)?.x ?? 0) > (points[0]?.x ?? 0);

/**
 * A corner never takes more than half of either segment beside it, so short jogs
 * still meet their neighbours.
 *
 * `straight` (default `PORT_STRAIGHT`) is the run kept straight at either end:
 * the end glyphs are laid out along the port's own direction, not along the line,
 * so a corner reaching back into that run would leave its glyph beside the stroke.
 * A corner too close to a port is left square instead.
 */
export const roundedPath = (points: readonly LayoutPoint[], radius: number, straight: number = PORT_STRAIGHT): string =>
  stepsData(roundedSteps(points, { radius, keepStart: straight, keepEnd: straight }));

const round = (value: number): number => Math.round(value * 100) / 100 || 0;
