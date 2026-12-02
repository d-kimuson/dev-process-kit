import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { DragController } from '../../../lib/dom/drag';
import type { UsmTaskIntents } from '../intents';
import type { UsmMessages } from '../messages';
import type { UsmCardView, UsmTaskBoardView } from '../present';
import type { TaskColumn } from '../tasks';

import { initialOf } from '../../../core/members';
import { hoveredCard, renderStoryCard } from './story-card';
import { statusIcon, statusToneStyle } from './tone';

/** The kind of thing that drags on the assignee board: a story, moved between cells. */
type TaskDrag = 'story';

type TaskRowView = UsmTaskBoardView['rows'][number];
type TaskCellView = TaskRowView['cells'][number];

/**
 * The tasks tab: the same stories as the map, as a swimlane matrix — the
 * members down the side, the statuses across, and a card in the cell of the
 * pair it stands in. It is the map's own model, not a board of its own: a card
 * opens its story in the panel, and dragging it to another cell records the
 * assignee and status changes the story's detail would, so the reader can undo
 * them like any other change.
 *
 * Both heads stick while the matrix scrolls, so a card is always read against
 * the member and status it is in.
 */
export const renderTaskBoard = (
  m: UsmMessages,
  board: UsmTaskBoardView,
  drag: DragController<TaskDrag>,
  intents: UsmTaskIntents,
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
    <div
      class="tasks-grid"
      role="grid"
      aria-label=${m.tasksTab}
      aria-rowcount=${board.rows.length + 1}
      aria-colcount=${board.columns.length + 1}
      style=${`--tasks-columns: ${board.columns.length}`}
    >
      <div class="tasks-corner" role="presentation" aria-hidden="true"></div>
      ${repeat(
        board.columns,
        (column) => column.id,
        (column) => renderColumnHead(m, column),
      )}
      ${repeat(
        board.rows,
        (row) => row.id,
        (row) => renderRow(m, row, drag, intents),
      )}
    </div>
  </section>`;
};

const renderColumnHead = (m: UsmMessages, column: TaskColumn): TemplateResult => {
  const status = column.status;
  return html`<div
    class="tasks-col-head"
    role="columnheader"
    data-status=${column.id}
    style=${status === null ? nothing : statusToneStyle(status.tone)}
  >
    ${status === null ? nothing : statusIcon(status)}
    <span class="tasks-head-name">${status === null ? m.tasksNoStatus : status.name}</span>
    <span class="tasks-head-count" title=${m.storyCount(column.total)}>${column.total}</span>
  </div>`;
};

const renderRow = (
  m: UsmMessages,
  row: TaskRowView,
  drag: DragController<TaskDrag>,
  intents: UsmTaskIntents,
): TemplateResult => html`<div
    class="tasks-row-head"
    role="rowheader"
    data-member=${row.id}
    style=${row.tone === null ? nothing : statusToneStyle(row.tone)}
  >
    ${row.member === null ? nothing : html`<span class="dpk-avatar tasks-avatar">${initialOf(row.name)}</span>`}
    <span class="tasks-head-name">${row.member === null ? m.unassigned : row.name}</span>
    <span class="tasks-head-count" title=${m.storyCount(row.total)}>${row.total}</span>
  </div>
  ${repeat(
    row.cells,
    (cell) => cell.statusId,
    (cell) => renderCell(row, cell, drag, intents),
  )}`;

const renderCell = (
  row: TaskRowView,
  cell: TaskCellView,
  drag: DragController<TaskDrag>,
  intents: UsmTaskIntents,
): TemplateResult => {
  const key = `tasks:${cell.memberId}:${cell.statusId}`;
  const target = drag.target({
    key,
    accepts: 'story',
    hovered: hoveredCard,
    onDrop: (drop) =>
      intents.dropOnCell({
        storyId: drop.item.id,
        memberId: row.member?.id ?? null,
        statusId: cell.statusId === '' ? null : cell.statusId,
      }),
  });
  return html`<div
    class="tasks-cell"
    role="gridcell"
    data-member=${cell.memberId}
    data-status=${cell.statusId}
    data-testid=${`tasks-cell-${cell.memberId}-${cell.statusId}`}
    data-drop=${String(drag.isOver(key))}
    @dragenter=${target.dragenter}
    @dragover=${target.dragover}
    @dragleave=${target.dragleave}
    @drop=${target.drop}
  >
    ${
      cell.cards.length === 0
        ? nothing
        : repeat(
            cell.cards,
            (card) => card.story.id,
            (card) => renderCard(card, drag, intents),
          )
    }
  </div>`;
};

const renderCard = (card: UsmCardView, drag: DragController<TaskDrag>, intents: UsmTaskIntents): TemplateResult => {
  const story = card.story;
  return renderStoryCard({
    card,
    dragging: drag.isDragging('story', story.id),
    source: drag.source({ type: 'story', id: story.id }),
    select: () => intents.open(story.id),
    copyStory: () => intents.copyStory(story.id),
  });
};
