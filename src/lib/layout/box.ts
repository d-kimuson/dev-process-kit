import type { LayoutPoint, PlacedNode } from './layered';

/** An axis-aligned box in the laid-out world: its top-left corner, width and height. */
export type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** One drawn run: where a segment starts and where it ends. */
export type Segment = readonly [LayoutPoint, LayoutPoint];

export const boxOf = (node: PlacedNode): Box => ({ x: node.x, y: node.y, width: node.width, height: node.height });

/** The box grown by `by` on every side. */
export const inflate = (box: Box, by: number): Box => ({
  x: box.x - by,
  y: box.y - by,
  width: box.width + by * 2,
  height: box.height + by * 2,
});

export const centreOf = (box: Box): LayoutPoint => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** Whether the two boxes share area once each is grown by `margin`, which defaults to none. */
export const overlaps = (a: Box, b: Box, margin = 0): boolean =>
  a.x < b.x + b.width + margin &&
  b.x < a.x + a.width + margin &&
  a.y < b.y + b.height + margin &&
  b.y < a.y + a.height + margin;

export const segmentsOf = (points: readonly LayoutPoint[]): readonly Segment[] =>
  points.slice(1).map((point, index) => [points[index]!, point] as const);

/** One run of a route, tagged with the route it belongs to: the axis it travels, the line it lies on, and its span. */
export type RouteRun = {
  readonly edge: string;
  readonly horizontal: boolean;
  readonly at: number;
  readonly lo: number;
  readonly hi: number;
};

export const runsOf = (edge: string, points: readonly LayoutPoint[]): RouteRun[] =>
  segmentsOf(points).map(([a, b]) =>
    a.y === b.y
      ? { edge, horizontal: true, at: a.y, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) }
      : { edge, horizontal: false, at: a.x, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) },
  );

/** Whether a segment reaches into the box's interior, widened by `margin`. */
export const segmentTouchesBox = ([a, b]: Segment, box: Box, margin = 0): boolean =>
  Math.max(a.x, b.x) > box.x - margin &&
  Math.min(a.x, b.x) < box.x + box.width + margin &&
  Math.max(a.y, b.y) > box.y - margin &&
  Math.min(a.y, b.y) < box.y + box.height + margin;

/** Whether a segment crosses the box's interior instead of running along its border. */
export const segmentEntersBox = ([a, b]: Segment, box: Box): boolean =>
  Math.max(a.x, b.x) > box.x + 0.01 &&
  Math.min(a.x, b.x) < box.x + box.width - 0.01 &&
  Math.max(a.y, b.y) > box.y + 0.01 &&
  Math.min(a.y, b.y) < box.y + box.height - 0.01;
