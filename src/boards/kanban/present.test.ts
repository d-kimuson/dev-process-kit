import { describe, expect, it } from 'vitest';

import { kanbanMessages } from './messages';
import { parseKanbanData } from './model';
import {
  MAX_CARD_LINKS,
  presentBoard,
  presentBulk,
  presentCardDetail,
  presentCardRange,
  presentColumnCount,
  presentSelectionBar,
  presentTogglePick,
  type KanbanSource,
} from './present';

const m = kanbanMessages('en');

const data = () =>
  parseKanbanData({
    columns: [
      {
        id: 'todo',
        label: 'To do',
        limit: 1,
        color: 'blue',
        cards: [
          {
            id: 'a',
            title: 'A',
            tags: ['ui'],
            assignee: 'Ada',
            links: [
              { url: 'https://example.com/1' },
              { url: 'https://example.com/2' },
              { url: 'https://example.com/3' },
              { url: 'https://example.com/4' },
            ],
          },
          { id: 'b', title: 'B', tags: ['ui', 'api'] },
        ],
      },
      { id: 'done', label: 'Done', cards: [{ id: 'c', title: 'C' }] },
    ],
  });

const source = (overrides: Partial<KanbanSource> = {}): KanbanSource => {
  const items = data();
  return {
    data: items,
    visible: items,
    m,
    selection: null,
    picked: [],
    dragging: null,
    drop: null,
    adding: null,
    moveFailed: null,
    commentRef: (kind, id) => `element:/kanban/${kind}/${id}`,
    questionsOf: (item) => item.questions ?? null,
    ...overrides,
  };
};

describe('kanban presentation', () => {
  it('counts a column against its WIP limit and marks the overflow', () => {
    const view = presentBoard(source());
    const todo = view.columns[0]!;
    expect(todo.countText).toBe('2 / 1');
    expect(todo.countTitle).toBe(m.wipLimit(1));
    expect(todo.className).toContain('is-over');
    expect(view.columns[1]!.countText).toBe('1');
    expect(view.columns[1]!.countTitle).toBeNull();
  });

  it('marks the selected column and the picked cards', () => {
    const view = presentBoard(source({ selection: { kind: 'column', id: 'done' }, picked: ['a', 'b'] }));
    expect(view.columns[1]!.selected).toBe(true);
    expect(view.columns[1]!.className).toContain('is-selected');
    expect(view.columns[0]!.cards.every((card) => card.selected)).toBe(true);
  });

  it('collapses the links past the chip budget and names the rest', () => {
    const card = presentBoard(source()).columns[0]!.cards[0]!;
    expect(card.links).toHaveLength(MAX_CARD_LINKS);
    expect(card.moreLinks).toBe(1);
    expect(card.assignee?.initial).toBe('A');
  });

  it('marks the card being dragged and the one whose move failed', () => {
    const view = presentBoard(source({ dragging: 'a', moveFailed: 'a' }));
    const card = view.columns[0]!.cards[0]!;
    expect(card.dragging).toBe(true);
    expect(card.moveFailed).toBe(true);
    expect(card.moveError).toBe(m.notRecorded);
  });

  it('shows the add button, or the input while a card is being typed', () => {
    const closed = presentBoard(source()).columns[0]!.add;
    expect(closed.kind).toBe('button');
    const open = presentBoard(source({ adding: { column: 'todo', title: 'New', failed: true } })).columns[0]!.add;
    expect(open).toMatchObject({ kind: 'input', value: 'New', failed: true });
  });

  it('offers a drop marker before the hovered card and at the end of the list', () => {
    const before = presentBoard(source({ drop: { column: 'todo', before: 'b' } })).columns[0]!;
    expect(before.dropBefore).toBe('b');
    expect(before.dropAtEnd).toBe(false);
    const atEnd = presentBoard(source({ drop: { column: 'todo', before: null } })).columns[0]!;
    expect(atEnd.dropAtEnd).toBe(true);
    expect(presentBoard(source()).columns[0]!.className).not.toContain('is-drop-target');
  });

  it('keeps a single picked card out of the bulk set', () => {
    const items = data();
    expect(presentBulk({ visible: items, picked: ['a'] })).toEqual([]);
    expect(presentBulk({ visible: items, picked: ['a', 'b'] })).toEqual(['a', 'b']);
    expect(presentBulk({ visible: items, picked: ['a', 'gone'] })).toEqual([]);
  });

  it('summarises the bulk actions over the picked cards', () => {
    const items = data();
    const view = presentSelectionBar(items, ['a', 'b'], m);
    expect(view?.count).toBe(2);
    const [move, tag] = view!.actions;
    expect(move?.name).toBe('move');
    const done = move?.options?.find((option) => option.value === 'done');
    expect(done?.disabled).toBe(false);
    const todo = move?.options?.find((option) => option.value === 'todo');
    expect(todo?.disabled).toBe(true);
    const ui = tag?.options?.find((option) => option.value === 'ui');
    expect(ui).toMatchObject({ checked: true, hint: '2/2' });
  });

  it('picks a contiguous range between the anchor and the clicked card', () => {
    const items = data();
    expect(presentCardRange(items, 'a', 'c')).toEqual(['a', 'b', 'c']);
    expect(presentCardRange(items, 'c', 'b')).toEqual(['b', 'c']);
  });

  it('toggles a card into the picked set and keeps the selection on one', () => {
    expect(presentTogglePick([], 'a', null)).toEqual({
      picked: ['a'],
      anchor: 'a',
    });
    expect(presentTogglePick(['a'], 'b', { kind: 'card', id: 'a' })).toEqual({
      picked: ['a', 'b'],
      anchor: 'b',
    });
    expect(presentTogglePick(['a', 'b'], 'a', { kind: 'card', id: 'a' })).toEqual({
      picked: ['b'],
      anchor: 'b',
    });
  });

  it('labels a card detail with its key', () => {
    const items = data();
    const card = items.columns[0]!.cards[0]!;
    const view = presentCardDetail(card, items, m);
    expect(view.key).toBe('a');
    expect(view.kind).toBe(m.cards);
    expect(view.title).toBe('TASK-1');
    expect(presentColumnCount(items.columns[1]!, 3)).toBe('3');
  });
});
