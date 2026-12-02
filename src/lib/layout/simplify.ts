import type { LayoutPoint } from './layered';

export type SimplifyOptions = {
  /** Decimal places every kept point is rounded to; left as it is when omitted. */
  readonly precision?: number;
};

/**
 * One orthogonal polyline: repeated points and the middle of three collinear
 * ones are dropped, so every remaining point is a bend or an end.
 */
export const simplifyRoute = (
  points: readonly LayoutPoint[],
  options: SimplifyOptions = {},
): readonly LayoutPoint[] => {
  const { precision } = options;
  const factor = precision === undefined ? 1 : 10 ** precision;
  const round = (value: number): number => (precision === undefined ? value : Math.round(value * factor) / factor);
  const out: LayoutPoint[] = [];
  for (const point of points) {
    const last = out.at(-1);
    if (last !== undefined && last.x === point.x && last.y === point.y) continue;
    const before = out.at(-2);
    if (
      last !== undefined &&
      before !== undefined &&
      ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y))
    ) {
      out.pop();
      const previous = out.at(-1);
      if (previous !== undefined && previous.x === point.x && previous.y === point.y) continue;
    }
    out.push({ x: round(point.x), y: round(point.y) });
  }
  return out;
};
