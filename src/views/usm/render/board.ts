import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';

import type { DragController, Drop } from '../../../lib/dom/drag';
import type { CellRef } from '../drop';
import type { UsmBoardIntents } from '../intents';
import type { UsmMessages } from '../messages';

import {
  cellSlot,
  columnHeadSlot,
  CORNER_SLOT,
  CORNER_SUB_SLOT,
  rowHeadSlot,
  subColumnHeadSlot,
  type MatrixColumn,
  type MatrixReorderColumnDetail,
  type MatrixReorderRowDetail,
  type MatrixReorderSubColumnDetail,
  type MatrixRow,
} from '../../../components/matrix';
import { grillMark } from '../../../core/grill';
import { iconPlus } from '../../../core/render/icons';
import { targetRef } from '../../../core/target';
import { onCommit } from '../../../lib/dom/events';
import {
  usmCellCards,
  usmGroupCellCards,
  type UsmActivityView,
  type UsmCardView,
  type UsmMilestoneRow,
  type UsmMapView,
  type UsmStepView,
} from '../present';
import { hoveredCard, renderStoryCard } from './story-card';
import { statusBar } from './tone';

export type UsmDragType = 'story';

/** Non-draggable trailing rows/columns and the activity view's dash placeholder; never a real id. */
const UNASSIGNED_ROW_ID = '__unassigned__';
const ADD_MILESTONE_ROW_ID = '__add-milestone__';
const ADD_ACTIVITY_COLUMN_ID = '__add-activity__';
const ADD_ACTIVITY_SUB_COLUMN_ID = '__add-activity-step__';

export type BoardProps = {
  readonly m: UsmMessages;
  readonly vm: UsmMapView;
  readonly drag: DragController<UsmDragType>;
  readonly intents: UsmBoardIntents;
};

/** `<dpk-matrix>`'s row id for a milestone row: the unassigned row gets a stable sentinel, since matrix rows need a real id. */
const matrixRowIdOf = (row: UsmMilestoneRow): string => row.id ?? UNASSIGNED_ROW_ID;

const matrixRowsOf = (rows: readonly UsmMilestoneRow[]): readonly MatrixRow[] => [
  ...rows.map((row) => ({ id: matrixRowIdOf(row), draggable: row.id !== undefined })),
  { id: ADD_MILESTONE_ROW_ID, draggable: false },
];

const activityMatrixColumns = (activities: readonly UsmActivityView[]): readonly MatrixColumn[] => [
  ...activities.map((activity) => ({
    id: activity.id,
    subColumns: activity.steps.map((step) => ({ id: step.id })),
  })),
  {
    id: ADD_ACTIVITY_COLUMN_ID,
    draggable: false,
    subColumns: [{ id: ADD_ACTIVITY_SUB_COLUMN_ID, draggable: false }],
  },
];

const groupMatrixColumns = (activities: readonly UsmActivityView[]): readonly MatrixColumn[] => [
  ...activities.map((activity) => ({ id: activity.id })),
  { id: ADD_ACTIVITY_COLUMN_ID, draggable: false },
];

export const renderEmptyBoard = (m: UsmMessages, intents: UsmBoardIntents): TemplateResult => {
  return html`
    <div class="empty">
      <h2>${m.emptyTitle}</h2>
      <p>${m.emptyBody}</p>
      <button class="dpk-btn dpk-btn--accent" type="button" @click=${() => intents.addActivity()}>
        ${m.firstActivityButton}
      </button>
    </div>
  `;
};

export const renderBoard = (props: BoardProps): TemplateResult => {
  if (!props.vm.hasSteps) return renderEmptyBoard(props.m, props.intents);
  return props.vm.view === 'activity' ? renderActivityView(props) : renderGroupView(props);
};

export const renderViewTabs = (m: UsmMessages, vm: UsmMapView, intents: UsmBoardIntents): TemplateResult => {
  return html`<div class="dpk-segmented view-tabs" role="tablist" aria-label=${m.groupingLabel}>
    ${renderViewTab(intents, 'activity', vm.view, m.activityGroup)}
    ${renderViewTab(intents, 'group', vm.view, m.groupViewTab)}
  </div>`;
};

const renderViewTab = (
  intents: UsmBoardIntents,
  tab: 'activity' | 'group',
  current: 'activity' | 'group',
  label: string,
): TemplateResult => {
  const selected = tab === current;
  return html`<a role="tab" aria-selected=${selected ? 'true' : 'false'} href=${intents.viewHref(tab)}>${label}</a>`;
};

