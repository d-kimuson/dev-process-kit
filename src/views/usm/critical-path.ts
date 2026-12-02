import type { Navigation } from '../../core/types';

import { measureOf, pointsOf, remainingSharesOf } from './burndown';
import { isFinished } from './dependencies';
import { type UserStory, type UsmState } from './model';

/** What the map can highlight, as the navigation names it (`#highlight=critical-path`). */
export const HIGHLIGHTS = ['critical-path'] as const;

export type Highlight = (typeof HIGHLIGHTS)[number];

export const highlightOf = (nav: Navigation): Highlight | null =>
  HIGHLIGHTS.find((highlight) => highlight === nav['highlight']) ?? null;

export const remainingWorkOf = (state: UsmState, story: UserStory): number => {
  if (isFinished(state, story)) return 0;
  const points = measureOf(state) === 'stories' ? 1 : pointsOf(state, story);
  const index = Math.max(
    0,
    state.statuses.findIndex((status) => status.id === story.statusId),
  );
  return points * (remainingSharesOf(state)[index] ?? 1);
};

export type CriticalPath = { readonly ids: ReadonlySet<string>; readonly work: number };

export const highlightedStoriesOf = (state: UsmState, nav: Navigation): ReadonlySet<string> | null =>
  highlightOf(nav) === 'critical-path' ? criticalPathOf(state).ids : null;

/** Weights can be fractions; sums along two paths that tie must still compare equal. */
const EPSILON = 1e-9;

export const criticalPathOf = (state: UsmState): CriticalPath => {
  const work = new Map(
    state.stories.map((story) => [story.id, remainingWorkOf(state, story)] as const).filter(([, left]) => left > 0),
  );
  const blockers = new Map<string, string[]>();
  const dependents = new Map<string, string[]>();
  for (const story of state.stories) {
    if (!work.has(story.id)) continue;
    for (const blockerId of story.blockedBy ?? []) {
      if (!work.has(blockerId)) continue;
      blockers.set(story.id, [...(blockers.get(story.id) ?? []), blockerId]);
      dependents.set(blockerId, [...(dependents.get(blockerId) ?? []), story.id]);
    }
  }
  const upTo = longestThrough(work, blockers);
  const onFrom = longestThrough(work, dependents);
  const through = [...work].map(([id, left]) => [id, upTo(id) + onFrom(id) - left] as const);
  const longest = Math.max(0, ...through.map(([, length]) => length));
  return {
    ids: new Set(through.filter(([, length]) => longest - length < EPSILON).map(([id]) => id)),
    work: longest,
  };
};

const longestThrough = (
  work: ReadonlyMap<string, number>,
  next: ReadonlyMap<string, readonly string[]>,
): ((id: string) => number) => {
  const known = new Map<string, number>();
  const length = (id: string): number => {
    const cached = known.get(id);
    if (cached !== undefined) return cached;
    // The dependency graph has no cycles (the model rejects them), so this ends.
    const result = (work.get(id) ?? 0) + Math.max(0, ...(next.get(id) ?? []).map(length));
    known.set(id, result);
    return result;
  };
  return length;
};
