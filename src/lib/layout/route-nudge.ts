/**
 * Channel/track nudging: a post-process over a whole batch of already-routed edges, so parallel lines sharing a corridor
 * — or a line running right along a frame border it does not clear — are pulled apart into separate tracks. Only a
 * route's single longest interior segment (touching neither port) is ever nudged: a port is never moved and no edge is
 * re-routed, which keeps every safety check local to one segment and one obstacle list.
 */

import type { LayoutPoint } from './layered';

import { horizontalBlocked, verticalBlocked, type RouteBox } from './orthogonal-router';

export type NudgeInput = {
  readonly id: string;
  readonly points: readonly LayoutPoint[];
  /** The exact obstacle set this route was already computed clear of — re-checked before sliding it. */
  readonly obstacles: readonly RouteBox[];
  /**
   * This edge's own table(s) and frame(s) — excluded from `obstacles` so the edge is never blocked by the card or
   * frame it leaves from — nudged away from when hugged.
   */
  readonly ownFrames?: readonly RouteBox[];
};

export type NudgeOptions = {
  /** Gap kept between two different edges' tracks once they are pulled apart. */
  readonly trackSpacing?: number;
  /** Minimum distance kept from an own frame's border before a run counts as "hugging" it. */
  readonly frameClearance?: number;
  /**
   * Straight run kept at either end of a route, between a port and the first bend.
   *
   * Some views draw end decoration (an arrowhead, a crow's foot, a circle) laid out along the port's own outgoing
   * direction, assuming the stroke continues straight under it, so a slide that shortened that stub would leave the
   * glyph off the line. A candidate whose slide would shorten a stub below this is held at the bound instead.
   */
  readonly minPortRun?: number;
};

const DEFAULTS = { trackSpacing: 6, frameClearance: 6 } as const;

type Orientation = 'vertical' | 'horizontal';

type Candidate = {
  readonly edgeId: string;
  readonly segIndex: number;
  readonly orientation: Orientation;
  coord: number;
  readonly rangeMin: number;
  readonly rangeMax: number;
  readonly obstacles: readonly RouteBox[];
};

const longestInteriorSegment = (
  points: readonly LayoutPoint[],
): { readonly segIndex: number; readonly orientation: Orientation } | null => {
  if (points.length < 4) return null;
  let best: { segIndex: number; orientation: Orientation; length: number } | null = null;
  for (let segIndex = 1; segIndex <= points.length - 3; segIndex++) {
    const a = points[segIndex]!;
    const b = points[segIndex + 1]!;
    const orientation: Orientation = a.x === b.x ? 'vertical' : 'horizontal';
    const length = orientation === 'vertical' ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x);
    if (best === null || length > best.length) best = { segIndex, orientation, length };
  }
  return best;
};

const rangesOverlap = (aMin: number, aMax: number, bMin: number, bMax: number): boolean => aMax >= bMin && bMax >= aMin;

/**
 * Pushes `coord` at least `clearance` away from any of `boxes`'s borders it runs alongside. Checked with `isBlocked`
 * when `checkBlocked` is set, so a push away from one box's border never lands the segment inside another obstacle.
 */
const clearBorders = (
  candidate: Candidate,
  boxes: readonly RouteBox[],
  clearance: number,
  checkBlocked: boolean,
): number => {
  let coord = candidate.coord;
  for (const box of boxes) {
    const borders =
      candidate.orientation === 'vertical'
        ? rangesOverlap(candidate.rangeMin, candidate.rangeMax, box.y, box.y + box.height)
          ? [box.x, box.x + box.width]
          : []
        : rangesOverlap(candidate.rangeMin, candidate.rangeMax, box.x, box.x + box.width)
          ? [box.y, box.y + box.height]
          : [];
    for (const border of borders) {
      const distance = Math.abs(coord - border);
      if (distance < clearance) {
        const direction = coord >= border ? 1 : -1;
        const pushed = coord + direction * (clearance - distance);
        if (!checkBlocked || !isBlocked(candidate, pushed)) coord = pushed;
      }
    }
  }
  return coord;
};