const renderActivityView = (props: BoardProps): TemplateResult => {
  const { m, vm, intents } = props;
  const columns = vm.steps;
  return html`
    <dpk-matrix
      data-testid="usm-map"
      .rows=${matrixRowsOf(vm.rows)}
      .columns=${activityMatrixColumns(vm.activities)}
      @dpk-matrix-reorder-row=${(event: CustomEvent<MatrixReorderRowDetail>) => intents.reorderMilestone(event.detail)}
      @dpk-matrix-reorder-column=${(event: CustomEvent<MatrixReorderColumnDetail>) =>
        intents.reorderActivity(event.detail)}
      @dpk-matrix-reorder-sub-column=${(event: CustomEvent<MatrixReorderSubColumnDetail>) =>
        intents.reorderStep(event.detail)}
    >
      <div class="corner" slot=${CORNER_SLOT}><span class="dpk-label">${m.groupAxisHeader}</span></div>
      ${repeat(
        vm.activities,
        (activity) => activity.id,
        (activity) => renderActivityHead(props, activity),
      )}
      ${renderAddActivityHead(m, intents)} ${renderAxisCorner(m, CORNER_SUB_SLOT)}
      ${repeat(
        columns,
        (step) => step.ref,
        (step) => renderStepHead(props, step),
      )}
      ${renderAddActivitySubHead()}
      ${repeat(
        vm.rows,
        (row) => row.id,
        (row) => renderMilestoneRowHead(props, row),
      )}
      ${repeat(
        vm.rows,
        (row) => row.id,
        (row) =>
          html`${repeat(
            columns,
            (step) => step.ref,
            (step) =>
              renderCell(props, matrixRowIdOf(row), {
                activityId: step.activityId,
                stepId: step.id,
                milestoneId: row.id,
              }),
          )}`,
      )}
      ${renderAddMilestoneRowHead(m, intents)}
    </dpk-matrix>
  `;
};

/** Dropping here keeps the dragged story's own step and only changes the milestone and the position. */
const renderGroupView = (props: BoardProps): TemplateResult => {
  const { m, vm, intents } = props;
  return html`
    <dpk-matrix
      data-testid="usm-map-group"
      .rows=${matrixRowsOf(vm.rows)}
      .columns=${groupMatrixColumns(vm.activities)}
      @dpk-matrix-reorder-row=${(event: CustomEvent<MatrixReorderRowDetail>) => intents.reorderMilestone(event.detail)}
      @dpk-matrix-reorder-column=${(event: CustomEvent<MatrixReorderColumnDetail>) =>
        intents.reorderActivity(event.detail)}
    >
      ${renderAxisCorner(m, CORNER_SLOT)}
      ${repeat(
        vm.activities,
        (activity) => activity.id,
        (activity) => renderActivityHead(props, activity, true),
      )}
      ${renderAddActivityHead(m, intents)}
      ${repeat(
        vm.rows,
        (row) => row.id,
        (row) => renderMilestoneRowHead(props, row),
      )}
      ${repeat(
        vm.rows,
        (row) => row.id,
        (row) =>
          html`${repeat(
            vm.activities,
            (activity) => activity.id,
            (activity) => renderGroupCell(props, matrixRowIdOf(row), activity.id, row.id),
          )}`,
      )}
      ${renderAddMilestoneRowHead(m, intents)}
    </dpk-matrix>
  `;
};

const renderAxisCorner = (m: UsmMessages, slot: string): TemplateResult => {
  return html`<div class="corner" slot=${slot}>
    <span class="dpk-label">${m.activityAxis}</span>
    <span class="dpk-label">${m.milestoneAxis}</span>
  </div>`;
};

