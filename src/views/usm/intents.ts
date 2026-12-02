import * as v from 'valibot';

import type {
  MatrixReorderColumnDetail,
  MatrixReorderRowDetail,
  MatrixReorderSubColumnDetail,
} from '../../components/matrix';
import type { ViewRenderContext } from '../../core/shell/contracts';
import type { Drop } from '../../lib/dom/drag';
import type { UsmTab } from './board-tabs';
import type { CellRef } from './drop';
import type { UsmMessages } from './messages';
import type { UsmSettingsSectionKind } from './present';
import type { TaskDrop } from './tasks';

import { createEntityId } from '../../core/target';
import {
  addActivity,
  addEstimate,
  addLabel,
  addMember,
  addMilestone,
  addStatus,
  addStep,
  addStory,
  recordSnapshot,
} from './commands';
import { highlightOf } from './critical-path';
import { statusesToDone } from './done-status';
import { MAP_FILTER_KEYS, SHOW_FINISHED, type MapFilterKey } from './map-filter';
import {
  allUsmIds,
  findStory,
  linkUrlSchema,
  type StatusIcon,
  type StatusTone,
  type UsmMeasure,
  type UsmState,
} from './model';
import { weightChangesOf } from './weight-split';

/** What the map asks for. */
export type UsmBoardIntents = {
  readonly viewHref: (view: 'activity' | 'group') => string;
  readonly reorderMilestone: (detail: MatrixReorderRowDetail) => void;
  readonly reorderActivity: (detail: MatrixReorderColumnDetail) => void;
  readonly reorderStep: (detail: MatrixReorderSubColumnDetail) => void;
  readonly addActivity: () => void;
  readonly addStep: (activityId: string) => void;
  readonly addMilestone: () => void;
  readonly addStory: (activityId: string, stepId: string, milestoneId: string | undefined) => void;
  readonly renameActivity: (activityId: string, name: string) => void;
  readonly setActivityActor: (activityId: string, actor: string) => void;
  readonly renameStep: (stepId: string, name: string) => void;
  readonly renameMilestone: (milestoneId: string, name: string) => void;
  readonly selectStory: (storyId: string) => void;
  readonly dropOnCell: (cell: CellRef, drop: Drop<'story'>) => void;
  readonly dropOnGroupCell: (activityId: string, milestoneId: string | undefined, drop: Drop<'story'>) => void;
  /** Copies a story's id, title and links, resolved against the map. */
  readonly copyStory: (storyId: string) => void;
};

/** What the tasks tab asks for. */
export type UsmTaskIntents = {
  readonly open: (storyId: string) => void;
  /**
   * A card dropped on another cell: its assignee, its status, or both. Each is
   * a change of its own, so the activity log says which moved; only what the
   * story does not already say is recorded.
   */
  readonly dropOnCell: (drop: TaskDrop) => void;
  readonly copyStory: (storyId: string) => void;
};

export const usmTaskIntents = (
  context: ViewRenderContext<UsmState>,
  effects: Pick<UsmBoardEffects, 'selectStory' | 'copyStory'>,
): UsmTaskIntents => ({
  open: (storyId) => effects.selectStory(storyId),
  dropOnCell: (drop) => {
    const story = findStory(context.state, drop.storyId);
    if (!story) return;
    const target = { type: 'story', id: story.id };
    if ((story.assigneeId ?? null) !== drop.memberId) {
      context.dispatch({ type: 'SET_STORY_ASSIGNEE', target, payload: { memberId: drop.memberId } });
    }
    if (drop.statusId !== null && story.statusId !== drop.statusId) {
      context.dispatch({ type: 'SET_STORY_STATUS', target, payload: { statusId: drop.statusId } });
    }
  },
  copyStory: (storyId) => effects.copyStory(storyId),
});

/** What one row of a settings overview asks for. */
export type UsmRowIntents = {
  readonly assigneeIds?: readonly string[];
  readonly reorder: (id: string, after: string | null) => void;
  readonly remove: (id: string) => void;
};

