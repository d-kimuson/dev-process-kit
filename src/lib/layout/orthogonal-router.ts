/**
 * A general-purpose orthogonal (Manhattan) router: finds a polyline from `start` to `end` that never runs through the
 * interior of any obstacle box, for any relative position of the two ends.
 *
 * Nodes placed by a 2D pack (`compoundLayout`) can sit anywhere relative to each other, so a straight or naively
 * jogged line between two of them can run straight through a third box. This is the one place that avoids obstacles,
 * reused by the ER view's real route so the metric always scores exactly what gets drawn.
 *
 * Cheapest first: a straight line, a single-bend L-shape, a 2-bend "lane" detour whose candidate coordinates are the
 * blocking obstacles' own (already margin-inflated) borders (see `laneDetour`), and last a small BFS over a local grid
 * for the rare case where no 2-bend lane exists at all (see `rareFallbackRoute`).
 */

import { MIN_HUG_OVERLAP, OUTLINE_HUG_CLEARANCE, routeHugsOutline } from './metrics';

export type RoutePoint = { readonly x: number; readonly y: number };
export type RouteBox = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
/** One already-drawn segment from an edge routed earlier in the same batch, to steer a new route away from. */
export type RouteSegment = readonly [RoutePoint, RoutePoint];

/**
 * A vertical run at `x` between `yTop` and `yBottom` passes through an obstacle's open interior.
 */
export const verticalBlocked = (x: number, yTop: number, yBottom: number, obstacles: readonly RouteBox[]): boolean =>
  obstacles.some(
    (box) => x > box.x && x < box.x + box.width && Math.max(box.y, yTop) < Math.min(box.y + box.height, yBottom) - 1e-6,
  );

export const horizontalBlocked = (y: number, xLeft: number, xRight: number, obstacles: readonly RouteBox[]): boolean =>
  obstacles.some(
    (box) => y > box.y && y < box.y + box.height && Math.max(box.x, xLeft) < Math.min(box.x + box.width, xRight) - 1e-6,
  );

const simplify = (points: readonly RoutePoint[]): readonly RoutePoint[] => {
  const out: RoutePoint[] = [];
  for (const point of points) {
    const a = out.at(-2);
    const b = out.at(-1);
    if (a !== undefined && b !== undefined && a.x === b.x && b.x === point.x) {
      out[out.length - 1] = point;
      continue;
    }
    if (a !== undefined && b !== undefined && a.y === b.y && b.y === point.y) {
      out[out.length - 1] = point;
      continue;
    }
    if (b !== undefined && b.x === point.x && b.y === point.y) continue;
    out.push(point);
  }
  return out;
};

const segmentsOf = (points: readonly RoutePoint[]): readonly RouteSegment[] =>
  points.slice(1).map((point, i) => [points[i]!, point] as const);

/** Whether two axis-aligned segments cross at a point interior to both (a shared endpoint does not count). */
const segmentsCross = (a: RouteSegment, b: RouteSegment): boolean => {
  const [a1, a2] = a;
  const [b1, b2] = b;
  const aVertical = a1.x === a2.x;
  const bVertical = b1.x === b2.x;
  if (aVertical === bVertical) return false; // parallel axis-aligned segments never "cross" here; collinear overlap is a separate concern (route-nudge.ts)
  const [v1, v2, h1, h2] = aVertical ? [a1, a2, b1, b2] : [b1, b2, a1, a2];
  const x = v1.x;
  const y = h1.y;
  const vTop = Math.min(v1.y, v2.y);
  const vBottom = Math.max(v1.y, v2.y);
  const hLeft = Math.min(h1.x, h2.x);
  const hRight = Math.max(h1.x, h2.x);
  return x > hLeft && x < hRight && y > vTop && y < vBottom;
};

/** How many of `avoid`'s segments a candidate polyline would cross. */
export const crossingsAgainst = (points: readonly RoutePoint[], avoid: readonly RouteSegment[]): number => {
  if (avoid.length === 0) return 0;
  let count = 0;
  for (const segment of segmentsOf(points)) for (const other of avoid) if (segmentsCross(segment, other)) count++;
  return count;
};

/** Two parallel runs closer than this share one visual lane. */
const PARALLEL_EPSILON = 4;
/** Ignore a shared run too short to read as the same lane (a port stub, not a corridor). */
const MIN_PARALLEL_OVERLAP = 8;

