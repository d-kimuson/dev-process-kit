import type { LayoutPoint } from '../../../lib/layout/layered';
import type { EndMarker } from './glyphs';

import { roundedSteps, trimSteps, type PathStep } from '../../../lib/layout/path-steps';

export type LineStyle = 'solid' | 'dashed' | 'dotted';

export type FlowStyle = 'none' | 'active';

export type EdgeSpec = {
  readonly line: LineStyle;
  readonly start: EndMarker | null;
  readonly end: EndMarker | null;
  readonly flow: FlowStyle;
};

/**
 * The straight run a router should leave under the end markers, so their
 * footprints are drawn on a straight tail rather than past a corner: the longer
 * of the two ends' reaches (the furthest drawn part, not the trimmed run).
 */
export const edgeReach = (spec: EdgeSpec): number => Math.max(spec.start?.reach ?? 0, spec.end?.reach ?? 0);

export type EdgeStepsOptions = {
  readonly radius: number;
};

export const edgeSteps = (
  points: readonly LayoutPoint[],
  spec: EdgeSpec,
  options: EdgeStepsOptions,
): readonly PathStep[] => {
  const rounded = roundedSteps(points, {
    radius: options.radius,
    keepStart: spec.start?.reach ?? 0,
    keepEnd: spec.end?.reach ?? 0,
  });
  return trimSteps(rounded, spec.start?.trim ?? 0, spec.end?.trim ?? 0);
};