export type UsmStatusIntents = {
  readonly ids: readonly string[];
  readonly add: () => void;
  readonly rename: (statusId: string, name: string) => void;
  readonly setTone: (statusId: string, tone: StatusTone) => void;
  readonly setDone: (statusId: string) => void;
  readonly setIcon: (statusId: string, icon: StatusIcon) => void;
  readonly reorder: (statusId: string, after: string | null) => void;
  readonly remove: (statusId: string) => void;
};

export type UsmLabelIntents = {
  readonly ids: readonly string[];
  readonly add: () => void;
  readonly rename: (labelId: string, name: string) => void;
  readonly setTone: (labelId: string, tone: StatusTone) => void;
  readonly reorder: (labelId: string, after: string | null) => void;
  readonly remove: (labelId: string) => void;
};

export type UsmMemberIntents = {
  readonly ids: readonly string[];
  readonly add: () => void;
  readonly rename: (memberId: string, name: string) => void;
  readonly setTone: (memberId: string, tone: StatusTone) => void;
  readonly reorder: (memberId: string, after: string | null) => void;
  readonly remove: (memberId: string) => void;
};

export type UsmMilestoneIntents = {
  readonly add: () => void;
  readonly rename: (milestoneId: string, name: string) => void;
};

/** The element's own effects: selecting a story, dropping one, and the clipboard. */
export type UsmBoardEffects = {
  readonly selectStory: (storyId: string) => void;
  readonly dropOnCell: (cell: CellRef, drop: Drop<'story'>) => void;
  readonly dropOnGroupCell: (activityId: string, milestoneId: string | undefined, drop: Drop<'story'>) => void;
  readonly copyStory: (storyId: string) => void;
};

export const usmBoardIntents = (
  context: ViewRenderContext<UsmState>,
  m: UsmMessages,
  effects: UsmBoardEffects,
): UsmBoardIntents => ({
  viewHref: (view) => context.hashFor({ view }),
  reorderMilestone: (detail) => {
    context.dispatch({
      type: 'REORDER_MILESTONE',
      target: { type: 'milestone', id: detail.rowId },
      payload: { after: detail.after },
    });
  },
  reorderActivity: (detail) => {
    context.dispatch({
      type: 'REORDER_ACTIVITY',
      target: { type: 'activity', id: detail.columnId },
      payload: { after: detail.after },
    });
  },
  reorderStep: (detail) => {
    context.dispatch({
      type: 'REORDER_STEP',
      target: { type: 'step', id: `${detail.columnId}.${detail.subColumnId}` },
      payload: { after: detail.after === null ? null : `${detail.columnId}.${detail.after}` },
    });
  },
  addActivity: () => addActivity(m, context),
  addStep: (activityId) => addStep(m, context, activityId),
  addMilestone: () => addMilestone(m, context),
  addStory: (activityId, stepId, milestoneId) => addStory(m, context, activityId, stepId, milestoneId),
  renameActivity: (activityId, name) => {
    context.dispatch({ type: 'SET_ACTIVITY_NAME', target: { type: 'activity', id: activityId }, payload: { name } });
  },
  setActivityActor: (activityId, actor) => {
    context.dispatch({ type: 'SET_ACTIVITY_ACTOR', target: { type: 'activity', id: activityId }, payload: { actor } });
  },
  renameStep: (stepId, name) => {
    context.dispatch({ type: 'SET_STEP_NAME', target: { type: 'step', id: stepId }, payload: { name } });
  },
  renameMilestone: (milestoneId, name) => {
    context.dispatch({ type: 'SET_MILESTONE_NAME', target: { type: 'milestone', id: milestoneId }, payload: { name } });
  },
  selectStory: (storyId) => effects.selectStory(storyId),
  dropOnCell: (cell, drop) => effects.dropOnCell(cell, drop),
  dropOnGroupCell: (activityId, milestoneId, drop) => effects.dropOnGroupCell(activityId, milestoneId, drop),
  copyStory: (storyId) => effects.copyStory(storyId),
});

