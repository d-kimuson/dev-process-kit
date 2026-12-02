/**
 * A layout-complexity score: a single pure function from final, already-drawn geometry to a breakdown of what makes
 * a layout hard to read, plus a weighted total.
 *
 * Callers must pass the *actual* drawn polylines (e.g. the ER view's `relationRoute` output), not the layout engine's
 * raw ranks-and-ports route: a score over anything else would not reflect what the reader sees.
 */

export type MetricBox = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
export type MetricPoint = { readonly x: number; readonly y: number };
/**
 * One edge's actual drawn route: an ordered polyline from one port to another. `from`/`to` are the node ids it
 * joins, named rather than inferred from where the polyline starts, so an edge is never charged for passing
 * through its own endpoint.
 */
export type MetricEdge = {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly points: readonly MetricPoint[];
};

export type LayoutGeometry = {
  readonly nodes: readonly { readonly id: string; readonly box: MetricBox }[];
  readonly edges: readonly MetricEdge[];
  /**
   * Frame boxes an edge may legitimately cross when it joins a node inside that very frame. Anything else an
   * edge's segments cross counts as a frame violation.
   */
  readonly frames?: readonly { readonly id: string; readonly box: MetricBox; readonly members: readonly string[] }[];
};

export type MetricBreakdown = {
  readonly crossings: number;
  readonly edgeThroughNode: { readonly incidents: number; readonly length: number };
  readonly frameViolations: number;
  readonly totalEdgeLength: number;
  readonly totalBends: number;
  /** Must be 0 for a valid layout. */
  readonly overlaps: number;
  /**
   * Two different edges' segments (or an edge's segment and a frame's border) running along the same line for a
   * shared stretch: a reader cannot tell two lines apart where they coincide, so this is charged even where no
   * segment technically "crosses" another.
   */
  readonly collinearOverlap: { readonly incidents: number; readonly length: number };
  /**
   * An edge segment running parallel to, and within `OUTLINE_HUG_CLEARANCE` of, a node's or a frame's border for
   * more than `MIN_HUG_OVERLAP`: drawn so close to an outline it reads as traced on top of it. A box the edge's own
   * endpoint sits inside counts too — hugging its own card's or its own frame's border is the bug this guards
   * against.
   */
  readonly outlineHugging: { readonly incidents: number; readonly length: number };
  readonly aspectDeviation: number;
  readonly wastedArea: number;
};

export type MetricResult = MetricBreakdown & { readonly total: number };

/**
 * Weight of each breakdown term in the combined score, tuned so hard violations dominate and cosmetics tie-break.
 * One added crossing costs roughly ten times a `collinearOverlap` incident, so trading crossings for collinear
 * overlap does not pay: crossings are the readability complaint readers name.
 */
export const METRIC_WEIGHTS: Readonly<Record<keyof MetricBreakdown, number>> = {
  crossings: 100,
  edgeThroughNode: 30, // per incident; the length inside is charged per pixel below
  frameViolations: 20,
  totalEdgeLength: 0.01,
  totalBends: 2,
  overlaps: 10_000, // a hard invariant: any overlap must dominate every other term
  aspectDeviation: 40,
  wastedArea: 60,
  collinearOverlap: 10, // per incident; the shared length is charged per pixel below
  outlineHugging: 15, // per incident; the hugging length is charged per pixel below
};
/** Per-pixel charge for an edge's total length spent inside node boxes it does not join. */
const EDGE_THROUGH_NODE_LENGTH_WEIGHT = 0.05;
/** Per-pixel charge for a shared collinear run. */
const COLLINEAR_OVERLAP_LENGTH_WEIGHT = 0.04;
/** Per-pixel charge for an outline-hugging run, same scale as `COLLINEAR_OVERLAP_LENGTH_WEIGHT`. */
const OUTLINE_HUG_LENGTH_WEIGHT = 0.04;
/** How close two segments' constant coordinates must be to count as running along the same line: not only exactly
 * equal, since a near-exact hug against a frame border reads the same way to an eye. */
const COLLINEAR_EPSILON = 1.5;
/** Ignore an overlap this short or shorter: two lines merely touching at a shared port is not the readability problem
 * this term targets. */