const renderActivityHead = (props: BoardProps, activity: UsmActivityView, listSteps = false): TemplateResult => {
  const { m, intents } = props;
  const progress = activity.progress;
  return html`
    <div
      class="act-head"
      data-activity=${activity.id}
      data-column=${activity.id}
      data-dpk-target=${targetRef({ type: 'activity', id: activity.id })}
      data-dpk-check="off"
      data-grill-questions=${ifDefined(grillMark(activity.questions))}
      slot=${columnHeadSlot(activity.id)}
    >
      <div class="act-title">
        <span class="act-name">
          <dpk-inline-edit
            draggable="false"
            wrap
            .value=${activity.name}
            .label=${m.activityNameLabel}
            @dpk-commit=${onCommit((name) => intents.renameActivity(activity.id, name))}
          ></dpk-inline-edit>
          <span class="act-actor" data-empty=${String(activity.actor === undefined)}>
            <dpk-inline-edit
              draggable="false"
              truncate
              .value=${activity.actor ?? ''}
              .label=${m.activityActorLabel}
              .placeholder=${m.activityActorLabel}
              @dpk-commit=${onCommit((actor) => intents.setActivityActor(activity.id, actor))}
            ></dpk-inline-edit>
          </span>
        </span>
        <span class="dpk-count" data-size="sm">${activity.storyCount}</span>
        <button
          class="dpk-icon-btn"
          type="button"
          aria-label=${m.addStepAria}
          @click=${() => intents.addStep(activity.id)}
        >
          ${iconPlus()}
        </button>
      </div>
      ${statusBar(progress, m.progressAria(progress.map((part) => `${part.name} ${part.count}`).join(', ')))}
      ${
        listSteps && activity.steps.length > 0
          ? html`<ol class="act-steps">
              ${activity.steps.map((step) => html`<li>${step.name}</li>`)}
            </ol>`
          : nothing
      }
    </div>
  `;
};

/**
 * `<dpk-matrix>` already confines a sub-column drag to its own column, so nothing here guards against a cross-activity drop; it keeps its target for "Show".
 */
const renderStepHead = (props: BoardProps, step: UsmStepView): TemplateResult => {
  const { m, intents } = props;
  const activityId = step.activityId;
  return html`
    <div
      class="col-head"
      data-step=${step.ref}
      data-column=${activityId}
      data-column-step=${step.id}
      data-current=${String(step.current)}
      data-dpk-target=${targetRef({ type: 'step', id: step.ref })}
      data-dpk-check="off"
      data-grill-questions=${ifDefined(grillMark(step.questions))}
      slot=${subColumnHeadSlot(activityId, step.id)}
    >
      <h4>
        <dpk-inline-edit
          draggable="false"
          .value=${step.name}
          .label=${m.stepNameLabel}
          @dpk-commit=${onCommit((name) => intents.renameStep(step.id, name))}
          @click=${(e: Event) => e.stopPropagation()}
        ></dpk-inline-edit>
      </h4>
      <span class="dpk-count" data-size="sm">${step.storyCount}</span>
    </div>
  `;
};

const renderAddActivityHead = (m: UsmMessages, intents: UsmBoardIntents): TemplateResult => {
  return html`<div class="act-head" slot=${columnHeadSlot(ADD_ACTIVITY_COLUMN_ID)}>
    <button class="dpk-btn dpk-btn--ghost" type="button" @click=${() => intents.addActivity()}>
      ${m.newActivityButton}
    </button>
  </div>`;
};

const renderAddActivitySubHead = (): TemplateResult => {
  return html`<div class="corner" slot=${subColumnHeadSlot(ADD_ACTIVITY_COLUMN_ID, ADD_ACTIVITY_SUB_COLUMN_ID)}>
    <span class="dpk-label">—</span>
  </div>`;
};

const renderAddMilestoneRowHead = (m: UsmMessages, intents: UsmBoardIntents): TemplateResult => {
  return html`<div class="row-lead" slot=${rowHeadSlot(ADD_MILESTONE_ROW_ID)}>
    <div class="row-head">
      <button class="dpk-btn dpk-btn--ghost" type="button" @click=${() => intents.addMilestone()}>
        ${m.newMilestoneButton}
      </button>
    </div>
  </div>`;
};

const renderMilestoneRowHead = (props: BoardProps, row: UsmMilestoneRow): TemplateResult => {
  const { m, intents } = props;
  const milestoneId = row.id;
  const slot = rowHeadSlot(matrixRowIdOf(row));
  if (milestoneId === undefined) {
    return html`<div class="row-lead" slot=${slot}>
      <div class="row-head" data-unassigned="true" data-milestone=""><span>${row.name}</span></div>
      ${renderRowMeta(m, row)}
    </div>`;
  }
  return html`
    <div class="row-lead" slot=${slot}>
      <div
        class="row-head"
        data-milestone=${milestoneId}
        data-dpk-target=${targetRef({ type: 'milestone', id: milestoneId })}
        data-dpk-check="off"
        data-grill-questions=${ifDefined(grillMark(row.questions))}
      >
        <dpk-inline-edit
          draggable="false"
          .value=${row.name}
          .label=${m.milestoneNameLabel}
          @dpk-commit=${onCommit((name) => intents.renameMilestone(milestoneId, name))}
        ></dpk-inline-edit>
      </div>
      ${renderRowMeta(m, row)}
    </div>
  `;
};