export const usmStatusIntents = (context: ViewRenderContext<UsmState>, m: UsmMessages): UsmStatusIntents => ({
  ids: context.state.statuses.map((status) => status.id),
  add: () => addStatus(m, context),
  rename: (statusId, name) => {
    context.dispatch({ type: 'SET_STATUS_NAME', target: { type: 'status', id: statusId }, payload: { name } });
  },
  setTone: (statusId, tone) => {
    context.dispatch({ type: 'SET_STATUS_TONE', target: { type: 'status', id: statusId }, payload: { tone } });
  },
  setDone: (statusId) => {
    context.dispatch({ type: 'SET_DONE_STATUS', target: { type: 'status', id: statusId }, payload: {} });
  },
  setIcon: (statusId, icon) => {
    context.dispatch({ type: 'SET_STATUS_ICON', target: { type: 'status', id: statusId }, payload: { icon } });
  },
  reorder: (statusId, after) => {
    context.dispatch({ type: 'REORDER_STATUS', target: { type: 'status', id: statusId }, payload: { after } });
  },
  remove: (statusId) => {
    context.dispatch({ type: 'DELETE_STATUS', target: { type: 'status', id: statusId }, payload: {} });
  },
});

export const usmLabelIntents = (context: ViewRenderContext<UsmState>, m: UsmMessages): UsmLabelIntents => ({
  ids: context.state.labels.map((label) => label.id),
  add: () => addLabel(m, context),
  rename: (labelId, name) => {
    context.dispatch({ type: 'SET_LABEL_NAME', target: { type: 'label', id: labelId }, payload: { name } });
  },
  setTone: (labelId, tone) => {
    context.dispatch({ type: 'SET_LABEL_TONE', target: { type: 'label', id: labelId }, payload: { tone } });
  },
  reorder: (labelId, after) => {
    context.dispatch({ type: 'REORDER_LABEL', target: { type: 'label', id: labelId }, payload: { after } });
  },
  remove: (labelId) => {
    context.dispatch({ type: 'DELETE_LABEL', target: { type: 'label', id: labelId }, payload: {} });
  },
});

export const usmMemberIntents = (context: ViewRenderContext<UsmState>, m: UsmMessages): UsmMemberIntents => ({
  ids: context.state.members.map((member) => member.id),
  add: () => addMember(m, context),
  rename: (memberId, name) => {
    context.dispatch({ type: 'SET_MEMBER_NAME', target: { type: 'member', id: memberId }, payload: { name } });
  },
  setTone: (memberId, tone) => {
    context.dispatch({ type: 'SET_MEMBER_TONE', target: { type: 'member', id: memberId }, payload: { tone } });
  },
  reorder: (memberId, after) => {
    context.dispatch({ type: 'REORDER_MEMBER', target: { type: 'member', id: memberId }, payload: { after } });
  },
  remove: (memberId) => {
    context.dispatch({ type: 'DELETE_MEMBER', target: { type: 'member', id: memberId }, payload: {} });
  },
});

export const usmMilestoneIntents = (context: ViewRenderContext<UsmState>, m: UsmMessages): UsmMilestoneIntents => ({
  add: () => addMilestone(m, context),
  rename: (milestoneId, name) => {
    context.dispatch({ type: 'SET_MILESTONE_NAME', target: { type: 'milestone', id: milestoneId }, payload: { name } });
  },
});

/** The page's own chrome: its tabs and the map's filter and highlight, all navigation. */
export type UsmChromeIntents = {
  readonly tabHref: (tab: UsmTab) => string;
  readonly filterHref: (key: MapFilterKey, param: string | null) => string;
  readonly clearFilterHref: () => string;
  readonly showFinished: (on: boolean) => void;
  readonly toggleHighlight: () => void;
};

