import type { LayoutPoint } from '../../../lib/layout/layered';

import { END_MARKERS, markerZone } from '../../../components/diagram/edge/glyphs';
import { inflate, overlaps, type Box } from '../../../lib/layout/box';
import { endFrame } from '../../../lib/layout/path-steps';

/**
 * A chip sits on its own link — that is what ties the two together without a
 * leader line. What a chip still lies on is reported with it, so the router can
 * give the link a lane with more room (see `withFacingRoutes`). Pure: routes
 * and what is already drawn in, one box per label out.
 */

export type LabelledRoute = {
  readonly id: string;
  readonly label: string;
  /** A second line under the label, set in the mono face (a C4 relationship's technology). */
  readonly detail?: string;
  readonly points: readonly LayoutPoint[];
};

export type LabelObstacles = {
  readonly cards: readonly Box[];
  readonly titles: readonly Box[];
  readonly frames: readonly Box[];
  readonly routes: readonly { readonly id: string; readonly points: readonly LayoutPoint[] }[];
};

/** Chip metrics, matching the link chip of each board's `styles.ts`. */
export const LINK_CHIP = {
  height: 20,
  tallHeight: 34,
  maxWidth: 176,
  minWidth: 48,
  padding: 9,
  fontSize: 11,
  detailFontSize: 10,
} as const;
/** Widths of a shortened chip, as a share of the label's full width, tried in turn until one fits. */
const SHORTENED = [0.75, 0.55, 0.4] as const;

/** Taken from the glyph the board draws, so the reserved box matches what is drawn. */
const ARROW = { length: END_MARKERS.arrow.reach, half: END_MARKERS.arrow.halfWidth } as const;
/** Gap between a link and a chip set beside it: clear of the arrowhead's width. */
const BESIDE_GAP = 7;
const STEP = 12;
/** Share of a link a chip may cover before it is moved beside the link. */
const COVER_LIMIT = 0.4;

const isWide = (char: string): boolean => (char.codePointAt(0) ?? 0) >= 0x2e80;

export const estimatedTextWidth = (text: string, wide: number, narrow: number): number => {
  let width = 0;
  for (const char of text) width += isWide(char) ? wide : narrow;
  return width;
};