const parallelOverlapAt = (a: RouteSegment, b: RouteSegment, epsilon: number): number => {
  const [a1, a2] = a;
  const [b1, b2] = b;
  const aVertical = a1.x === a2.x;
  if (aVertical !== (b1.x === b2.x)) return 0;
  if (aVertical) {
    if (Math.abs(a1.x - b1.x) > epsilon) return 0;
    return Math.max(
      0,
      Math.min(Math.max(a1.y, a2.y), Math.max(b1.y, b2.y)) - Math.max(Math.min(a1.y, a2.y), Math.min(b1.y, b2.y)),
    );
  }
  if (Math.abs(a1.y - b1.y) > epsilon) return 0;
  return Math.max(
    0,
    Math.min(Math.max(a1.x, a2.x), Math.max(b1.x, b2.x)) - Math.max(Math.min(a1.x, a2.x), Math.min(b1.x, b2.x)),
  );
};

const parallelOverlap = (a: RouteSegment, b: RouteSegment): number => parallelOverlapAt(a, b, PARALLEL_EPSILON);

/**
 * How much of a candidate's length would share a lane with an already-routed edge: two lines drawn in the same lane
 * read as one stroke, so this is the tie-break right after crossings.
 */
export const parallelOverlapAgainst = (points: readonly RoutePoint[], avoid: readonly RouteSegment[]): number => {
  if (avoid.length === 0) return 0;
  let shared = 0;
  for (const segment of segmentsOf(points)) {
    for (const other of avoid) {
      const overlap = parallelOverlap(segment, other);
      if (overlap > MIN_PARALLEL_OVERLAP) shared += overlap;
    }
  }
  return shared;
};

type SegmentBounds = { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number };

const boundsOf = ([a, b]: RouteSegment): SegmentBounds => ({
  minX: Math.min(a.x, b.x),
  maxX: Math.max(a.x, b.x),
  minY: Math.min(a.y, b.y),
  maxY: Math.max(a.y, b.y),
});

const boundsOverlap = (a: SegmentBounds, b: SegmentBounds): boolean =>
  a.maxX >= b.minX && b.maxX >= a.minX && a.maxY >= b.minY && b.maxY >= a.minY;

const costsAgainst = (
  points: readonly RoutePoint[],
  avoid: readonly RouteSegment[],
  avoidBounds: readonly SegmentBounds[],
): { readonly crossings: number; readonly parallel: number } => {
  if (avoid.length === 0) return { crossings: 0, parallel: 0 };
  let crossings = 0;
  let parallel = 0;
  for (const segment of segmentsOf(points)) {
    const bounds = boundsOf(segment);
    for (let index = 0; index < avoid.length; index++) {
      // Most pairs on a large diagram are far apart; the bounds test is a
      // necessary condition for both a crossing and a shared lane, so it can
      // discard them before either exact test.
      if (!boundsOverlap(bounds, avoidBounds[index]!)) continue;
      const other = avoid[index]!;
      if (segmentsCross(segment, other)) crossings++;
      const overlap = parallelOverlap(segment, other);
      if (overlap > MIN_PARALLEL_OVERLAP) parallel += overlap;
    }
  }
  return { crossings, parallel };
};

/**
 * Candidate coordinates for a 2-bend detour's middle run: every obstacle whose span on the other axis overlaps that
 * run contributes its two edges on the run's axis (a lane beside itself, already a full `margin` off its true border,
 * since `obstacles` here is margin-inflated). Lanes come from the packed boxes themselves, not a pixel grid.
 */
const laneCandidates = (
  rangeLow: number,
  rangeHigh: number,
  obstacles: readonly RouteBox[],
  perpendicular: 'x' | 'y',
): readonly number[] => {
  const set = new Set<number>();
  for (const box of obstacles) {
    const overlaps =
      perpendicular === 'x'
        ? box.y < rangeHigh && box.y + box.height > rangeLow
        : box.x < rangeHigh && box.x + box.width > rangeLow;
    if (!overlaps) continue;
    if (perpendicular === 'x') {
      set.add(box.x);
      set.add(box.x + box.width);
    } else {
      set.add(box.y);
      set.add(box.y + box.height);
    }
  }
  return [...set];
};

/**
 * Lanes a clear gap outside a soft outline's border: frames are not obstacles (a cross-context line has to cross
 * them), but running along one of their borders is still not allowed.
 */
