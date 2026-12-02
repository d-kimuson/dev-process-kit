import { findStep, stepRefOf, type Member, type StatusTone, type UserStory, type UsmState } from './model';

/** The unassigned column's id: no member has an empty id, so it cannot collide with one. */
export const TASKS_UNASSIGNED = '';

/** One story as the assignee board shows it: the card's own step, since no column says it. */
export type TaskCard = {
  readonly story: UserStory;
  readonly stepName: string;
};

/** One lane of the assignee board: a member, or the unassigned stories. */
export type TaskColumn = {
  /** The member's id, or `TASKS_UNASSIGNED` for the last column. */
  readonly id: string;
  readonly member: Member | null;
  readonly name: string;
  /** The member's color; `null` for the unassigned column. */
  readonly tone: StatusTone | null;
  readonly cards: readonly TaskCard[];
};

export type TaskBoard = {
  /** One column per member in the map's member order, then the unassigned one. */
  readonly columns: readonly TaskColumn[];
  readonly stories: number;
};

/**
 * The stories as an assignee board: the members in their own order, each
 * column holding the stories assigned to them in map order, and one column at
 * the end for the stories nobody has taken. Only who a story is assigned to
 * groups it — the map's filters are the map's, so every story is here.
 *
 * The unassigned column stays even when it is empty, so the reader whose story
 * is not on a person's board has somewhere to put it.
 */
export const presentTaskBoard = (state: UsmState): TaskBoard => {
  const cardOf = (story: UserStory): TaskCard => {
    const found = findStep(state, stepRefOf(story.activityId, story.stepId));
    return { story, stepName: found?.step.name ?? '' };
  };
  const columns = state.members.map((member) => ({
    id: member.id,
    member,
    name: member.name,
    tone: member.tone,
    cards: state.stories.flatMap((story) => (story.assigneeId === member.id ? [cardOf(story)] : [])),
  }));
  return {
    columns: [
      ...columns,
      {
        id: TASKS_UNASSIGNED,
        member: null,
        name: '',
        tone: null,
        cards: state.stories.flatMap((story) => (story.assigneeId === undefined ? [cardOf(story)] : [])),
      },
    ],
    stories: state.stories.length,
  };
};