const MIN_COLLINEAR_OVERLAP = 1;
/**
 * How close a segment must run to a node's or frame's border, parallel to it, to read as hugging that outline: wider
 * than `COLLINEAR_EPSILON`, since the problem is "drawn right next to the border", not only "drawn exactly on it".
 */
export const OUTLINE_HUG_CLEARANCE = 6;
/**
 * Ignore a hug this short or shorter: a port sits exactly on its own card's border, so the short stub leaving it is
 * technically within `OUTLINE_HUG_CLEARANCE` of that border for a few px.
 */
export const MIN_HUG_OVERLAP = 12;

const segments = (points: readonly MetricPoint[]): readonly (readonly [MetricPoint, MetricPoint])[] =>
  points.slice(1).map((point, i) => [points[i]!, point] as const);

const boxesOverlap = (a: MetricBox, b: MetricBox): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const isNested = (inner: MetricBox, outer: MetricBox): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

/** Whether two axis-aligned segments cross at a point interior to both (touching at a shared endpoint does not count). */
const segmentsCross = (a: readonly [MetricPoint, MetricPoint], b: readonly [MetricPoint, MetricPoint]): boolean => {
  const [a1, a2] = a;
  const [b1, b2] = b;
  const aVertical = a1.x === a2.x;
  const bVertical = b1.x === b2.x;
  if (aVertical === bVertical) return false; // parallel axis-aligned segments never "cross" in the sense scored here
  const [v1, v2, h1, h2] = aVertical ? [a1, a2, b1, b2] : [b1, b2, a1, a2];
  const x = v1.x;
  const y = h1.y;
  const vTop = Math.min(v1.y, v2.y);
  const vBottom = Math.max(v1.y, v2.y);
  const hLeft = Math.min(h1.x, h2.x);
  const hRight = Math.max(h1.x, h2.x);
  return x > hLeft && x < hRight && y > vTop && y < vBottom;
};

const segmentLengthInBox = (a: MetricPoint, b: MetricPoint, box: MetricBox): number => {
  if (a.x === b.x) {
    const x = a.x;
    if (x <= box.x || x >= box.x + box.width) return 0;
    const top = Math.max(Math.min(a.y, b.y), box.y);
    const bottom = Math.min(Math.max(a.y, b.y), box.y + box.height);
    return Math.max(0, bottom - top);
  }
  const y = a.y;
  if (y <= box.y || y >= box.y + box.height) return 0;
  const left = Math.max(Math.min(a.x, b.x), box.x);
  const right = Math.min(Math.max(a.x, b.x), box.x + box.width);
  return Math.max(0, right - left);
};

const segmentLength = (a: MetricPoint, b: MetricPoint): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

const collinearOverlapLength = (
  a: readonly [MetricPoint, MetricPoint],
  b: readonly [MetricPoint, MetricPoint],
): number => {
  const [a1, a2] = a;
  const [b1, b2] = b;
  const aVertical = a1.x === a2.x;
  const bVertical = b1.x === b2.x;
  if (aVertical !== bVertical) return 0;
  if (aVertical) {
    if (Math.abs(a1.x - b1.x) > COLLINEAR_EPSILON) return 0;
    const aTop = Math.min(a1.y, a2.y);
    const aBottom = Math.max(a1.y, a2.y);
    const bTop = Math.min(b1.y, b2.y);
    const bBottom = Math.max(b1.y, b2.y);
    return Math.max(0, Math.min(aBottom, bBottom) - Math.max(aTop, bTop));
  }
  if (Math.abs(a1.y - b1.y) > COLLINEAR_EPSILON) return 0;
  const aLeft = Math.min(a1.x, a2.x);
  const aRight = Math.max(a1.x, a2.x);
  const bLeft = Math.min(b1.x, b2.x);
  const bRight = Math.max(b1.x, b2.x);
  return Math.max(0, Math.min(aRight, bRight) - Math.max(aLeft, bLeft));
};