const outlineLaneCandidates = (
  rangeLow: number,
  rangeHigh: number,
  outlines: readonly RouteBox[],
  perpendicular: 'x' | 'y',
  clearance: number,
): readonly number[] => {
  const set = new Set<number>();
  for (const box of outlines) {
    const overlaps =
      perpendicular === 'x'
        ? box.y < rangeHigh && box.y + box.height > rangeLow
        : box.x < rangeHigh && box.x + box.width > rangeLow;
    if (!overlaps) continue;
    if (perpendicular === 'x') {
      set.add(box.x - clearance);
      set.add(box.x + box.width + clearance);
    } else {
      set.add(box.y - clearance);
      set.add(box.y + box.height + clearance);
    }
  }
  return [...set];
};

/** The clearance `outlineLaneCandidates` keeps from a frame/table border — wider than the hug threshold so the lane is visibly clear. */
const OUTLINE_LANE_CLEARANCE = 14;

const laneCandidatesWithOutlines = (
  rangeLow: number,
  rangeHigh: number,
  obstacles: readonly RouteBox[],
  outlines: readonly RouteBox[],
  perpendicular: 'x' | 'y',
): readonly number[] => [
  ...new Set([
    ...laneCandidates(rangeLow, rangeHigh, obstacles, perpendicular),
    ...outlineLaneCandidates(rangeLow, rangeHigh, outlines, perpendicular, OUTLINE_LANE_CLEARANCE),
  ]),
];

type ShapeCandidate = { readonly points: readonly RoutePoint[]; readonly length: number };

type RankedCandidate = ShapeCandidate & {
  readonly crossings: number;
  readonly parallel: number;
  readonly hugs: boolean;
  /** A segment runs on (within 1.5px of) an outline border: the zero-gap failure, stricter than `hugs`. */
  readonly contact: boolean;
};

const CONTACT_EPSILON = 1.5;

const bordersOf = (box: RouteBox): readonly RouteSegment[] => [
  [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
  ],
  [
    { x: box.x, y: box.y + box.height },
    { x: box.x + box.width, y: box.y + box.height },
  ],
  [
    { x: box.x, y: box.y },
    { x: box.x, y: box.y + box.height },
  ],
  [
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
  ],
];

/** Hug and zero-gap contact against every outline, in one pass over the borders. */
const outlineCosts = (
  points: readonly RoutePoint[],
  outlines: readonly RouteBox[],
): { readonly hugs: boolean; readonly contact: boolean } => {
  let hugs = false;
  let contact = false;
  for (const box of outlines) {
    for (const border of bordersOf(box)) {
      for (const segment of segmentsOf(points)) {
        const overlap = parallelOverlapAt(segment, border, OUTLINE_HUG_CLEARANCE);
        if (overlap > MIN_HUG_OVERLAP) hugs = true;
        if (overlap > 1 && parallelOverlapAt(segment, border, CONTACT_EPSILON) > 1) contact = true;
        if (hugs && contact) return { hugs, contact };
      }
    }
  }
  return { hugs, contact };
};

const rankCandidate = (
  candidate: ShapeCandidate,
  avoid: readonly RouteSegment[],
  avoidBounds: readonly SegmentBounds[],
  outlines: readonly RouteBox[],
): RankedCandidate => {
  const costs = costsAgainst(candidate.points, avoid, avoidBounds);
  const { hugs, contact } = outlineCosts(candidate.points, outlines);
  return { ...candidate, crossings: costs.crossings, parallel: costs.parallel, hugs, contact };
};

/**
 * The candidate ranking: a zero-gap border contact is never acceptable; then fewer line-line crossings; then less
 * shared-lane length (colour alone cannot separate two lines); then less border-hugging; and finally the shorter
 * route. Length is a tie-break, never a reason to add a crossing.
 */
const betterCandidate = (a: RankedCandidate, b: RankedCandidate): boolean => {
  if (a.contact !== b.contact) return !a.contact;
  if (a.crossings !== b.crossings) return a.crossings < b.crossings;
  if (a.parallel !== b.parallel) return a.parallel < b.parallel;
  if (a.hugs !== b.hugs) return !a.hugs;
  return a.length < b.length;
};

const manhattanLength = (points: readonly RoutePoint[]): number =>
  segmentsOf(points).reduce((sum, [a, b]) => sum + Math.abs(a.x - b.x) + Math.abs(a.y - b.y), 0);

