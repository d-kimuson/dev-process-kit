import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { ViewRenderContext } from '../../../core/shell/contracts';
import type { DragController } from '../../../lib/dom/drag';
import type { UsmMessages } from '../messages';
import type { UsmState } from '../model';
import type { TaskBoard, TaskCard, TaskColumn } from '../tasks';

import { initialOf } from '../../../core/members';
import { hoveredCard, renderStoryCard } from './story-card';
import { statusToneStyle } from './tone';

/** The kind of thing that drags on the assignee board: a story, moved between members. */
type TaskDrag = 'story';

/**
 * The tasks tab: the same stories as the map, grouped by who has them, as a
 * board the way `dpk-board-kanban` draws one — a sunken lane per member, cards
 * on the kit's card atom. It is the map's own model, not a board of its own:
 * a card opens its story in the panel, and dragging it to another lane records
 * the same `SET_STORY_ASSIGNEE` the story's detail does, so the reader can undo
 * it like any other change.
 */
export const renderTaskBoard = (
  m: UsmMessages,
  context: ViewRenderContext<UsmState>,
  board: TaskBoard,
  drag: DragController<TaskDrag>,
  open: (storyId: string) => void,
): TemplateResult => {
  if (board.stories === 0) {
    return html`<section class="usm-tasks" data-testid="usm-tasks">
      <div class="empty">
        <h2>${m.tasksEmptyTitle}</h2>
        <p>${m.tasksEmptyBody}</p>
      </div>
    </section>`;
  }
  return html`<section class="usm-tasks" data-testid="usm-tasks">
    <div class="tasks-lanes" role="group" aria-label=${m.tasksTab}>
      ${repeat(
        board.columns,
        (column) => column.id,
        (column) => renderLane(m, context, column, drag, open),
      )}
    </div>
  </section>`;
};

const renderLane = (
  m: UsmMessages,
  context: ViewRenderContext<UsmState>,
  column: TaskColumn,
  drag: DragController<TaskDrag>,
  open: (storyId: string) => void,
): TemplateResult => {
  const key = `tasks:${column.id}`;
  const target = drag.target({
    key,
    accepts: 'story',
    hovered: hoveredCard,
    onDrop: (drop) =>
      context.dispatch({
        type: 'SET_STORY_ASSIGNEE',
        target: { type: 'story', id: drop.item.id },
        payload: { memberId: column.member?.id ?? null },
      }),
  });
  const name = column.member === null ? m.unassigned : column.name;
  return html`<section
    class="tasks-lane"
    data-column=${column.id}
    data-drop=${String(drag.isOver(key))}
    style=${column.tone === null ? nothing : statusToneStyle(column.tone)}
    aria-label=${name}
    @dragenter=${target.dragenter}
    @dragover=${target.dragover}
    @dragleave=${target.dragleave}
    @drop=${target.drop}
  >
    <header class="tasks-lane-head">
      ${renderLaneMark(column, name)}
      <span class="tasks-lane-count" title=${m.storyCount(column.cards.length)}>${column.cards.length}</span>
    </header>
    <div class="tasks-cards" data-testid=${`tasks-column-${column.id}`}>
      ${
        column.cards.length === 0
          ? html`<p class="tasks-lane-empty">${m.tasksLaneEmpty}</p>`
          : repeat(
              column.cards,
              (card) => card.story.id,
              (card) => renderCard(context, card, drag, open),
            )
      }
    </div>
  </section>`;
};

/** The member's initial on their own color; the unassigned lane has no one to name. */
const renderLaneMark = (column: TaskColumn, name: string): TemplateResult => {
  if (column.member === null) return html`<span class="tasks-lane-name">${name}</span>`;
  return html`<span class="tasks-lane-member">
    <span class="dpk-avatar tasks-lane-avatar">${initialOf(column.member.name)}</span>
    <span class="tasks-lane-name">${name}</span>
  </span>`;
};

const renderCard = (
  context: ViewRenderContext<UsmState>,
  card: TaskCard,
  drag: DragController<TaskDrag>,
  open: (storyId: string) => void,
): TemplateResult => {
  const { story, stepName } = card;
  return renderStoryCard({
    context,
    story,
    stepName,
    highlighted: null,
    relation: null,
    dragging: drag.isDragging('story', story.id),
    source: drag.source({ type: 'story', id: story.id }),
    select: () => open(story.id),
  });
};
