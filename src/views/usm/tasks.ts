import { findStep, stepRefOf, type Member, type StatusTone, type UserStory, type UsmState } from './model';
import { statusViews, type StatusView } from './status-view';

/** The unassigned row's id: no member has an empty id, so it cannot collide with one. */
export const TASKS_UNASSIGNED = '';

/** The one column a map without statuses has: no status groups the stories yet. */
export const TASKS_NO_STATUS = '';

/** One story as the assignee board shows it: the card's own step, since no column says it. */
export type TaskCard = {
  readonly story: UserStory;
  readonly stepName: string;
};

/** What a drop on a cell asks the view to record: only what the story does not already say. */
export type TaskDrop = {
  readonly storyId: string;
  readonly memberId: string | null;
  readonly statusId: string | null;
};

/** One cell: the stories one member has in one status. */
export type TaskCell = {
  /** The member's id, or `TASKS_UNASSIGNED`. */
  readonly memberId: string;
  /** The status's id, or `TASKS_NO_STATUS` for a map without statuses. */
  readonly statusId: string;
  readonly cards: readonly TaskCard[];
};

/** One column: a status and everything standing in it, whatever the member. */
export type TaskColumn = {
  readonly id: string;
  /** The status as the map draws it, or `null` for a map without statuses. */
  readonly status: StatusView | null;
  /** How many stories the whole column holds. */
  readonly total: number;
};

/** One row: a member (or nobody) and the cells across the statuses. */
export type TaskRow = {
  readonly id: string;
  readonly member: Member | null;
  readonly name: string;
  /** The member's color; `null` for the unassigned row. */
  readonly tone: StatusTone | null;
  /** How many stories the whole row holds. */
  readonly total: number;
  readonly cells: readonly TaskCell[];
};

export type TaskBoard = {
  /** The map's statuses in order; one empty-status column when it has none. */
  readonly columns: readonly TaskColumn[];
  /** The members in their own order, then the unassigned row. */
  readonly rows: readonly TaskRow[];
  readonly stories: number;
};

/**
 * The stories as a swimlane matrix: the members down the side in the map's
 * order, the statuses across in workflow order, and each cell holding the
 * stories that member has in that status. Only those two say where a story
 * is — the map's filters are the map's, so every story is here.
 *
 * The unassigned row and the empty-status column stay even when empty, so a
 * story nobody has, or a map that has defined no statuses yet, has somewhere
 * to be while the reader drags it.
 */
export const presentTaskBoard = (state: UsmState): TaskBoard => {
  const views = statusViews(state);
  const cardOf = (story: UserStory): TaskCard => {
    const found = findStep(state, stepRefOf(story.activityId, story.stepId));
    return { story, stepName: found?.step.name ?? '' };
  };
  const columns: readonly TaskColumn[] =
    views.length === 0
      ? [{ id: TASKS_NO_STATUS, status: null, total: state.stories.length }]
      : views.map((status) => ({
          id: status.id,
          status,
          total: state.stories.filter((story) => story.statusId === status.id).length,
        }));
  const rows: readonly TaskRow[] = [...state.members, null].map((member) => {
    const memberId = member?.id ?? TASKS_UNASSIGNED;
    const own = state.stories.filter((story) => (story.assigneeId ?? TASKS_UNASSIGNED) === memberId);
    return {
      id: memberId,
      member,
      name: member?.name ?? '',
      tone: member?.tone ?? null,
      total: own.length,
      cells: columns.map((column) => ({
        memberId,
        statusId: column.id,
        cards: own.flatMap((story) => ((story.statusId ?? TASKS_NO_STATUS) === column.id ? [cardOf(story)] : [])),
      })),
    };
  });
  return { columns, rows, stories: state.stories.length };
};