const horizontalVerticalHorizontal = (
  start: RoutePoint,
  end: RoutePoint,
  laneBoxes: readonly RouteBox[],
  blocked: readonly RouteBox[],
  outlines: readonly RouteBox[],
): readonly ShapeCandidate[] => {
  const midXs = laneCandidatesWithOutlines(
    Math.min(start.y, end.y),
    Math.max(start.y, end.y),
    laneBoxes,
    outlines,
    'x',
  );
  const out: ShapeCandidate[] = [];
  for (const midX of midXs) {
    const leg1Clear = !horizontalBlocked(start.y, Math.min(start.x, midX), Math.max(start.x, midX), blocked);
    const leg2Clear = !verticalBlocked(midX, Math.min(start.y, end.y), Math.max(start.y, end.y), blocked);
    const leg3Clear = !horizontalBlocked(end.y, Math.min(midX, end.x), Math.max(midX, end.x), blocked);
    if (!leg1Clear || !leg2Clear || !leg3Clear) continue;
    const points = simplify([start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]);
    out.push({ points, length: manhattanLength(points) });
  }
  return out;
};

const verticalHorizontalVertical = (
  start: RoutePoint,
  end: RoutePoint,
  laneBoxes: readonly RouteBox[],
  blocked: readonly RouteBox[],
  outlines: readonly RouteBox[],
): readonly ShapeCandidate[] => {
  const midYs = laneCandidatesWithOutlines(
    Math.min(start.x, end.x),
    Math.max(start.x, end.x),
    laneBoxes,
    outlines,
    'y',
  );
  const out: ShapeCandidate[] = [];
  for (const midY of midYs) {
    const leg1Clear = !verticalBlocked(start.x, Math.min(start.y, midY), Math.max(start.y, midY), blocked);
    const leg2Clear = !horizontalBlocked(midY, Math.min(start.x, end.x), Math.max(start.x, end.x), blocked);
    const leg3Clear = !verticalBlocked(end.x, Math.min(midY, end.y), Math.max(midY, end.y), blocked);
    if (!leg1Clear || !leg2Clear || !leg3Clear) continue;
    const points = simplify([start, { x: start.x, y: midY }, { x: end.x, y: midY }, end]);
    out.push({ points, length: manhattanLength(points) });
  }
  return out;
};

const pickBest = (
  candidates: readonly ShapeCandidate[],
  avoid: readonly RouteSegment[],
  outlines: readonly RouteBox[],
): RankedCandidate | null => {
  // The same `avoid` list is scanned by every candidate; build its bounds once.
  const avoidBounds = avoid.map(boundsOf);
  let best: RankedCandidate | null = null;
  for (const candidate of candidates) {
    const ranked = rankCandidate(candidate, avoid, avoidBounds, outlines);
    if (best === null || betterCandidate(ranked, best)) best = ranked;
  }
  return best;
};

/**
 * The 2-bend lane detour: both bend orientations, the best of both by `pickBest`'s order. `null` when neither found a
 * clear candidate, in which case the caller falls back to `rareFallbackRoute`.
 */
const laneDetour = (
  start: RoutePoint,
  end: RoutePoint,
  laneBoxes: readonly RouteBox[],
  blocked: readonly RouteBox[],
  avoid: readonly RouteSegment[],
  outlines: readonly RouteBox[],
): RankedCandidate | null =>
  pickBest(
    [
      ...horizontalVerticalHorizontal(start, end, laneBoxes, blocked, outlines),
      ...verticalHorizontalVertical(start, end, laneBoxes, blocked, outlines),
    ],
    avoid,
    outlines,
  );

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/**
 * The correctness net for the rare case `laneDetour` finds nothing: a plain BFS over a coordinate-compressed grid
 * built from the obstacles near `start`/`end`. It only has to guarantee that *a* clear route exists; which clear route
 * reads best is already decided above whenever a lane exists at all.
 *
 * The window is grown to fully contain every obstacle that pokes into the initial `start`/`end`-centered buffer: one
 * clamped to the window edge would look like it fills the window with no lane around it, disconnecting the grid.
 */
