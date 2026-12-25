import type { LayoutPoint } from '../../../lib/layout/layered';

import { END_MARKERS, type EdgeEndView, type EndMarker } from '../../../components/diagram/edge';
import { jumpedPaths } from '../../../lib/layout/line-jumps';
import { endFrame, stepsData, type PathStep } from '../../../lib/layout/path-steps';
import { LANE } from './route';

/** Length of an arrowhead along its link. */
const ARROW_LENGTH = 11;

/**
 * Every bend rounded, and the run into the arrowhead kept straight for the
 * head's whole length. A corner takes at most half of the shorter run beside
 * it, so the lane-sized runs always fit.
 */
export const cardLinkSteps = (points: readonly LayoutPoint[]): readonly PathStep[] => {
  const radius = LANE / 2;
  const steps: PathStep[] = [];
  points.forEach((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    if (before === undefined) {
      steps.push({ kind: 'move', to: point });
      return;
    }
    if (after === undefined) {
      steps.push({ kind: 'line', to: point });
      return;
    }
    const enter = Math.min(radius, (Math.abs(point.x - before.x) + Math.abs(point.y - before.y)) / 2);
    const ahead = Math.abs(after.x - point.x) + Math.abs(after.y - point.y);
    const leave = Math.min(radius, index === points.length - 2 ? Math.max(0, ahead - ARROW_LENGTH) : ahead / 2);
    const enterAt = {
      x: point.x - Math.sign(point.x - before.x) * enter,
      y: point.y - Math.sign(point.y - before.y) * enter,
    };
    const leaveAt = {
      x: point.x + Math.sign(after.x - point.x) * leave,
      y: point.y + Math.sign(after.y - point.y) * leave,
    };
    steps.push({ kind: 'line', to: enterAt }, { kind: 'quad', control: point, to: leaveAt });
  });
  return steps;
};

export type CardLinkPath = { readonly d: string; readonly end: EdgeEndView | null };

export type CardLinkPathCache = {
  readonly signature: string;
  readonly byId: ReadonlyMap<string, string>;
};

/**
 * The jump pass needs no bundle: no link shares a trunk with another here.
 * Memoised by route signature, so a selection reuses its own paths; mid-drag
 * the lines draw plain.
 */
export const presentCardLinkPaths = (input: {
  readonly routes: ReadonlyMap<string, readonly LayoutPoint[]>;
  readonly dragging: boolean;
  readonly cache: CardLinkPathCache | null;
  /** The glyph a link ends in, when not an arrowhead. */
  readonly markers?: ReadonlyMap<string, EndMarker>;
}): { readonly cache: CardLinkPathCache | null; readonly drawn: ReadonlyMap<string, CardLinkPath> } => {
  const lines = new Map<string, readonly PathStep[]>();
  const ends = new Map<string, EdgeEndView>();
  for (const [id, route] of input.routes) {
    lines.set(id, cardLinkSteps(route));
    if (route.length >= 2)
      ends.set(id, {
        side: 'end',
        marker: input.markers?.get(id) ?? END_MARKERS.arrow,
        frame: endFrame(route, 'end'),
      });
  }
  const assemble = (data: ReadonlyMap<string, string>): ReadonlyMap<string, CardLinkPath> =>
    new Map([...data].map(([id, d]) => [id, { d, end: ends.get(id) ?? null }] as const));
  if (input.dragging) {
    return {
      cache: null,
      drawn: assemble(new Map([...lines].map(([id, steps]) => [id, stepsData(steps)] as const))),
    };
  }
  const signature = [...lines].map(([id, steps]) => `${id}:${stepsData(steps)}`).join('|');
  if (input.cache?.signature === signature) return { cache: input.cache, drawn: assemble(input.cache.byId) };
  const jumped = jumpedPaths(lines, new Set(lines.keys()), { clearance: END_MARKERS.arrow.reach });
  return { cache: { signature, byId: jumped }, drawn: assemble(jumped) };
};