export const usmChromeIntents = (context: ViewRenderContext<UsmState>): UsmChromeIntents => ({
  tabHref: (tab) => context.hashFor({ tab: tab === 'map' ? null : tab }),
  filterHref: (key, param) => context.hashFor({ [key]: param }),
  clearFilterHref: () => context.hashFor(Object.fromEntries(MAP_FILTER_KEYS.map((key) => [key, null]))),
  showFinished: (on) => context.navigate({ [SHOW_FINISHED.key]: on ? SHOW_FINISHED.value : null }),
  toggleHighlight: () =>
    context.navigate({ highlight: highlightOf(context.navigation) === null ? 'critical-path' : null }),
});

export type UsmSettingsIntents =
  | ({ readonly kind: 'statuses' } & UsmStatusIntents)
  | ({ readonly kind: 'labels' } & UsmLabelIntents)
  | ({ readonly kind: 'members' } & UsmMemberIntents);

export const usmSettingsIntents = (
  kind: UsmSettingsSectionKind,
  context: ViewRenderContext<UsmState>,
  m: UsmMessages,
): UsmSettingsIntents => {
  if (kind === 'labels') return { kind, ...usmLabelIntents(context, m) };
  if (kind === 'members') return { kind, ...usmMemberIntents(context, m) };
  return { kind: 'statuses', ...usmStatusIntents(context, m) };
};

/** What the burndown asks for: the milestone it follows, the measure, and the estimates behind it. */
export type UsmBurndownIntents = {
  readonly selectMilestone: (milestoneId: string) => void;
  readonly setDueDate: (milestoneId: string, dueDate: string | null) => void;
  readonly setMeasure: (measure: UsmMeasure) => void;
  readonly recordSnapshot: () => void;
  readonly deleteSnapshot: (snapshotId: string) => void;
  readonly addEstimate: () => void;
  readonly renameEstimate: (estimateId: string, name: string) => void;
  readonly setEstimatePoints: (estimateId: string, points: number) => void;
  readonly reorderEstimate: (estimateId: string, after: string | null) => void;
  readonly removeEstimate: (estimateId: string) => void;
  readonly setWeights: (dividers: readonly number[]) => void;
};

export const usmBurndownIntents = (context: ViewRenderContext<UsmState>, m: UsmMessages): UsmBurndownIntents => ({
  selectMilestone: (milestoneId) => context.navigate({ milestone: milestoneId }),
  setDueDate: (milestoneId, dueDate) => {
    context.dispatch({
      type: 'SET_MILESTONE_DUE_DATE',
      target: { type: 'milestone', id: milestoneId },
      payload: { dueDate },
    });
  },
  setMeasure: (measure) => {
    context.dispatch({ type: 'SET_MEASURE', target: { type: 'page', id: 'usm' }, payload: { measure } });
  },
  recordSnapshot: () => recordSnapshot(context, new Date()),
  deleteSnapshot: (snapshotId) => {
    context.dispatch({ type: 'DELETE_SNAPSHOT', target: { type: 'snapshot', id: snapshotId }, payload: {} });
  },
  addEstimate: () => addEstimate(m, context),
  renameEstimate: (estimateId, name) => {
    context.dispatch({ type: 'SET_ESTIMATE_NAME', target: { type: 'estimate', id: estimateId }, payload: { name } });
  },
  setEstimatePoints: (estimateId, points) => {
    context.dispatch({
      type: 'SET_ESTIMATE_POINTS',
      target: { type: 'estimate', id: estimateId },
      payload: { points },
    });
  },
  reorderEstimate: (estimateId, after) => {
    context.dispatch({ type: 'REORDER_ESTIMATE', target: { type: 'estimate', id: estimateId }, payload: { after } });
  },
  removeEstimate: (estimateId) => {
    context.dispatch({ type: 'DELETE_ESTIMATE', target: { type: 'estimate', id: estimateId }, payload: {} });
  },
  setWeights: (dividers) => {
    for (const { statusId, weight } of weightChangesOf(statusesToDone(context.state), dividers)) {
      context.dispatch({ type: 'SET_STATUS_WEIGHT', target: { type: 'status', id: statusId }, payload: { weight } });
    }
  },
});

