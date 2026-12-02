/**
 * The buttons keep the panel's order: those that fit stand in the row, and the
 * rest go to one menu button after them.
 */
export type FittingInput = {
  readonly widths: readonly number[];
  readonly gap: number;
  readonly available: number;
  readonly menu: number;
};

const rowWidth = (widths: readonly number[], gap: number): number =>
  widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);

export const fittingLaunchers = ({ widths, gap, available, menu }: FittingInput): number => {
  if (rowWidth(widths, gap) <= available) return widths.length;
  let count = 0;
  while (count < widths.length && rowWidth(widths.slice(0, count + 1), gap) + gap + menu <= available) count += 1;
  return count;
};
