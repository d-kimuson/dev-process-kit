import { describe, expect, it } from 'vitest';

import { parseUsmBase } from './model';
import { presentTaskBoard, TASKS_NO_STATUS, TASKS_UNASSIGNED } from './tasks';

const state = parseUsmBase({
  statuses: [
    { id: 'idea', name: 'Idea', tone: 'gray', icon: 'lightbulb' },
    { id: 'ready', name: 'Ready', tone: 'amber', icon: 'play' },
  ],
  members: [
    { id: 'aoki', name: 'Aoki' },
    { id: 'mori', name: 'Mori', tone: 'green' },
  ],
  activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
  stories: [
    { id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1', assigneeId: 'mori' },
    { id: 'u2', name: 'U2', activityId: 'a1', stepId: 's1' },
    { id: 'u3', name: 'U3', activityId: 'a1', stepId: 's1', assigneeId: 'aoki' },
    { id: 'u4', name: 'U4', activityId: 'a1', stepId: 's1', assigneeId: 'mori', statusId: 'ready' },
  ],
});

describe('usm assignee board', () => {
  it('puts the members down the side in their own order, then the unassigned row', () => {
    const board = presentTaskBoard(state);
    expect(board.rows.map((row) => row.id)).toEqual(['aoki', 'mori', TASKS_UNASSIGNED]);
    expect(board.rows.map((row) => row.name)).toEqual(['Aoki', 'Mori', '']);
    expect(board.stories).toBe(4);
  });

  it('puts the map’s statuses across in workflow order', () => {
    const board = presentTaskBoard(state);
    expect(board.columns.map((column) => column.id)).toEqual(['idea', 'ready']);
    expect(board.columns.map((column) => column.status?.name)).toEqual(['Idea', 'Ready']);
    expect(board.columns.map((column) => column.total)).toEqual([3, 1]);
  });

  it('holds in each cell the stories of that member and status, in map order', () => {
    const board = presentTaskBoard(state);
    const cards = (member: string, status: string) =>
      board.rows
        .find((row) => row.id === member)
        ?.cells.find((cell) => cell.statusId === status)
        ?.cards.map((card) => card.story.id);
    expect(cards('aoki', 'idea')).toEqual(['u3']);
    expect(cards('mori', 'idea')).toEqual(['u1']);
    expect(cards('mori', 'ready')).toEqual(['u4']);
    expect(cards('', 'idea')).toEqual(['u2']);
    expect(cards('', 'ready')).toEqual([]);
    expect(board.rows.map((row) => row.total)).toEqual([1, 2, 1]);
  });

  it('keeps the unassigned row even when every story has someone', () => {
    const assigned = parseUsmBase({
      ...state,
      members: state.members,
      stories: state.stories.map((story) => ({ ...story, assigneeId: 'aoki' })),
    });
    const board = presentTaskBoard(assigned);
    expect(board.rows.at(-1)).toMatchObject({ id: TASKS_UNASSIGNED, total: 0 });
  });

  it('has one empty-status column for a map that has defined no statuses', () => {
    const statusless = parseUsmBase({
      members: [{ id: 'aoki', name: 'Aoki' }],
      activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
      stories: [
        { id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1', assigneeId: 'aoki' },
        { id: 'u2', name: 'U2', activityId: 'a1', stepId: 's1' },
      ],
    });
    const board = presentTaskBoard(statusless);
    expect(board.columns.map((column) => column.id)).toEqual([TASKS_NO_STATUS]);
    expect(board.rows[0]?.cells[0]?.cards.map((card) => card.story.id)).toEqual(['u1']);
  });

  it('gives each card the step the column does not name', () => {
    const board = presentTaskBoard(state);
    expect(board.rows[0]?.cells[0]?.cards[0]).toMatchObject({ stepName: 'S1' });
  });
});