const isBlocked = (candidate: Candidate, coord: number): boolean =>
  candidate.orientation === 'vertical'
    ? verticalBlocked(coord, candidate.rangeMin, candidate.rangeMax, candidate.obstacles)
    : horizontalBlocked(coord, candidate.rangeMin, candidate.rangeMax, candidate.obstacles);

const hugsBorder = (candidate: Candidate, coord: number, boxes: readonly RouteBox[], clearance: number): boolean =>
  boxes.some((box) => {
    const borders =
      candidate.orientation === 'vertical'
        ? rangesOverlap(candidate.rangeMin, candidate.rangeMax, box.y, box.y + box.height)
          ? [box.x, box.x + box.width]
          : []
        : rangesOverlap(candidate.rangeMin, candidate.rangeMax, box.x, box.x + box.width)
          ? [box.y, box.y + box.height]
          : [];
    return borders.some((border) => Math.abs(coord - border) < clearance);
  });

/**
 * The furthest point toward `desired` (from `original`, which must itself be safe) that stays clear of obstacles and,
 * when `hugBoxes` is given, does not newly run within `hugClearance` of one of its borders. It retreats toward
 * `original` rather than pushing sideways, so a track can only ever end up closer to where it already was, never
 * somewhere new that another edge nudges into a crossing.
 */
const safeCoord = (
  candidate: Candidate,
  original: number,
  desired: number,
  hugBoxes: readonly RouteBox[] = [],
  hugClearance = 0,
): number => {
  const unsafe = (coord: number): boolean =>
    isBlocked(candidate, coord) || (hugBoxes.length > 0 && hugsBorder(candidate, coord, hugBoxes, hugClearance));
  let coord = desired;
  let attempts = 0;
  while (unsafe(coord) && attempts < 8) {
    coord = (coord + original) / 2;
    attempts++;
  }
  return unsafe(coord) ? original : coord;
};

/**
 * The coordinate range a candidate's segment may slide into without shortening the straight run at either end of its
 * route below `minPortRun`: sliding the segment moves the corner along the stub's own axis, so the bound keeps that
 * on the port's own side and at least `minPortRun` long. `low > high` means the two ends cannot both be served (a
 * route shorter than two stub runs), and callers leave that candidate untouched.
 */
const portRunRange = (
  points: readonly LayoutPoint[],
  segIndex: number,
  orientation: Orientation,
  minPortRun: number,
): { readonly low: number; readonly high: number } => {
  const axis = orientation === 'vertical' ? 'x' : 'y';
  let low = Number.NEGATIVE_INFINITY;
  let high = Number.POSITIVE_INFINITY;
  const bound = (port: LayoutPoint, corner: LayoutPoint): void => {
    const side = Math.sign(corner[axis] - port[axis]);
    if (side === 0) return;
    const limit = port[axis] + side * minPortRun;
    if (side > 0) low = Math.max(low, limit);
    else high = Math.min(high, limit);
  };
  const last = points.length - 1;
  if (segIndex === 1) bound(points[0]!, points[1]!);
  if (segIndex + 1 === last - 1) bound(points[last]!, points[last - 1]!);
  return { low, high };
};

const clusterIndices = (items: readonly Candidate[], mergeEps: number): readonly number[] => {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!;
      const b = items[j]!;
      if (Math.abs(a.coord - b.coord) <= mergeEps && rangesOverlap(a.rangeMin, a.rangeMax, b.rangeMin, b.rangeMax)) {
        union(i, j);
      }
    }
  }
  return items.map((_, i) => find(i));
};

/**
 * Pulls apart any routes sharing a corridor, and pushes a route off its own frame's border, without ever moving a port.
 */