const renderRowMeta = (m: UsmMessages, row: UsmMilestoneRow): TemplateResult => {
  return html`<div class="row-meta">
    ${row.timeframe === '' ? nothing : html`<span class="row-timeframe">${row.timeframe}</span>`}
    <span class="row-count">${m.storyCount(row.storyCount)}</span>
  </div>`;
};

const renderCell = (props: BoardProps, matrixRowId: string, cell: CellRef): TemplateResult => {
  const { m, vm, drag, intents } = props;
  const stories = usmCellCards(vm, cell.stepId, cell.milestoneId);
  const key = `cell:${cell.stepId}:${cell.milestoneId ?? ''}`;
  const target = drag.target({
    key,
    accepts: 'story',
    hovered: hoveredCard,
    onDrop: (drop) => intents.dropOnCell(cell, drop),
  });
  return html`
    <div
      class="cell"
      data-step=${cell.stepId}
      data-milestone=${cell.milestoneId ?? ''}
      data-column=${cell.activityId}
      data-column-step=${cell.stepId}
      data-drop=${String(drag.isOver(key))}
      slot=${cellSlot(matrixRowId, { columnId: cell.activityId, subColumnId: cell.stepId })}
      @dragenter=${target.dragenter}
      @dragover=${target.dragover}
      @dragleave=${target.dragleave}
      @drop=${target.drop}
    >
      <div class="card-list" data-testid=${`cell-${cell.stepId}-${cell.milestoneId ?? 'unassigned'}`}>
        ${repeat(
          stories,
          (card) => card.story.id,
          (card) => renderCard(props, card, ''),
        )}
      </div>
      <button
        class="dpk-add add-cell"
        type="button"
        title=${m.addStoryCellAria}
        @click=${() => intents.addStory(cell.activityId, cell.stepId, cell.milestoneId)}
      >
        ${m.addCellButton}
      </button>
    </div>
  `;
};

const renderGroupCell = (
  props: BoardProps,
  matrixRowId: string,
  activityId: string,
  milestoneId: string | undefined,
): TemplateResult => {
  const { m, vm, drag, intents } = props;
  const stories = usmGroupCellCards(vm, activityId, milestoneId);
  const firstStep = vm.activities.find((activity) => activity.id === activityId)?.steps[0];
  const key = `group:${activityId}:${milestoneId ?? ''}`;
  const target = drag.target({
    key,
    accepts: 'story',
    hovered: hoveredCard,
    onDrop: (drop) => intents.dropOnGroupCell(activityId, milestoneId, drop),
  });
  return html`
    <div
      class="cell"
      data-activity=${activityId}
      data-milestone=${milestoneId ?? ''}
      data-column=${activityId}
      data-drop=${String(drag.isOver(key))}
      slot=${cellSlot(matrixRowId, { columnId: activityId })}
      @dragenter=${target.dragenter}
      @dragover=${target.dragover}
      @dragleave=${target.dragleave}
      @drop=${target.drop}
    >
      <div class="card-list" data-testid=${`group-cell-${activityId}-${milestoneId ?? 'unassigned'}`}>
        ${repeat(
          stories,
          (card) => card.story.id,
          (card) => renderCard(props, card, card.stepName),
        )}
      </div>
      ${
        firstStep
          ? html`<button
              class="dpk-add add-cell"
              type="button"
              aria-label=${m.addStoryCellAria}
              @click=${() => intents.addStory(activityId, firstStep.id, milestoneId)}
            >
              ${m.addCellButton}
            </button>`
          : nothing
      }
    </div>
  `;
};

const renderCard = (props: BoardProps, card: UsmCardView, stepName: string): TemplateResult => {
  const { drag, intents } = props;
  const story = card.story;
  return renderStoryCard({
    card: { ...card, stepName },
    dragging: drag.isDragging('story', story.id),
    source: drag.source({ type: 'story', id: story.id }),
    select: () => intents.selectStory(story.id),
    copyStory: () => intents.copyStory(story.id),
  });
};

export type { Drop };
