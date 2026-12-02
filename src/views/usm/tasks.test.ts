import { describe, expect, it } from 'vitest';

import { parseUsmBase } from './model';
import { presentTaskBoard, TASKS_UNASSIGNED } from './tasks';

const state = parseUsmBase({
  members: [
    { id: 'aoki', name: 'Aoki' },
    { id: 'mori', name: 'Mori', tone: 'green' },
  ],
  activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
  stories: [
    { id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1', assigneeId: 'mori' },
    { id: 'u2', name: 'U2', activityId: 'a1', stepId: 's1' },
    { id: 'u3', name: 'U3', activityId: 'a1', stepId: 's1', assigneeId: 'aoki' },
    { id: 'u4', name: 'U4', activityId: 'a1', stepId: 's1', assigneeId: 'mori' },
  ],
});

describe('usm assignee board', () => {
  it('groups the stories into a column per member, in member order, then the unassigned one', () => {
    const board = presentTaskBoard(state);
    expect(board.columns.map((column) => column.id)).toEqual(['aoki', 'mori', TASKS_UNASSIGNED]);
    expect(board.columns.map((column) => column.name)).toEqual(['Aoki', 'Mori', '']);
    expect(board.columns.map((column) => column.cards.map((card) => card.story.id))).toEqual([
      ['u3'],
      ['u1', 'u4'],
      ['u2'],
    ]);
    expect(board.stories).toBe(4);
  });

  it('keeps the unassigned column even when every story has someone', () => {
    const assigned = parseUsmBase({
      ...state,
      members: state.members,
      stories: state.stories.map((story) => ({ ...story, assigneeId: 'aoki' })),
    });
    const board = presentTaskBoard(assigned);
    expect(board.columns.at(-1)).toMatchObject({ id: TASKS_UNASSIGNED, cards: [] });
  });

  it('gives each card the step the column does not name', () => {
    const board = presentTaskBoard(state);
    expect(board.columns[0]?.cards[0]).toMatchObject({ stepName: 'S1' });
  });
});
