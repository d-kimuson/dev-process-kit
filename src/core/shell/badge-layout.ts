/**
 * A node wears its badges on its top-right corner like a notification count;
 * the author's own markup — prose, a table — would have its words covered that
 * way, so its badges sit in a gutter instead.
 */
import { sortBy } from 'es-toolkit/array';
import { clamp } from 'es-toolkit/math';

export type BadgeRect = {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
};

export type BadgeGroup = {
  readonly target: BadgeRect;
  readonly widths: readonly number[];
  /** The author's markup takes the gutter; a node inside a component takes the corner. */
  readonly gutter: boolean;
  /** Where a gutter badge lines up with the target's first line of text; the target's top without one. */
  readonly lineTop?: number;
};

export type BadgeLayer = {
  readonly width: number;
  readonly height: number;
  readonly badgeHeight: number;
};

export type BadgePoint = { readonly x: number; readonly y: number };

const GAP = 5;
const ROW_GAP = 4;
const OVERHANG = 8;
/** Between the right edge of the marked text and the gutter's column. */
const GUTTER_GAP = 12;

const cornerOf = (group: BadgeGroup, layer: BadgeLayer): BadgePoint[] => {
  const h = layer.badgeHeight;
  const start = group.target.right + OVERHANG;
  const limit = group.target.left - OVERHANG;
  const points: BadgePoint[] = [];
  let row = 0;
  let right = start;
  // The last badge is the rightmost of the bottom row; earlier ones go left, then up.
  for (let index = group.widths.length - 1; index >= 0; index -= 1) {
    const width = group.widths[index] ?? 0;
    if (right !== start && right - width < limit) {
      row += 1;
      right = start;
    }
    points[index] = { x: right - width, y: group.target.top - h / 2 - row * (h + ROW_GAP) };
    right -= width + GAP;
  }
  return points;
};

const gutterOf = (groups: readonly BadgeGroup[], layer: BadgeLayer): { points: BadgePoint[][]; bottom: number } => {
  const points: BadgePoint[][] = groups.map(() => []);
  const gutter = sortBy(
    groups.map((group, index) => ({ group, index })).filter(({ group }) => group.gutter),
    [({ group }) => group.target.top],
  );
  // One column for every mark, just right of the widest one: beside the text, however narrow the page keeps it.
  const column = Math.max(0, ...gutter.map(({ group }) => group.target.right)) + GUTTER_GAP;
  let free = Number.NEGATIVE_INFINITY;
  for (const { group, index } of gutter) {
    let top = Math.max(group.lineTop ?? group.target.top, free);
    points[index] = group.widths.map((width) => {
      const point = { x: Math.min(column, layer.width - width), y: top };
      top += layer.badgeHeight + ROW_GAP;
      return point;
    });
    free = top;
  }
  return { points, bottom: free - ROW_GAP };
};

/**
 * A stage shorter than the gutter grows to it, rather than piling the badges up
 * at its bottom.
 */
export const gutterBottom = (groups: readonly BadgeGroup[], layer: BadgeLayer): number =>
  Math.max(0, gutterOf(groups, layer).bottom);

export const layoutBadges = (groups: readonly BadgeGroup[], layer: BadgeLayer): BadgePoint[][] => {
  const gutter = gutterOf(groups, layer);
  const height = Math.max(layer.height, gutter.bottom);
  return groups.map((group, index) =>
    (group.gutter ? (gutter.points[index] ?? []) : cornerOf(group, layer)).map((point, badge) => ({
      x: clamp(point.x, 0, Math.max(0, layer.width - (group.widths[badge] ?? 0))),
      y: clamp(point.y, 0, Math.max(0, height - layer.badgeHeight)),
    })),
  );
};
