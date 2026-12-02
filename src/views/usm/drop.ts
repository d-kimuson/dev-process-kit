import type { DropPlace } from '../../lib/dom/drag';

import { reorderAnchor } from '../../lib/reorder';
import { findStory, storiesInActivity, storiesInCell, type UsmState } from './model';

export const dropAfter = (orderedIds: readonly string[], hoveredId: string | null, place: DropPlace): string | null => {
  const last = orderedIds.at(-1) ?? null;
  if (hoveredId === null || place === 'end') return last;
  const index = orderedIds.indexOf(hoveredId);
  if (index < 0) return last;
  if (place === 'after') return hoveredId;
  return index === 0 ? null : (orderedIds.at(index - 1) ?? null);
};

export type MoveStoryInput = {
  readonly type: 'MOVE_STORY';
  readonly target: { readonly type: 'story'; readonly id: string };
  readonly payload: {
    readonly activityId: string;
    readonly stepId: string;
    readonly milestoneId: string | null;
    readonly after: string | null;
  };
};

export type CellRef = {
  readonly activityId: string;
  readonly stepId: string;
  readonly milestoneId: string | undefined;
};

export const resolveCellDrop = (
  state: UsmState,
  cell: CellRef,
  storyId: string,
  hoveredId: string | null,
  place: DropPlace,
): MoveStoryInput => {
  const orderedIds = storiesInCell(state, cell.stepId, cell.milestoneId).map((story) => story.id);
  return {
    type: 'MOVE_STORY',
    target: { type: 'story', id: storyId },
    payload: {
      activityId: cell.activityId,
      stepId: cell.stepId,
      milestoneId: cell.milestoneId ?? null,
      after: reorderAnchor(orderedIds, storyId, hoveredId, place),
    },
  };
};

export const resolveGroupDrop = (
  state: UsmState,
  activityId: string,
  milestoneId: string | undefined,
  storyId: string,
  hoveredId: string | null,
  place: DropPlace,
): MoveStoryInput | null => {
  const current = findStory(state, storyId);
  if (!current || current.activityId !== activityId) return null;
  const orderedIds = storiesInActivity(state, activityId, milestoneId).map((story) => story.id);
  return {
    type: 'MOVE_STORY',
    target: { type: 'story', id: storyId },
    payload: {
      activityId,
      stepId: current.stepId,
      milestoneId: milestoneId ?? null,
      after: reorderAnchor(orderedIds, storyId, hoveredId, place),
    },
  };
};

export const resolvePickedStepMove = (
  state: UsmState,
  storyId: string,
  activityId: string,
  stepId: string,
  milestoneId: string | undefined,
): MoveStoryInput => {
  const destination = storiesInCell(state, stepId, milestoneId).filter((candidate) => candidate.id !== storyId);
  return {
    type: 'MOVE_STORY',
    target: { type: 'story', id: storyId },
    payload: {
      activityId,
      stepId,
      milestoneId: milestoneId ?? null,
      after: destination.at(-1)?.id ?? null,
    },
  };
};