const rareFallbackRoute = (
  start: RoutePoint,
  end: RoutePoint,
  obstacles: readonly RouteBox[],
  margin: number,
): readonly RoutePoint[] | null => {
  const seedBuffer = Math.max(margin * 4, 160);
  const seedLeft = Math.min(start.x, end.x) - seedBuffer;
  const seedRight = Math.max(start.x, end.x) + seedBuffer;
  const seedTop = Math.min(start.y, end.y) - seedBuffer;
  const seedBottom = Math.max(start.y, end.y) + seedBuffer;
  const seed = obstacles.filter(
    (box) => box.x < seedRight && box.x + box.width > seedLeft && box.y < seedBottom && box.y + box.height > seedTop,
  );
  const edgeBuffer = Math.max(margin, 40);
  const left = Math.min(seedLeft, ...seed.map((box) => box.x - edgeBuffer));
  const right = Math.max(seedRight, ...seed.map((box) => box.x + box.width + edgeBuffer));
  const top = Math.min(seedTop, ...seed.map((box) => box.y - edgeBuffer));
  const bottom = Math.max(seedBottom, ...seed.map((box) => box.y + box.height + edgeBuffer));
  const relevant = obstacles.filter(
    (box) => box.x < right && box.x + box.width > left && box.y < bottom && box.y + box.height > top,
  );
  if (relevant.length > 120) return null;

  const xs = new Set([start.x, end.x, left, right]);
  const ys = new Set([start.y, end.y, top, bottom]);
  for (const box of relevant) {
    xs.add(clamp(box.x, left, right));
    xs.add(clamp(box.x + box.width, left, right));
    ys.add(clamp(box.y, top, bottom));
    ys.add(clamp(box.y + box.height, top, bottom));
  }
  const xList = [...xs].sort((a, b) => a - b);
  const yList = [...ys].sort((a, b) => a - b);
  const width = xList.length;
  const height = yList.length;
  const startX = xList.indexOf(start.x);
  const startY = yList.indexOf(start.y);
  const endX = xList.indexOf(end.x);
  const endY = yList.indexOf(end.y);
  if (startX < 0 || startY < 0 || endX < 0 || endY < 0) return null;

  const hClear: boolean[][] = Array.from({ length: width - 1 }, (_, xi) =>
    Array.from({ length: height }, (_, yi) => !horizontalBlocked(yList[yi]!, xList[xi]!, xList[xi + 1]!, relevant)),
  );
  const vClear: boolean[][] = Array.from({ length: width }, (_, xi) =>
    Array.from({ length: height - 1 }, (_, yi) => !verticalBlocked(xList[xi]!, yList[yi]!, yList[yi + 1]!, relevant)),
  );

  const encode = (xi: number, yi: number): number => xi * height + yi;
  const cellCount = width * height;
  const prev = new Int32Array(cellCount).fill(-1);
  const visited = new Uint8Array(cellCount);
  const startCell = encode(startX, startY);
  const endCell = encode(endX, endY);
  visited[startCell] = 1;
  const queue = [startCell];
  // `queue` grows while this iterates (`visit` below pushes onto it); a
  // `for...of` over an array re-reads `length` each step, so it still visits
  // cells appended during the loop — no separate read/write index needed.
  for (const current of queue) {
    if (current === endCell) break;
    const yi = current % height;
    const xi = (current - yi) / height;
    const visit = (nextXi: number, nextYi: number) => {
      const next = encode(nextXi, nextYi);
      if (visited[next]) return;
      visited[next] = 1;
      prev[next] = current;
      queue.push(next);
    };
    if (xi > 0 && hClear[xi - 1]?.[yi]) visit(xi - 1, yi);
    if (xi < width - 1 && hClear[xi]?.[yi]) visit(xi + 1, yi);
    if (yi > 0 && vClear[xi]?.[yi - 1]) visit(xi, yi - 1);
    if (yi < height - 1 && vClear[xi]?.[yi]) visit(xi, yi + 1);
  }
  if (!visited[endCell]) return null;

  const points: RoutePoint[] = [];
  let at = endCell;
  for (;;) {
    const yi = at % height;
    const xi = (at - yi) / height;
    points.push({ x: xList[xi]!, y: yList[yi]! });
    if (at === startCell) break;
    at = prev[at]!;
  }
  points.reverse();
  return simplify(points);
};