export const nudgeParallelRoutes = (
  edges: readonly NudgeInput[],
  options: NudgeOptions = {},
): ReadonlyMap<string, readonly LayoutPoint[]> => {
  const trackSpacing = options.trackSpacing ?? DEFAULTS.trackSpacing;
  const frameClearance = options.frameClearance ?? DEFAULTS.frameClearance;
  const minPortRun = options.minPortRun ?? 0;

  const candidates: Candidate[] = [];
  const ownFramesById = new Map<string, readonly RouteBox[]>();
  for (const edge of edges) {
    const found = longestInteriorSegment(edge.points);
    if (found === null) continue;
    const a = edge.points[found.segIndex]!;
    const b = edge.points[found.segIndex + 1]!;
    const coord = found.orientation === 'vertical' ? a.x : a.y;
    const [rangeMin, rangeMax] =
      found.orientation === 'vertical'
        ? [Math.min(a.y, b.y), Math.max(a.y, b.y)]
        : [Math.min(a.x, b.x), Math.max(a.x, b.x)];
    candidates.push({
      edgeId: edge.id,
      segIndex: found.segIndex,
      orientation: found.orientation,
      coord,
      rangeMin,
      rangeMax,
      obstacles: edge.obstacles,
    });
    if (edge.ownFrames !== undefined) ownFramesById.set(edge.id, edge.ownFrames);
  }

  // Rule 1: clear each candidate's own borders before clustering, so rule 2 groups around the cleared position.
  for (const candidate of candidates) {
    const ownFrames = ownFramesById.get(candidate.edgeId);
    if (ownFrames !== undefined && ownFrames.length > 0) {
      candidate.coord = clearBorders(candidate, ownFrames, frameClearance, false);
    }
  }

  // Rule 2: cluster candidates sharing a line that overlap along it, then spread each cluster into separate tracks.
  const result = new Map<string, readonly LayoutPoint[]>();
  const byEdge = new Map(edges.map((edge) => [edge.id, edge] as const));
  const applied = new Set<string>();

  for (const orientation of ['vertical', 'horizontal'] as const) {
    const items = candidates.filter((c) => c.orientation === orientation);
    if (items.length === 0) continue;
    const roots = clusterIndices(items, trackSpacing);
    const groups = new Map<number, Candidate[]>();
    for (let i = 0; i < items.length; i++) {
      const root = roots[i]!;
      const bucket = groups.get(root);
      if (bucket) bucket.push(items[i]!);
      else groups.set(root, [items[i]!]);
    }
    for (const group of groups.values()) {
      const sorted = [...group].sort((a, b) => a.edgeId.localeCompare(b.edgeId));
      const center = sorted.reduce((sum, c) => sum + c.coord, 0) / sorted.length;
      sorted.forEach((candidate, index) => {
        const spread =
          sorted.length === 1 ? candidate.coord : center + (index - (sorted.length - 1) / 2) * trackSpacing;
        const edge = byEdge.get(candidate.edgeId)!;
        const original = edge.points[candidate.segIndex]![orientation === 'vertical' ? 'x' : 'y'];
        // Held at the bound, which only ever moves the track back toward where it was, so the segment the checks
        // below reason about is still the already-clear one. `low > high` leaves the candidate where it is.
        const { low, high } = portRunRange(edge.points, candidate.segIndex, orientation, minPortRun);
        const desired = minPortRun > 0 ? (low > high ? original : Math.min(high, Math.max(low, spread))) : spread;
        const finalCoord = safeCoord(
          candidate,
          original,
          desired,
          ownFramesById.get(candidate.edgeId) ?? [],
          frameClearance,
        );
        const points = (result.get(candidate.edgeId) ?? edge.points).map((point, index2) => {
          if (index2 !== candidate.segIndex && index2 !== candidate.segIndex + 1) return point;
          return orientation === 'vertical' ? { x: finalCoord, y: point.y } : { x: point.x, y: finalCoord };
        });
        result.set(candidate.edgeId, points);
        applied.add(candidate.edgeId);
      });
    }
  }

  for (const edge of edges) if (!applied.has(edge.id)) result.set(edge.id, edge.points);
  return result;
};
