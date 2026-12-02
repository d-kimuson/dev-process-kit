import type { StoryStatus, UsmState } from './model';

export const doneStatusIndexOf = (state: UsmState): number => {
  const named = state.statuses.findIndex((status) => status.id === state.doneStatusId);
  return named >= 0 ? named : state.statuses.length - 1;
};

export const doneStatusOf = (state: UsmState): StoryStatus | undefined => state.statuses[doneStatusIndexOf(state)];

export const isFinishedStatus = (state: UsmState, statusId: string | undefined): boolean => {
  if (statusId === undefined) return false;
  const index = state.statuses.findIndex((status) => status.id === statusId);
  return index >= 0 && index >= doneStatusIndexOf(state);
};

export const statusesToDone = (state: UsmState): readonly StoryStatus[] =>
  state.statuses.slice(0, doneStatusIndexOf(state) + 1);
