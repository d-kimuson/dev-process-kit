import type { LayoutPoint } from '../../lib/layout/layered';
import type { ErMultiplicity } from './model';

import { endFrame } from '../../lib/layout/path-steps';

export type ErEndSymbol = { readonly min: 'zero' | 'one'; readonly max: 'one' | 'many' };

export const endSymbol = (multiplicity: ErMultiplicity): ErEndSymbol => {
  switch (multiplicity) {
    case '1':
      return { min: 'one', max: 'one' };
    case '0..1':
      return { min: 'zero', max: 'one' };
    case '1..N':
      return { min: 'one', max: 'many' };
    case '0..N':
      return { min: 'zero', max: 'many' };
  }
};

export type ErSegment = readonly [LayoutPoint, LayoutPoint];

export type ErEndGlyph = {
  readonly segments: readonly ErSegment[];
  readonly circle: LayoutPoint | null;
  readonly label: { readonly x: number; readonly y: number; readonly anchor: 'start' | 'end' };
};

/** `start` is the referenced table's end of the route, `end` the FK table's. */
export type ErEnd = 'start' | 'end';

export const CIRCLE_RADIUS = 4;
const BAR_HALF = 6;
const FOOT_LENGTH = 12;
const FOOT_HALF = 7;
const NEAR = 7;
const FAR = 13;
const MANY_FAR = 14;
const LABEL_GAP = 6;

/** The circle's centre: `minAt` nudged out by its radius. */
const circleAt = (minAt: number): number => minAt + CIRCLE_RADIUS - 2;

/**
 * How far the furthest glyph reaches from its port. The router escapes every
 * port by at least this and never bends inside it, so the glyphs stay on the
 * stroke; sizing it past half the smallest card gap would put a route's first
 * point inside the card across that gap.
 */
export const END_GLYPH_REACH: number = Math.max(
  FAR,
  MANY_FAR,
  circleAt(MANY_FAR) + CIRCLE_RADIUS,
  circleAt(FAR) + CIRCLE_RADIUS,
);

/** Unit vector from the end into the line; a route with no length falls back to its port side. */
const inward = (points: readonly LayoutPoint[], end: ErEnd): LayoutPoint => endFrame(points, end).inward;

export const endDirection = (points: readonly LayoutPoint[], end: ErEnd): LayoutPoint => inward(points, end);

const round = (value: number): number => Math.round(value * 100) / 100 || 0;

export const endGlyph = (points: readonly LayoutPoint[], end: ErEnd, multiplicity: ErMultiplicity): ErEndGlyph => {
  const tip = (end === 'start' ? points[0] : points.at(-1)) ?? { x: 0, y: 0 };
  const u = inward(points, end);
  const normal = { x: -u.y, y: u.x };
  /** `along` into the line from the table edge, `across` to its side. */
  const at = (along: number, across = 0): LayoutPoint => ({
    x: round(tip.x + u.x * along + normal.x * across),
    y: round(tip.y + u.y * along + normal.y * across),
  });
  const bar = (along: number): ErSegment => [at(along, -BAR_HALF), at(along, BAR_HALF)];
  const symbol = endSymbol(multiplicity);

  const maxSegments: readonly ErSegment[] =
    symbol.max === 'many'
      ? [-FOOT_HALF, 0, FOOT_HALF].map((across): ErSegment => [at(FOOT_LENGTH), at(0, across)])
      : [bar(NEAR)];
  const minAt = symbol.max === 'many' ? MANY_FAR : FAR;
  const segments = symbol.min === 'one' ? [...maxSegments, bar(minAt)] : maxSegments;
  const circle = symbol.min === 'zero' ? at(circleAt(minAt)) : null;

  const reach = (symbol.min === 'zero' ? circleAt(minAt) + CIRCLE_RADIUS : minAt) + LABEL_GAP;
  const label = at(reach);
  return { segments, circle, label: { ...label, anchor: u.x >= 0 ? 'start' : 'end' } };
};
