/** Measured widths are fractional and rounded differently by each engine. */
const TOLERANCE = 0.5;

export type PriorityFitInput = {
  readonly widths: readonly number[];
  readonly available: number;
  readonly gap: number;
  readonly moreWidth: number;
  /** The index of the item that stays shown however little room there is (the current one); `-1` for none. */
  readonly keep: number;
};

export const fitPriority = ({ widths, available, gap, moreWidth, keep }: PriorityFitInput): readonly number[] => {
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
  if (total <= available + TOLERANCE) return [];
  const budget = available - moreWidth + TOLERANCE;
  const shown = new Set<number>();
  let used = 0;
  const show = (index: number): void => {
    used += (shown.size === 0 ? 0 : gap) + (widths[index] ?? 0);
    shown.add(index);
  };
  if (keep >= 0 && keep < widths.length) show(keep);
  for (const [index, width] of widths.entries()) {
    if (shown.has(index)) continue;
    if (used + (shown.size === 0 ? 0 : gap) + width > budget) break;
    show(index);
  }
  return widths.flatMap((_, index) => (shown.has(index) ? [] : [index]));
};