const nearLineOverlapLength = (
  a: readonly [MetricPoint, MetricPoint],
  b: readonly [MetricPoint, MetricPoint],
  clearance: number,
): number => {
  const [a1, a2] = a;
  const [b1, b2] = b;
  const aVertical = a1.x === a2.x;
  const bVertical = b1.x === b2.x;
  if (aVertical !== bVertical) return 0;
  if (aVertical) {
    if (Math.abs(a1.x - b1.x) > clearance) return 0;
    const aTop = Math.min(a1.y, a2.y);
    const aBottom = Math.max(a1.y, a2.y);
    const bTop = Math.min(b1.y, b2.y);
    const bBottom = Math.max(b1.y, b2.y);
    return Math.max(0, Math.min(aBottom, bBottom) - Math.max(aTop, bTop));
  }
  if (Math.abs(a1.y - b1.y) > clearance) return 0;
  const aLeft = Math.min(a1.x, a2.x);
  const aRight = Math.max(a1.x, a2.x);
  const bLeft = Math.min(b1.x, b2.x);
  const bRight = Math.max(b1.x, b2.x);
  return Math.max(0, Math.min(aRight, bRight) - Math.max(aLeft, bLeft));
};

const borderSegmentsOf = (box: MetricBox): readonly (readonly [MetricPoint, MetricPoint])[] => [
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

/**
 * Whether `points` hugs any of `boxes`' borders for more than `MIN_HUG_OVERLAP`. Exported for `view.ts`'s port-side
 * selection, which only searches a relation's alternative sides when its plain route would hug something.
 */
export const routeHugsOutline = (points: readonly MetricPoint[], boxes: readonly MetricBox[]): boolean =>
  boxes.some((box) =>
    borderSegmentsOf(box).some((border) =>
      segments(points).some((seg) => nearLineOverlapLength(seg, border, OUTLINE_HUG_CLEARANCE) > MIN_HUG_OVERLAP),
    ),
  );

const bendsOf = (points: readonly MetricPoint[]): number => Math.max(0, points.length - 2);

export const scoreLayout = (geometry: LayoutGeometry): MetricResult => {
  const edgeList = geometry.edges;

  let crossings = 0;
  for (let i = 0; i < edgeList.length; i++) {
    const a = edgeList[i]!;
    const aSegs = segments(a.points);
    for (let j = i + 1; j < edgeList.length; j++) {
      const b = edgeList[j]!;
      const bSegs = segments(b.points);
      for (const segA of aSegs) for (const segB of bSegs) if (segmentsCross(segA, segB)) crossings++;
    }
  }

  let collinearIncidents = 0;
  let collinearLength = 0;
  for (let i = 0; i < edgeList.length; i++) {
    const aSegs = segments(edgeList[i]!.points);
    for (let j = i + 1; j < edgeList.length; j++) {
      const bSegs = segments(edgeList[j]!.points);
      for (const segA of aSegs) {
        for (const segB of bSegs) {
          const overlap = collinearOverlapLength(segA, segB);
          if (overlap > MIN_COLLINEAR_OVERLAP) {
            collinearIncidents++;
            collinearLength += overlap;
          }
        }
      }
    }
  }
  for (const frame of geometry.frames ?? []) {
    const borders = borderSegmentsOf(frame.box);
    for (const edge of edgeList) {
      for (const seg of segments(edge.points)) {
        for (const border of borders) {
          const overlap = collinearOverlapLength(seg, border);
          if (overlap > MIN_COLLINEAR_OVERLAP) {
            collinearIncidents++;
            collinearLength += overlap;
          }
        }
      }
    }
  }

  let outlineHugIncidents = 0;
  let outlineHugLength = 0;
  const outlineBoxes = [...geometry.nodes.map((n) => n.box), ...(geometry.frames ?? []).map((f) => f.box)];
  for (const box of outlineBoxes) {
    const borders = borderSegmentsOf(box);
    for (const edge of edgeList) {
      for (const seg of segments(edge.points)) {
        for (const border of borders) {
          const overlap = nearLineOverlapLength(seg, border, OUTLINE_HUG_CLEARANCE);
          if (overlap > MIN_HUG_OVERLAP) {
            outlineHugIncidents++;
            outlineHugLength += overlap;
          }
        }
      }
    }
  }

  let edgeThroughNodeIncidents = 0;
  let edgeThroughNodeLength = 0;
  for (const node of geometry.nodes) {
    for (const edge of edgeList) {
      if (edge.from === node.id || edge.to === node.id) continue;
      const segs = segments(edge.points);
      let lengthInside = 0;
      for (const [a, b] of segs) lengthInside += segmentLengthInBox(a, b, node.box);
      if (lengthInside > 0) {
        edgeThroughNodeIncidents++;
        edgeThroughNodeLength += lengthInside;
      }
    }
  }

  let frameViolations = 0;
  for (const frame of geometry.frames ?? []) {
    const members = new Set(frame.members);
    for (const edge of edgeList) {
      if (members.has(edge.from) || members.has(edge.to)) continue;
      const segs = segments(edge.points);
      const crossesFrame = segs.some(([a, b]) => segmentLengthInBox(a, b, frame.box) > 0);
      if (crossesFrame) frameViolations++;
    }
  }

  let totalEdgeLength = 0;
  let totalBends = 0;
  for (const edge of edgeList) {
    totalBends += bendsOf(edge.points);
    for (const [a, b] of segments(edge.points)) totalEdgeLength += segmentLength(a, b);
  }

  let overlaps = 0;
  const allBoxes = [
    ...geometry.nodes.map((n) => ({ kind: 'node' as const, box: n.box })),
    ...(geometry.frames ?? []).map((f) => ({ kind: 'frame' as const, box: f.box })),
  ];
  for (let i = 0; i < allBoxes.length; i++) {
    for (let j = i + 1; j < allBoxes.length; j++) {
      const a = allBoxes[i]!;
      const b = allBoxes[j]!;
      if (a.kind === 'node' && b.kind === 'node' && boxesOverlap(a.box, b.box)) overlaps++;
      else if (a.kind !== b.kind && boxesOverlap(a.box, b.box) && !isNested(a.box, b.box) && !isNested(b.box, a.box))
        overlaps++;
    }
  }

  const left = Math.min(...geometry.nodes.map((n) => n.box.x));
  const top = Math.min(...geometry.nodes.map((n) => n.box.y));
  const right = Math.max(...geometry.nodes.map((n) => n.box.x + n.box.width));
  const bottom = Math.max(...geometry.nodes.map((n) => n.box.y + n.box.height));
  const boundWidth = Math.max(1, right - left);
  const boundHeight = Math.max(1, bottom - top);
  const aspectDeviation = Math.abs(boundWidth / boundHeight - 1.6);
  const coveredArea = geometry.nodes.reduce((sum, n) => sum + n.box.width * n.box.height, 0);
  const boundArea = boundWidth * boundHeight;
  const wastedArea = boundArea === 0 ? 0 : Math.max(0, 1 - coveredArea / boundArea);

  const breakdown: MetricBreakdown = {
    crossings,
    edgeThroughNode: { incidents: edgeThroughNodeIncidents, length: edgeThroughNodeLength },
    frameViolations,
    totalEdgeLength,
    totalBends,
    overlaps,
    aspectDeviation,
    wastedArea,
    collinearOverlap: { incidents: collinearIncidents, length: collinearLength },
    outlineHugging: { incidents: outlineHugIncidents, length: outlineHugLength },
  };
  const total =
    breakdown.crossings * METRIC_WEIGHTS.crossings +
    breakdown.edgeThroughNode.incidents * METRIC_WEIGHTS.edgeThroughNode +
    breakdown.edgeThroughNode.length * EDGE_THROUGH_NODE_LENGTH_WEIGHT +
    breakdown.frameViolations * METRIC_WEIGHTS.frameViolations +
    breakdown.totalEdgeLength * METRIC_WEIGHTS.totalEdgeLength +
    breakdown.totalBends * METRIC_WEIGHTS.totalBends +
    breakdown.overlaps * METRIC_WEIGHTS.overlaps +
    breakdown.aspectDeviation * METRIC_WEIGHTS.aspectDeviation +
    breakdown.wastedArea * METRIC_WEIGHTS.wastedArea +
    breakdown.collinearOverlap.incidents * METRIC_WEIGHTS.collinearOverlap +
    breakdown.collinearOverlap.length * COLLINEAR_OVERLAP_LENGTH_WEIGHT +
    breakdown.outlineHugging.incidents * METRIC_WEIGHTS.outlineHugging +
    breakdown.outlineHugging.length * OUTLINE_HUG_LENGTH_WEIGHT;

  return { ...breakdown, total };
};