/** What a story's detail asks for: its own fields, its labels and links, and the way to its settings. */
export type UsmStoryDetailIntents = {
  readonly burndownHref: () => string;
  readonly storyHref: (storyId: string) => string;
  readonly rename: (name: string) => void;
  readonly setDescription: (description: string) => void;
  readonly removeStory: () => void;
  readonly setStatus: (statusId: string) => void;
  readonly setEstimate: (estimateId: string | null) => void;
  readonly setAssignee: (memberId: string | null) => void;
  readonly setLabel: (labelId: string, on: boolean) => void;
  readonly addBlocker: (blockerId: string) => void;
  readonly removeBlocker: (blockerId: string) => void;
  readonly addDependent: (dependentId: string) => void;
  readonly removeDependent: (dependentId: string) => void;
  readonly addLink: (url: string) => boolean;
  readonly removeLink: (url: string) => void;
  readonly addComment: (body: string) => boolean;
  readonly removeComment: (commentId: string) => void;
  readonly openSettings: (section: 'labels' | 'members') => void;
};

export type UsmStoryDetailEffects = {
  readonly openSettings: (section: 'labels' | 'members') => void;
};

export const usmStoryDetailIntents = (
  context: ViewRenderContext<UsmState>,
  storyId: string,
  effects: UsmStoryDetailEffects,
): UsmStoryDetailIntents => {
  const target = { type: 'story', id: storyId } as const;
  return {
    burndownHref: () => context.hashFor({ tab: 'burndown', story: null }),
    storyHref: (id) => context.hashFor({ story: id }),
    rename: (name) => {
      context.dispatch({ type: 'SET_STORY_NAME', target, payload: { name } });
    },
    setDescription: (description) => {
      context.dispatch({ type: 'SET_STORY_DESCRIPTION', target, payload: { description } });
    },
    removeStory: () => {
      if (context.dispatch({ type: 'DELETE_STORY', target, payload: {} }).ok) context.navigate({ story: null });
    },
    setStatus: (statusId) => {
      context.dispatch({ type: 'SET_STORY_STATUS', target, payload: { statusId } });
    },
    setEstimate: (estimateId) => {
      context.dispatch({ type: 'SET_STORY_ESTIMATE', target, payload: { estimateId } });
    },
    setAssignee: (memberId) => {
      context.dispatch({ type: 'SET_STORY_ASSIGNEE', target, payload: { memberId } });
    },
    setLabel: (labelId, on) => {
      context.dispatch({ type: on ? 'ADD_STORY_LABEL' : 'REMOVE_STORY_LABEL', target, payload: { labelId } });
    },
    addBlocker: (blockerId) => {
      context.dispatch({ type: 'ADD_STORY_BLOCKER', target, payload: { blockerId } });
    },
    removeBlocker: (blockerId) => {
      context.dispatch({ type: 'REMOVE_STORY_BLOCKER', target, payload: { blockerId } });
    },
    addDependent: (dependentId) => {
      context.dispatch({
        type: 'ADD_STORY_BLOCKER',
        target: { type: 'story', id: dependentId },
        payload: { blockerId: storyId },
      });
    },
    removeDependent: (dependentId) => {
      context.dispatch({
        type: 'REMOVE_STORY_BLOCKER',
        target: { type: 'story', id: dependentId },
        payload: { blockerId: storyId },
      });
    },
    addLink: (url) =>
      v.safeParse(linkUrlSchema, url).success &&
      context.dispatch({ type: 'ADD_STORY_LINK', target, payload: { url } }).ok,
    removeLink: (url) => {
      context.dispatch({ type: 'REMOVE_STORY_LINK', target, payload: { url } });
    },
    addComment: (body) => {
      const id = createEntityId('comment', allUsmIds(context.state));
      return context.dispatch({
        type: 'ADD_STORY_COMMENT',
        target,
        payload: { id, body, createdAt: new Date().toISOString() },
      }).ok;
    },
    removeComment: (commentId) => {
      context.dispatch({ type: 'DELETE_STORY_COMMENT', target, payload: { commentId } });
    },
    openSettings: (section) => effects.openSettings(section),
  };
};