/** Advance of a glyph in the UI's proportional face, as a share of the font size. */
const advanceOf = (char: string): number => {
  if (isWide(char)) return 1.03;
  if (/[mwMW@%]/.test(char)) return 0.92;
  if (/[A-Z0-9]/.test(char)) return 0.72;
  if (/[iljtfr\s.,:;!'|/()[\]-]/.test(char)) return 0.38;
  return 0.6;
};

const labelWidth = (label: string): number => {
  let width = 0;
  for (const char of label) width += advanceOf(char) * LINK_CHIP.fontSize;
  return width;
};

/** A mono glyph is 0.6 of the font size wide, a CJK one a full em. */
const detailWidth = (detail: string): number =>
  estimatedTextWidth(detail, LINK_CHIP.detailFontSize, LINK_CHIP.detailFontSize * 0.6);

const chipWidth = (text: number): number => Math.ceil(text) + LINK_CHIP.padding * 2 + 2;

export const linkChipWidth = (label: string, detail?: string): number =>
  Math.min(LINK_CHIP.maxWidth, chipWidth(Math.max(labelWidth(label), detail === undefined ? 0 : detailWidth(detail))));

/**
 * The chip sizes to try for `label`, best first: one line, two lines, then one line cut short.
 * A chip with a `detail` always has its two lines, so it only gets cut short.
 */
const chipSizes = (label: string, detail?: string): readonly { readonly width: number; readonly height: number }[] => {
  if (detail !== undefined) {
    const full = linkChipWidth(label, detail);
    const least = Math.min(full, LINK_CHIP.minWidth);
    return [
      { width: full, height: LINK_CHIP.tallHeight },
      ...SHORTENED.map((share) => ({ width: Math.max(least, Math.round(full * share)), height: LINK_CHIP.tallHeight })),
    ];
  }
  const full = linkChipWidth(label);
  const least = Math.min(full, LINK_CHIP.minWidth);
  // Lines break between any two glyphs, so the first takes a little over half.
  const wrapped = chipWidth(labelWidth(label) * 0.55 + LINK_CHIP.fontSize);
  return [
    { width: full, height: LINK_CHIP.height },
    ...(wrapped < full ? [{ width: Math.max(least, wrapped), height: LINK_CHIP.tallHeight }] : []),
    ...SHORTENED.map((share) => ({ width: Math.max(least, Math.round(full * share)), height: LINK_CHIP.height })),
  ];
};

const contains = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

const lengthOf = (points: readonly LayoutPoint[]): number =>
  points.slice(1).reduce((sum, point, index) => {
    const previous = points[index]!;
    return sum + Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y);
  }, 0);

const arrowBox = (points: readonly LayoutPoint[]): Box | null => {
  if (points.length < 2) return null;
  return markerZone(END_MARKERS.arrow, endFrame(points, 'end'));
};

const covered = (a: LayoutPoint, b: LayoutPoint, box: Box): number => {
  if (a.y === b.y) {
    if (a.y <= box.y || a.y >= box.y + box.height) return 0;
    return Math.max(0, Math.min(Math.max(a.x, b.x), box.x + box.width) - Math.max(Math.min(a.x, b.x), box.x));
  }
  if (a.x <= box.x || a.x >= box.x + box.width) return 0;
  return Math.max(0, Math.min(Math.max(a.y, b.y), box.y + box.height) - Math.max(Math.min(a.y, b.y), box.y));
};

const coveredLength = (points: readonly LayoutPoint[], box: Box): number =>
  points.slice(1).reduce((sum, point, index) => sum + covered(points[index]!, point, box), 0);

type Candidate = {
  readonly box: Box;
  readonly beside: boolean;
  readonly along: number;
  /** How far the chip's centre is from its link, for a chip on the link. */
  readonly offset: number;
};

const candidatesOf = (points: readonly LayoutPoint[], width: number, height: number): readonly Candidate[] => {
  const out: Candidate[] = [];
  let walked = 0;
  points.slice(1).forEach((to, index) => {
    const from = points[index]!;
    const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
    const horizontal = from.y === to.y;
    const direction = horizontal ? Math.sign(to.x - from.x) : Math.sign(to.y - from.y);
    const extent = (horizontal ? width : height) / 2;
    const first = index === 0 ? 4 : 0;
    const last = index === points.length - 2 ? ARROW.length + 2 : 0;
    const offsets: number[] = [];
    for (let at = extent + first; at <= length - extent - last; at += STEP) offsets.push(at);
    if (offsets.length === 0 && length >= first + last + STEP) offsets.push((length + first - last) / 2);
    // Beside the link a chip clears the arrowhead, so the middle of a short run is open to it too.
    const besideOnly = offsets.includes(length / 2) ? [] : [length / 2];
    for (const at of [...offsets, ...besideOnly]) {
      const onLine = !besideOnly.includes(at);
      const centre = horizontal ? { x: from.x + direction * at, y: from.y } : { x: from.x, y: from.y + direction * at };
      const along = walked + at;
      const boxAt = (dx: number, dy: number): Box => ({
        x: centre.x + dx - width / 2,
        y: centre.y + dy - height / 2,
        width,
        height,
      });
      if (horizontal) {
        if (onLine) out.push({ box: boxAt(0, 0), beside: false, along, offset: 0 });
        for (const dy of [-(height / 2 + BESIDE_GAP), height / 2 + BESIDE_GAP]) {
          out.push({ box: boxAt(0, dy), beside: true, along, offset: 0 });
        }
      } else {
        for (let dx = 0; onLine && dx <= width / 2 - 8; dx += STEP) {
          out.push({ box: boxAt(dx, 0), beside: false, along, offset: dx });
          if (dx > 0) out.push({ box: boxAt(-dx, 0), beside: false, along, offset: dx });
        }
        for (const dx of [width / 2 + BESIDE_GAP, -(width / 2 + BESIDE_GAP)]) {
          out.push({ box: boxAt(dx, 0), beside: true, along, offset: 0 });
        }
      }
    }
    walked += length;
  });
  return out;
};

export type PlacedLabel = {
  readonly box: Box;
  /** The other links running under the chip. */
  readonly crossing: readonly string[];
  /** How many boundary borders the chip lies across. */
  readonly borders: number;
  /** Whether the chip lies on a card, a title, an arrowhead or another chip. */
  readonly covering: boolean;
};

/** Costs of what a chip gives up, compared when choosing among its places. */
const PENALTY = {
  covering: 1000,
  hidden: 200,
  crossing: 120,
  border: 80,
  shortened: 150,
  wrapped: 20,
  beside: 30,
} as const;

export const rateLinkLabels = (
  labelled: readonly LabelledRoute[],
  obstacles: LabelObstacles,
): ReadonlyMap<string, PlacedLabel> => {
  const placed = new Map<string, PlacedLabel>();
  const arrows = obstacles.routes.flatMap((route) => {
    const box = arrowBox(route.points);
    return box === null ? [] : [box];
  });
  const solid = [
    ...obstacles.cards.map((card) => inflate(card, 4)),
    ...obstacles.titles.map((title) => inflate(title, 3)),
    ...arrows.map((arrow) => inflate(arrow, 1)),
  ];
  const order = [...labelled]
    .filter((route) => route.points.length >= 2)
    .sort((a, b) => lengthOf(a.points) - lengthOf(b.points) || a.id.localeCompare(b.id));
  for (const route of order) {
    const total = lengthOf(route.points);
    const others = obstacles.routes.filter((other) => other.id !== route.id);
    const chips = [...placed.values()].map((chip) => inflate(chip.box, 4));
    let best: (PlacedLabel & { readonly score: number }) | null = null;
    chipSizes(route.label, route.detail).forEach(({ width, height }, size) => {
      // A smaller chip is worth trying only while the best place so far still lies on something.
      if (best !== null && best.score < PENALTY.border) return;
      const wrapped = route.detail === undefined && height > LINK_CHIP.height;
      const sized = size === 0 ? 0 : wrapped ? PENALTY.wrapped : PENALTY.shortened + size;
      for (const candidate of candidatesOf(route.points, width, height)) {
        const { box } = candidate;
        const covering = [...solid, ...chips].some((obstacle) => overlaps(box, obstacle));
        const crossing = others
          .filter((other) => coveredLength(other.points, inflate(box, 3)) > 0)
          .map((other) => other.id);
        const clear = inflate(box, 2);
        const borders = obstacles.frames.filter((frame) => overlaps(clear, frame) && !contains(frame, clear)).length;
        // Two cards a boundary apart may leave no room clear of both borders: the chip then stays mid-link.
        const hidden = candidate.beside ? 0 : coveredLength(route.points, box) / total;
        const score =
          sized +
          (covering ? PENALTY.covering : 0) +
          crossing.length * PENALTY.crossing +
          (borders > 0 ? PENALTY.border : 0) +
          (hidden > COVER_LIMIT ? PENALTY.hidden : 0) +
          (candidate.beside ? PENALTY.beside : 0) +
          candidate.offset * 0.3 +
          (Math.abs(candidate.along - total / 2) / total) * 10;
        if (best === null || score < best.score) best = { box, crossing, borders, covering, score };
      }
    });
    if (best !== null) placed.set(route.id, best);
  }
  return placed;
};

export const placeLinkLabels = (
  labelled: readonly LabelledRoute[],
  obstacles: LabelObstacles,
): ReadonlyMap<string, Box> =>
  new Map([...rateLinkLabels(labelled, obstacles)].map(([id, label]) => [id, label.box] as const));

/** Boundary title metrics, matching the boundary title of each board's `styles.ts`. */
export const BOUNDARY_TITLE = { height: 22, inset: 14, padding: 9, wide: 11.8, narrow: 7.4 } as const;

export const boundaryTitleBox = (frame: Box, label: string): Box => ({
  x: frame.x + BOUNDARY_TITLE.inset,
  y: frame.y - BOUNDARY_TITLE.height / 2,
  width: Math.max(
    0,
    Math.min(
      frame.width - BOUNDARY_TITLE.inset * 2,
      Math.ceil(estimatedTextWidth(label, BOUNDARY_TITLE.wide, BOUNDARY_TITLE.narrow)) + BOUNDARY_TITLE.padding * 2 + 2,
    ),
  ),
  height: BOUNDARY_TITLE.height,
});