/**
 * Routes `start` to `end` around `obstacles` (inflated by `margin` on every side), trying the cheapest shape first.
 * Always returns at least `[start, end]`, even when no fully clear path was found: a crammed corner is a metric score
 * to drive down, not a crash.
 *
 * `avoid`: segments of edges already routed earlier in the same batch. They never block a shape — only `obstacles` do
 * that — but among equally clear shapes the one crossing fewer of them wins.
 *
 * `outlines`: every node's and frame's *true* box, used to prefer a non-hugging lane detour. Kept apart from `obstacles`
 * because the box worth not hugging is typically the edge's own table or frame, which `obstacles` excludes so the edge
 * is never blocked by the very card it leaves from.
 */
export const routeAroundObstacles = (
  start: RoutePoint,
  end: RoutePoint,
  obstacles: readonly RouteBox[],
  margin: number,
  avoid: readonly RouteSegment[] = [],
  outlines: readonly RouteBox[] = [],
  blocked: readonly RouteBox[] = [],
): readonly RoutePoint[] => {
  if (start.x === end.x && start.y === end.y) return [start, end];
  const inflated = obstacles.map((box) => ({
    x: box.x - margin,
    y: box.y - margin,
    width: box.width + margin * 2,
    height: box.height + margin * 2,
  }));
  // Boxes the route must never enter at all, with no margin applied: the edge's own card(s), deliberately absent from
  // `obstacles` so the port escape stub is not blocked. `inflated` still supplies lane candidates.
  const solid = blocked.length === 0 ? inflated : [...inflated, ...blocked];

  if (start.x === end.x) {
    if (!verticalBlocked(start.x, Math.min(start.y, end.y), Math.max(start.y, end.y), solid)) {
      if (!routeHugsOutline([start, end], outlines)) return [start, end];
    }
  } else if (start.y === end.y) {
    if (!horizontalBlocked(start.y, Math.min(start.x, end.x), Math.max(start.x, end.x), solid)) {
      if (!routeHugsOutline([start, end], outlines)) return [start, end];
    }
  }

  const horizontalFirst = { x: end.x, y: start.y };
  const verticalFirst = { x: start.x, y: end.y };
  const freeVia = (corner: RoutePoint): boolean => {
    const leg1 =
      corner.y === start.y
        ? !horizontalBlocked(start.y, Math.min(start.x, corner.x), Math.max(start.x, corner.x), solid)
        : !verticalBlocked(start.x, Math.min(start.y, corner.y), Math.max(start.y, corner.y), solid);
    const leg2 =
      corner.y === end.y
        ? !horizontalBlocked(end.y, Math.min(corner.x, end.x), Math.max(corner.x, end.x), solid)
        : !verticalBlocked(end.x, Math.min(corner.y, end.y), Math.max(corner.y, end.y), solid);
    return leg1 && leg2;
  };
  const candidates: ShapeCandidate[] = [];
  const addCandidate = (points: readonly RoutePoint[]): void => {
    candidates.push({ points, length: manhattanLength(points) });
  };
  if (start.x === end.x) {
    if (!verticalBlocked(start.x, Math.min(start.y, end.y), Math.max(start.y, end.y), solid))
      addCandidate([start, end]);
  } else if (start.y === end.y) {
    if (!horizontalBlocked(start.y, Math.min(start.x, end.x), Math.max(start.x, end.x), solid))
      addCandidate([start, end]);
  }
  // Tried in this order because it measurably reduces edge-edge crossings on the bench's fixture corpus: ER cards read
  // wider than tall, so two lines leaving nearby ports separate sooner when each drops into its own lane first. It is
  // still only a tie-break: `pickBest` ranks crossings first and keeps insertion order only when every cost is equal.
  if (freeVia(verticalFirst)) addCandidate(simplify([start, verticalFirst, end]));
  if (freeVia(horizontalFirst)) addCandidate(simplify([start, horizontalFirst, end]));

  const bestShape = pickBest(candidates, avoid, outlines);
  if (bestShape !== null && !bestShape.contact && !bestShape.hugs) return bestShape.points;

  // A zero-gap or hugging plain shape is not good enough while the lane search can find a cleaner 2-bend route;
  // comparing with `betterCandidate` keeps the ranking (crossings above hugging) intact.
  const lane = laneDetour(start, end, inflated, solid, avoid, outlines);
  if (lane !== null && (bestShape === null || betterCandidate(lane, bestShape))) return lane.points;
  if (bestShape !== null) return bestShape.points;
  return rareFallbackRoute(start, end, solid, margin) ?? simplify([start, horizontalFirst, end]);
};
