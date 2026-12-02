import type { StatusIcon, StatusTone, UsmState } from './model';

import { doneStatusIndexOf } from './done-status';
import { progressAt } from './status-view';

export type StatusRow = {
  readonly id: string;
  readonly name: string;
  readonly tone: StatusTone;
  readonly icon: StatusIcon;
  readonly progress: number;
  /** Whether stories are done here (and past it). */
  readonly done: boolean;
  readonly previousId: string | null;
  readonly nextId: string | null;
  readonly storyCount: number;
  /** Fraction of every story on the map (0 on an empty map). */
  readonly share: number;
};

export type StatusOverview = {
  readonly rows: readonly StatusRow[];
};

export const presentStatusOverview = (state: UsmState): StatusOverview => {
  const total = state.stories.length;
  const shareOf = (count: number): number => (total === 0 ? 0 : count / total);
  const countOf = (id: string): number => state.stories.filter((story) => story.statusId === id).length;
  const done = doneStatusIndexOf(state);
  const rows = state.statuses.map((status, index) => {
    const storyCount = countOf(status.id);
    return {
      id: status.id,
      name: status.name,
      tone: status.tone,
      icon: status.icon,
      progress: progressAt(index, done),
      done: index === done,
      previousId: state.statuses[index - 1]?.id ?? null,
      nextId: state.statuses[index + 1]?.id ?? null,
      storyCount,
      share: shareOf(storyCount),
    };
  });
  return { rows };
};
