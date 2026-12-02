import type {
  ActionDescription,
  ActionTarget,
  ActionTone,
  CommentTargetOption,
  DraftAction,
  Navigation,
  NavigationPatch,
} from '../../core/types';
import type { UsmMessages } from './messages';

import { payloadFor, type ActionName } from '../../core/schema';
import { targetRef } from '../../core/target';
import { describeLink } from '../../lib/link-label';
import { usmActions } from './actions';
import { usmTabOf, usmTabsOf, type UsmTab } from './board-tabs';
import { burndownMilestoneOf, burndownOf, measureOf, momentLabel, type BurndownPoint } from './burndown';
import { criticalPathOf, highlightOf } from './critical-path';
import { dependencyOf, isFinished } from './dependencies';
import { dependencyChoices, type DependencySide } from './dependency-choices';
import { presentDependencyGraph, type DependencyGraph } from './dependency-graph';
import { doneStatusOf, statusesToDone } from './done-status';
import { presentLabelOverview, type LabelOverview } from './label-overview';
import {
  filterOptionIds,
  hiddenStatusesOf,
  toggleFilterValue,
  isFiltered,
  MAP_FILTER_KEYS,
  mapFilterOf,
  mapFilterParam,
  NO_VALUE,
  passesMapFilter,
  SHOW_FINISHED,
  type MapFilterKey,
} from './map-filter';
import { presentMemberOverview, type MemberOverview } from './member-overview';
import {
  assigneeOf,
  findActivity,
  findEstimate,
  findLabel,
  findMember,
  findMilestone,
  findStatus,
  findStep,
  findSnapshot,
  findStory,
  flatSteps,
  hasFeature,
  labelsOfStory,
  stepRefOf,
  storiesInActivity,
  storiesInCell,
  storyCountForStep,
  type Estimate,
  type Milestone,
  type StatusIcon,
  type StoryStatus,
  type StatusTone,
  type Member,
  type StoryLabel,
  type UserStory,
  type UsmMeasure,
  type UsmState,
} from './model';
import { presentStatusOverview, type StatusOverview } from './status-overview';
import { statusDistribution, statusViews, type StatusSegment, type StatusView } from './status-view';
import { storyInfoMarkdown } from './story-copy';
import { findStoryByRef } from './story-key';
import { presentTaskBoard, type TaskBoard, type TaskCell, type TaskRow } from './tasks';
import { weightDividersOf, weightsBetween } from './weight-split';

type Summary = {
  readonly title: string;
  readonly tone: ActionTone;
  readonly body?: string;
};

const arrow = (m: UsmMessages, before: unknown, after: unknown): string => {
  const afterText = typeof after === 'string' ? after : '';
  const beforeText = typeof before === 'string' ? before : undefined;
  return beforeText === undefined ? m.toValue(afterText) : m.fromTo(beforeText, afterText);
};

const reorderBody = (m: UsmMessages, after: unknown): string => {
  return typeof after === 'string' ? m.afterName(after) : m.toFront;
};

// Never throws: every lookup falls back to the raw id.
const DESCRIBERS: Record<string, (m: UsmMessages, action: DraftAction, state: UsmState) => Summary> = {
  SET_ACTIVITY_NAME: (m, action, state) => ({
    title: m.renameActivity,
    tone: 'update',
    body: arrow(
      m,
      findActivity(state, action.target.id)?.name,
      payloadFor(usmActions.SET_ACTIVITY_NAME, action)['name'] ?? '',
    ),
  }),
  SET_ACTIVITY_ACTOR: (m, action, state) => {
    const actor = payloadFor(usmActions.SET_ACTIVITY_ACTOR, action)['actor'].trim();
    return {
      title: m.changeActivityActor,
      tone: 'update',
      body:
        actor === ''
          ? m.removed(findActivity(state, action.target.id)?.actor ?? '')
          : arrow(m, findActivity(state, action.target.id)?.actor, actor),
    };
  },
  SET_STEP_NAME: (m, action, state) => ({
    title: m.renameStep,
    tone: 'update',
    body: arrow(
      m,
      findStep(state, action.target.id)?.step.name,
      payloadFor(usmActions.SET_STEP_NAME, action)['name'] ?? '',
    ),
  }),
  REORDER_STEP: (m, action) => ({
    title: m.reorderStep,
    tone: 'move',
    body: reorderBody(m, payloadFor(usmActions.REORDER_STEP, action)['after']),
  }),
  REORDER_ACTIVITY: (m, action, state) => {
    const after = payloadFor(usmActions.REORDER_ACTIVITY, action)['after'];
    return {
      title: m.reorderActivity,
      tone: 'move',
      body: reorderBody(m, after === null ? null : (findActivity(state, after)?.name ?? after)),
    };
  },
  ADD_ACTIVITY: (m, action) => ({
    title: m.addActivity,
    tone: 'create',
    body: m.added(String(payloadFor(usmActions.ADD_ACTIVITY, action)['name'] ?? '')),
  }),
  ADD_STEP: (m, action) => ({
    title: m.addStep,
    tone: 'create',
    body: m.added(String(payloadFor(usmActions.ADD_STEP, action)['name'] ?? '')),
  }),
  DELETE_ACTIVITY: (m, action, state) => ({
    title: m.deleteActivity,
    tone: 'delete',
    body: m.removed(findActivity(state, action.target.id)?.name ?? action.target.id),
  }),
  DELETE_STEP: (m, action, state) => ({
    title: m.deleteStep,
    tone: 'delete',
    body: m.removed(findStep(state, action.target.id)?.step.name ?? action.target.id),
  }),
  SET_STORY_NAME: (m, action, state) => ({
    title: m.renameStory,
    tone: 'update',
    body: arrow(
      m,
      findStory(state, action.target.id)?.name,
      payloadFor(usmActions.SET_STORY_NAME, action)['name'] ?? '',
    ),
  }),
  SET_STORY_DESCRIPTION: (m, action) => ({
    title: m.updateStoryDescription,
    tone: 'update',
    body: m.toValue(String(payloadFor(usmActions.SET_STORY_DESCRIPTION, action)['description'] ?? '').slice(0, 90)),
  }),
  SET_STORY_MILESTONE: (m, action, state) => {
    const milestoneId = payloadFor(usmActions.SET_STORY_MILESTONE, action)['milestoneId'];
    return {
      title: m.changeMilestone,
      tone: 'move',
      body:
        milestoneId === null || milestoneId === undefined
          ? m.toUnassigned
          : m.toName(findMilestone(state, String(milestoneId))?.name ?? String(milestoneId)),
    };
  },
  MOVE_STORY: (m, action, state) => ({
    title: m.moveStory,
    tone: 'move',
    body: m.toName(
      findStep(state, String(payloadFor(usmActions.MOVE_STORY, action)['stepId']))?.step.name ??
        String(payloadFor(usmActions.MOVE_STORY, action)['stepId'] ?? ''),
    ),
  }),
  REORDER_STORY: (m, action) => ({
    title: m.reorderStory,
    tone: 'move',
    body: reorderBody(m, payloadFor(usmActions.REORDER_STORY, action)['after']),
  }),
  ADD_STORY: (m, action) => ({
    title: m.addStory,
    tone: 'create',
    body: m.added(String(payloadFor(usmActions.ADD_STORY, action)['name'] ?? '')),
  }),
  DELETE_STORY: (m, action, state) => ({
    title: m.deleteStory,
    tone: 'delete',
    body: m.removed(findStory(state, action.target.id)?.name ?? action.target.id),
  }),
  SET_MILESTONE_NAME: (m, action, state) => ({
    title: m.renameMilestone,
    tone: 'update',
    body: arrow(
      m,
      findMilestone(state, action.target.id)?.name,
      payloadFor(usmActions.SET_MILESTONE_NAME, action)['name'] ?? '',
    ),
  }),
  ADD_MILESTONE: (m, action) => ({
    title: m.addMilestone,
    tone: 'create',
    body: m.added(String(payloadFor(usmActions.ADD_MILESTONE, action)['name'] ?? '')),
  }),
  DELETE_MILESTONE: (m, action, state) => ({
    title: m.deleteMilestone,
    tone: 'delete',
    body: m.removed(findMilestone(state, action.target.id)?.name ?? action.target.id),
  }),
  REORDER_MILESTONE: (m, action) => ({
    title: m.reorderMilestone,
    tone: 'move',
    body: reorderBody(m, payloadFor(usmActions.REORDER_MILESTONE, action)['after']),
  }),
  ADD_STORY_LINK: (m, action) => {
    const { url, label } = payloadFor(usmActions.ADD_STORY_LINK, action);
    return { title: m.addStoryLink, tone: 'create', body: m.added(label ?? describeLink(url).title) };
  },
  REMOVE_STORY_LINK: (m, action, state) => {
    const { url } = payloadFor(usmActions.REMOVE_STORY_LINK, action);
    const link = findStory(state, action.target.id)?.links?.find((candidate) => candidate.url === url);
    return { title: m.removeStoryLink, tone: 'delete', body: m.removed(link?.label ?? describeLink(url).title) };
  },
  ADD_STORY_COMMENT: (m, action) => ({
    title: m.addStoryComment,
    tone: 'create',
    body: m.added(payloadFor(usmActions.ADD_STORY_COMMENT, action).body),
  }),
  DELETE_STORY_COMMENT: (m, action, state) => {
    const { commentId } = payloadFor(usmActions.DELETE_STORY_COMMENT, action);
    const comment = findStory(state, action.target.id)?.comments?.find((candidate) => candidate.id === commentId);
    return { title: m.deleteStoryComment, tone: 'delete', body: m.removed(comment?.body ?? commentId) };
  },
  SET_STORY_STATUS: (m, action, state) => {
    const statusId = payloadFor(usmActions.SET_STORY_STATUS, action)['statusId'];
    return {
      title: m.changeStoryStatus,
      tone: 'update',
      body: m.toName(findStatus(state, statusId)?.name ?? statusId),
    };
  },
  ADD_STATUS: (m, action) => ({
    title: m.addStatus,
    tone: 'create',
    body: m.added(payloadFor(usmActions.ADD_STATUS, action)['name']),
  }),
  SET_STATUS_NAME: (m, action, state) => ({
    title: m.renameStatus,
    tone: 'update',
    body: arrow(m, findStatus(state, action.target.id)?.name, payloadFor(usmActions.SET_STATUS_NAME, action)['name']),
  }),
  SET_STATUS_TONE: (m, action, state) => {
    const before = findStatus(state, action.target.id)?.tone;
    const after = payloadFor(usmActions.SET_STATUS_TONE, action)['tone'];
    return {
      title: m.changeStatusTone,
      tone: 'update',
      body: arrow(m, before === undefined ? undefined : m.toneName(before), m.toneName(after)),
    };
  },
  SET_STATUS_ICON: (m, action, state) => {
    const before = findStatus(state, action.target.id)?.icon;
    const after = payloadFor(usmActions.SET_STATUS_ICON, action)['icon'];
    return {
      title: m.changeStatusIcon,
      tone: 'update',
      body: arrow(m, before === undefined ? undefined : m.iconName(before), m.iconName(after)),
    };
  },
  DELETE_STATUS: (m, action, state) => ({
    title: m.deleteStatus,
    tone: 'delete',
    body: m.removed(findStatus(state, action.target.id)?.name ?? action.target.id),
  }),
  REORDER_STATUS: (m, action) => ({
    title: m.reorderStatus,
    tone: 'move',
    body: reorderBody(m, payloadFor(usmActions.REORDER_STATUS, action)['after']),
  }),
  ADD_LABEL: (m, action) => ({
    title: m.addLabel,
    tone: 'create',
    body: m.added(payloadFor(usmActions.ADD_LABEL, action)['name']),
  }),
  SET_LABEL_NAME: (m, action, state) => ({
    title: m.renameLabel,
    tone: 'update',
    body: arrow(m, findLabel(state, action.target.id)?.name, payloadFor(usmActions.SET_LABEL_NAME, action)['name']),
  }),
  SET_LABEL_TONE: (m, action, state) => {
    const before = findLabel(state, action.target.id)?.tone;
    const after = payloadFor(usmActions.SET_LABEL_TONE, action)['tone'];
    return {
      title: m.changeLabelTone,
      tone: 'update',
      body: arrow(m, before === undefined ? undefined : m.toneName(before), m.toneName(after)),
    };
  },
  DELETE_LABEL: (m, action, state) => ({
    title: m.deleteLabel,
    tone: 'delete',
    body: m.removed(findLabel(state, action.target.id)?.name ?? action.target.id),
  }),
  REORDER_LABEL: (m, action) => ({
    title: m.reorderLabel,
    tone: 'move',
    body: reorderBody(m, payloadFor(usmActions.REORDER_LABEL, action)['after']),
  }),
  ADD_STORY_LABEL: (m, action, state) => {
    const labelId = payloadFor(usmActions.ADD_STORY_LABEL, action)['labelId'];
    return { title: m.addStoryLabel, tone: 'create', body: m.added(findLabel(state, labelId)?.name ?? labelId) };
  },
  REMOVE_STORY_LABEL: (m, action, state) => {
    const labelId = payloadFor(usmActions.REMOVE_STORY_LABEL, action)['labelId'];
    return { title: m.removeStoryLabel, tone: 'delete', body: m.removed(findLabel(state, labelId)?.name ?? labelId) };
  },
  ADD_STORY_BLOCKER: (m, action, state) => {
    const blockerId = payloadFor(usmActions.ADD_STORY_BLOCKER, action)['blockerId'];
    return { title: m.addStoryBlocker, tone: 'create', body: m.added(findStory(state, blockerId)?.name ?? blockerId) };
  },
  REMOVE_STORY_BLOCKER: (m, action, state) => {
    const blockerId = payloadFor(usmActions.REMOVE_STORY_BLOCKER, action)['blockerId'];
    return {
      title: m.removeStoryBlocker,
      tone: 'delete',
      body: m.removed(findStory(state, blockerId)?.name ?? blockerId),
    };
  },
  SET_MILESTONE_DUE_DATE: (m, action, state) => {
    const dueDate = payloadFor(usmActions.SET_MILESTONE_DUE_DATE, action)['dueDate'];
    return {
      title: m.changeMilestoneDueDate,
      tone: dueDate === null ? 'delete' : 'update',
      body: dueDate === null ? m.noDueDate : arrow(m, findMilestone(state, action.target.id)?.dueDate, dueDate),
    };
  },
  SET_STATUS_WEIGHT: (m, action, state) => {
    const before = findStatus(state, action.target.id)?.weight;
    const after = payloadFor(usmActions.SET_STATUS_WEIGHT, action)['weight'];
    return {
      title: m.changeStatusWeight,
      tone: 'update',
      body: arrow(m, before === undefined ? undefined : String(before), String(after)),
    };
  },
  SET_DONE_STATUS: (m, action, state) => ({
    title: m.setDoneStatus,
    tone: 'update',
    body: arrow(m, doneStatusOf(state)?.name, findStatus(state, action.target.id)?.name ?? action.target.id),
  }),
  SET_MEASURE: (m, action, state) => ({
    title: m.setMeasure,
    tone: 'update',
    body: arrow(m, m.measureName(measureOf(state)), m.measureName(payloadFor(usmActions.SET_MEASURE, action).measure)),
  }),
  ADD_MEMBER: (m, action) => ({
    title: m.addMember,
    tone: 'create',
    body: m.added(payloadFor(usmActions.ADD_MEMBER, action)['name']),
  }),
  SET_MEMBER_NAME: (m, action, state) => ({
    title: m.renameMember,
    tone: 'update',
    body: arrow(m, findMember(state, action.target.id)?.name, payloadFor(usmActions.SET_MEMBER_NAME, action)['name']),
  }),
  SET_MEMBER_TONE: (m, action, state) => {
    const before = findMember(state, action.target.id)?.tone;
    const after = payloadFor(usmActions.SET_MEMBER_TONE, action)['tone'];
    return {
      title: m.changeMemberTone,
      tone: 'update',
      body: arrow(m, before === undefined ? undefined : m.toneName(before), m.toneName(after)),
    };
  },
  DELETE_MEMBER: (m, action, state) => ({
    title: m.deleteMember,
    tone: 'delete',
    body: m.removed(findMember(state, action.target.id)?.name ?? action.target.id),
  }),
  REORDER_MEMBER: (m, action) => ({
    title: m.reorderMember,
    tone: 'move',
    body: reorderBody(m, payloadFor(usmActions.REORDER_MEMBER, action)['after']),
  }),
  SET_STORY_ASSIGNEE: (m, action, state) => {
    const memberId = payloadFor(usmActions.SET_STORY_ASSIGNEE, action)['memberId'];
    if (memberId === null) {
      const before = findMember(state, findStory(state, action.target.id)?.assigneeId);
      return { title: m.setStoryAssignee, tone: 'delete', body: m.removed(before?.name ?? m.noAssignee) };
    }
    return {
      title: m.setStoryAssignee,
      tone: 'update',
      body: m.toValue(findMember(state, memberId)?.name ?? memberId),
    };
  },
  ADD_ESTIMATE: (m, action) => {
    const { name, points } = payloadFor(usmActions.ADD_ESTIMATE, action);
    return { title: m.addEstimate, tone: 'create', body: m.added(m.estimateText(name, points)) };
  },
  SET_ESTIMATE_NAME: (m, action, state) => ({
    title: m.renameEstimate,
    tone: 'update',
    body: arrow(
      m,
      findEstimate(state, action.target.id)?.name,
      payloadFor(usmActions.SET_ESTIMATE_NAME, action)['name'],
    ),
  }),
  SET_ESTIMATE_POINTS: (m, action, state) => {
    const before = findEstimate(state, action.target.id)?.points;
    const after = payloadFor(usmActions.SET_ESTIMATE_POINTS, action)['points'];
    return {
      title: m.changeEstimatePoints,
      tone: 'update',
      body: arrow(m, before === undefined ? undefined : String(before), String(after)),
    };
  },
  DELETE_ESTIMATE: (m, action, state) => ({
    title: m.deleteEstimate,
    tone: 'delete',
    body: m.removed(findEstimate(state, action.target.id)?.name ?? action.target.id),
  }),
  REORDER_ESTIMATE: (m, action) => ({
    title: m.reorderEstimate,
    tone: 'move',
    body: reorderBody(m, payloadFor(usmActions.REORDER_ESTIMATE, action)['after']),
  }),
  SET_STORY_ESTIMATE: (m, action, state) => {
    const estimateId = payloadFor(usmActions.SET_STORY_ESTIMATE, action)['estimateId'];
    if (estimateId === null) return { title: m.setStoryEstimate, tone: 'delete', body: m.toValue(m.unestimated) };
    return {
      title: m.setStoryEstimate,
      tone: 'update',
      body: m.toValue(findEstimate(state, estimateId)?.name ?? estimateId),
    };
  },
  RECORD_SNAPSHOT: (m, action) => {
    const { at, tally } = payloadFor(usmActions.RECORD_SNAPSHOT, action);
    const stories = tally.reduce((sum, row) => sum + row.stories, 0);
    return { title: m.recordSnapshot, tone: 'create', body: m.snapshotSummary(momentLabel(at), stories) };
  },
  DELETE_SNAPSHOT: (m, action, state) => {
    const snapshot = findSnapshot(state, action.target.id);
    return {
      title: m.deleteSnapshot,
      tone: 'delete',
      body: m.removed(snapshot ? momentLabel(snapshot.at) : action.target.id),
    };
  },
  SET_FEATURE: (m, action) => {
    const { feature, enabled } = payloadFor(usmActions.SET_FEATURE, action);
    return {
      title: enabled ? m.enableFeature : m.disableFeature,
      tone: enabled ? 'create' : 'delete',
      body: m.featureName(feature),
    };
  },
} satisfies Record<ActionName<typeof usmActions>, (m: UsmMessages, action: DraftAction, state: UsmState) => Summary>;

export const describeUsmAction = (
  m: UsmMessages,
  action: DraftAction,
  state: UsmState,
  base?: UsmState,
): ActionDescription => {
  let summary: Summary;
  try {
    const describer = DESCRIBERS[action.type];
    const origin = base ?? state;
    summary = describer ? describer(m, action, origin) : { title: action.type, tone: 'meta' };
  } catch {
    summary = { title: action.type, tone: 'meta' };
  }
  return {
    title: summary.title,
    targetLabel: usmTargetLabel(m, state, action.target),
    tone: summary.tone,
    ...(summary.body === undefined ? {} : { summary: summary.body }),
  };
};

export const serializeUsmAction = (action: DraftAction): string => {
  return `${action.type} ${targetRef(action.target)} ${JSON.stringify(action.payload)}`;
};

export const usmTargetLabel = (m: UsmMessages, state: UsmState, target: ActionTarget): string => {
  try {
    switch (target.type) {
      case 'activity': {
        const activity = findActivity(state, target.id);
        return activity ? m.targetLabel(m.activityGroup, activity.name) : m.targetMissing(m.activityGroup, target.id);
      }
      case 'step': {
        const step = findStep(state, target.id)?.step;
        return step ? m.targetLabel(m.stepGroup, step.name) : m.targetMissing(m.stepGroup, target.id);
      }
      case 'story': {
        const story = findStory(state, target.id);
        return story ? m.targetLabel(m.storyGroup, story.name) : m.targetMissing(m.storyGroup, target.id);
      }
      case 'milestone': {
        const milestone = findMilestone(state, target.id);
        return milestone
          ? m.targetLabel(m.milestoneGroup, milestone.name)
          : m.targetMissing(m.milestoneGroup, target.id);
      }
      case 'status': {
        const status = findStatus(state, target.id);
        return status ? m.targetLabel(m.statusGroup, status.name) : m.targetMissing(m.statusGroup, target.id);
      }
      case 'label': {
        const label = findLabel(state, target.id);
        return label ? m.targetLabel(m.labelGroup, label.name) : m.targetMissing(m.labelGroup, target.id);
      }
      case 'member': {
        const member = findMember(state, target.id);
        return member ? m.targetLabel(m.memberGroup, member.name) : m.targetMissing(m.memberGroup, target.id);
      }
      case 'estimate': {
        const estimate = findEstimate(state, target.id);
        return estimate ? m.targetLabel(m.estimateGroup, estimate.name) : m.targetMissing(m.estimateGroup, target.id);
      }
      case 'snapshot': {
        const snapshot = findSnapshot(state, target.id);
        return snapshot
          ? m.targetLabel(m.snapshotGroup, momentLabel(snapshot.at))
          : m.targetMissing(m.snapshotGroup, target.id);
      }
      case 'page':
        return m.targetLabel(m.mapGroup, usmTitle(state));
      default:
        return `${target.type} · ${target.id}`;
    }
  } catch {
    return `${target.type} · ${target.id}`;
  }
};

export const usmCommentTargets = (
  m: UsmMessages,
  state: UsmState,
  _nav: Navigation,
): readonly CommentTargetOption[] => {
  const options: CommentTargetOption[] = [{ value: 'page:usm', label: m.wholeMap, group: m.mapGroup }];
  for (const activity of state.activities) {
    options.push({
      value: targetRef({ type: 'activity', id: activity.id }),
      label: activity.name,
      group: m.activityGroup,
    });
    for (const step of activity.steps) {
      options.push({
        value: targetRef({ type: 'step', id: stepRefOf(activity.id, step.id) }),
        label: `${activity.name} › ${step.name}`,
        group: m.stepGroup,
      });
    }
  }
  for (const milestone of state.milestones) {
    options.push({
      value: targetRef({ type: 'milestone', id: milestone.id }),
      label: milestone.name,
      group: m.milestoneGroup,
    });
  }
  for (const status of state.statuses) {
    options.push({ value: targetRef({ type: 'status', id: status.id }), label: status.name, group: m.statusGroup });
  }
  for (const label of state.labels) {
    options.push({ value: targetRef({ type: 'label', id: label.id }), label: label.name, group: m.labelGroup });
  }
  for (const member of state.members) {
    options.push({ value: targetRef({ type: 'member', id: member.id }), label: member.name, group: m.memberGroup });
  }
  for (const estimate of state.estimates) {
    options.push({
      value: targetRef({ type: 'estimate', id: estimate.id }),
      label: m.estimateText(estimate.name, estimate.points),
      group: m.estimateGroup,
    });
  }
  for (const snapshot of state.snapshots) {
    options.push({
      value: targetRef({ type: 'snapshot', id: snapshot.id }),
      label: momentLabel(snapshot.at),
      group: m.snapshotGroup,
    });
  }
  for (const story of state.stories) {
    options.push({ value: targetRef({ type: 'story', id: story.id }), label: story.name, group: m.storyGroup });
  }
  return options;
};

export const usmCurrentTarget = (m: UsmMessages, state: UsmState, nav: Navigation): CommentTargetOption | null => {
  const story = state.stories.find((candidate) => candidate.id === nav['story']);
  if (story) return { value: targetRef({ type: 'story', id: story.id }), label: story.name, group: m.storyGroup };
  for (const activity of state.activities) {
    const step = activity.steps.find((candidate) => candidate.id === nav['step']);
    if (step) {
      return {
        value: targetRef({ type: 'step', id: stepRefOf(activity.id, step.id) }),
        label: step.name,
        group: m.stepGroup,
      };
    }
  }
  return null;
};

export const usmTitle = (state: UsmState): string => {
  return state.title ?? 'User Story Mapping';
};

export const usmNavigationFor = (state: UsmState, target: ActionTarget): NavigationPatch | null => {
  switch (target.type) {
    case 'story': {
      const story = findStory(state, target.id);
      return {
        tab: null,
        highlight: null,
        ...Object.fromEntries(MAP_FILTER_KEYS.map((key) => [key, null])),
        // A finished story is off the map until the finished stories show.
        ...(story && isFinished(state, story) ? { [SHOW_FINISHED.key]: SHOW_FINISHED.value } : {}),
      };
    }
    case 'step':
    case 'activity':
      return { tab: null, view: null };
    case 'milestone':
      return { tab: 'milestones' };
    case 'status':
    case 'label':
    case 'member':
      // Defined in the settings, which the show opens: leaping to a page
      // would move the reader away from it for nothing.
      return null;
    case 'estimate':
    case 'snapshot':
      return hasFeature(state, 'estimates') ? { tab: 'burndown' } : null;
    default:
      return null;
  }
};

export const resolveUsmNavigation = (state: UsmState, nav: Navigation): Navigation => {
  const locatedStep = findStep(state, nav['step']);
  const activity = locatedStep?.activity ?? findActivity(state, nav['activity']) ?? state.activities[0];
  const step =
    locatedStep?.step ?? activity?.steps.find((candidate) => candidate.id === nav['step']) ?? activity?.steps[0];
  const story = findStoryByRef(state, nav['story']);
  const next: Record<string, string> = { ...nav };
  if (activity) next['activity'] = activity.id;
  else delete next['activity'];
  if (step) next['step'] = step.id;
  else delete next['step'];
  if (story) next['story'] = story.id;
  else delete next['story'];
  next['view'] = nav['view'] === 'group' ? 'group' : 'activity';
  const filter = mapFilterOf(state, nav);
  for (const key of MAP_FILTER_KEYS) {
    const param = mapFilterParam(state, key, filter[key]);
    if (param === null) delete next[key];
    else next[key] = param;
  }
  if (nav[SHOW_FINISHED.key] !== SHOW_FINISHED.value) delete next[SHOW_FINISHED.key];
  const tab = usmTabOf(state, nav);
  if (tab === 'map') delete next['tab'];
  else next['tab'] = tab;
  if (!findMilestone(state, nav['milestone'])) delete next['milestone'];
  const highlight = highlightOf(nav);
  if (highlight === null) delete next['highlight'];
  else next['highlight'] = highlight;
  return next;
};

/** How many notes a target holds. */
export type UsmCommentCount = (target: string | ActionTarget) => number;

export type UsmActivityView = {
  readonly id: string;
  readonly name: string;
  readonly actor: string | undefined;
  /** `data-grill-questions` of the activity's name. */
  readonly questions: string | undefined;
  readonly storyCount: number;
  /** The activity's steps, in order; the group view lists their names. */
  readonly steps: readonly { readonly id: string; readonly name: string }[];
  readonly progress: readonly StatusSegment[];
};

export type UsmStepView = {
  /** `activityId.stepId`: two activities may share a step id. */
  readonly ref: string;
  readonly activityId: string;
  readonly id: string;
  readonly name: string;
  readonly questions: string | undefined;
  readonly storyCount: number;
  readonly current: boolean;
};

/** A milestone row of the map; the trailing `undefined` row collects unassigned stories. */
export type UsmMilestoneRow = {
  readonly id: string | undefined;
  readonly name: string;
  /** `''` when the milestone leaves it out. */
  readonly timeframe: string;
  readonly storyCount: number;
  readonly questions?: string;
};

export type UsmCardView = {
  readonly story: UserStory;
  readonly stepName: string;
  readonly statuses: readonly StatusView[];
  readonly labels: readonly StoryLabel[];
  readonly reviewCount: number;
  readonly estimate: Estimate | null;
  readonly assignee: Member | null;
  readonly blocks: number;
  readonly waits: number;
  readonly relation: 'blocker' | 'dependent' | undefined;
  readonly highlight: 'on' | 'dimmed' | undefined;
  readonly focused: boolean;
};

export type UsmMapView = {
  readonly view: 'activity' | 'group';
  readonly hasSteps: boolean;
  readonly activities: readonly UsmActivityView[];
  readonly steps: readonly UsmStepView[];
  readonly rows: readonly UsmMilestoneRow[];
  /** Cards per map cell, keyed `cell:<stepId>:<milestoneId>`. */
  readonly cells: ReadonlyMap<string, readonly UsmCardView[]>;
  /** Cards per group-view cell, keyed `group:<activityId>:<milestoneId>`. */
  readonly groupCells: ReadonlyMap<string, readonly UsmCardView[]>;
};

const cellKeyOf = (stepId: string, milestoneId: string | undefined): string => `cell:${stepId}:${milestoneId ?? ''}`;
const groupKeyOf = (activityId: string, milestoneId: string | undefined): string =>
  `group:${activityId}:${milestoneId ?? ''}`;

/** How a card stands in the map's highlight: on it, dimmed beside it, or (with none) neither. */
const highlightMarkOf = (highlighted: ReadonlySet<string> | null, storyId: string): 'on' | 'dimmed' | undefined => {
  if (highlighted === null) return undefined;
  return highlighted.has(storyId) ? 'on' : 'dimmed';
};

/** How a card relates to the open story: one it waits on, or one waiting on it. */
const relationOf = (
  state: UsmState,
  openId: string | undefined,
  story: UserStory,
): 'blocker' | 'dependent' | undefined => {
  if (openId === undefined || openId === story.id) return undefined;
  if (story.blockedBy?.includes(openId)) return 'dependent';
  return state.stories.find((candidate) => candidate.id === openId)?.blockedBy?.includes(story.id)
    ? 'blocker'
    : undefined;
};

const presentUsmCard = (
  state: UsmState,
  comments: UsmCommentCount,
  highlighted: ReadonlySet<string> | null,
  openStoryId: string | undefined,
  statuses: readonly StatusView[],
  story: UserStory,
): UsmCardView => {
  const dependency = dependencyOf(state, story.id);
  return {
    story,
    stepName: findStep(state, stepRefOf(story.activityId, story.stepId))?.step.name ?? '',
    statuses,
    labels: labelsOfStory(state, story),
    reviewCount: comments({ type: 'story', id: story.id }),
    estimate: hasFeature(state, 'estimates') ? (findEstimate(state, story.estimateId) ?? null) : null,
    assignee: hasFeature(state, 'assignees') ? (assigneeOf(state, story) ?? null) : null,
    blocks: dependency.dependents.length,
    waits: dependency.openBlockers,
    relation: relationOf(state, openStoryId, story),
    highlight: highlightMarkOf(highlighted, story.id),
    focused: openStoryId === story.id,
  };
};

const milestoneRowsOf = (m: UsmMessages, state: UsmState): readonly UsmMilestoneRow[] => {
  const countOf = (id: string | undefined): number => state.stories.filter((story) => story.milestoneId === id).length;
  return [
    ...state.milestones.map(({ id, name, timeframe, questions }) => ({
      id,
      name,
      timeframe: timeframe?.trim() ?? '',
      storyCount: countOf(id),
      ...(questions === undefined ? {} : { questions }),
    })),
    { id: undefined, name: m.unassigned, timeframe: '', storyCount: countOf(undefined) },
  ];
};

export const presentUsmMap = (
  m: UsmMessages,
  state: UsmState,
  nav: Navigation,
  comments: UsmCommentCount,
  highlighted: ReadonlySet<string> | null,
): UsmMapView => {
  const view = nav['view'] === 'group' ? 'group' : 'activity';
  const columns = flatSteps(state);
  const statuses = statusViews(state);
  const openStoryId = nav['story'];
  const filter = mapFilterOf(state, nav);
  const card = (story: UserStory): UsmCardView =>
    presentUsmCard(state, comments, highlighted, openStoryId, statuses, story);
  const rows = milestoneRowsOf(m, state);
  const cells = new Map<string, readonly UsmCardView[]>();
  const groupCells = new Map<string, readonly UsmCardView[]>();
  if (view === 'activity') {
    for (const row of rows) {
      for (const { step } of columns) {
        cells.set(
          cellKeyOf(step.id, row.id),
          storiesInCell(state, step.id, row.id)
            .filter((story) => passesMapFilter(filter, story))
            .map(card),
        );
      }
    }
  } else {
    for (const row of rows) {
      for (const activity of state.activities) {
        groupCells.set(
          groupKeyOf(activity.id, row.id),
          storiesInActivity(state, activity.id, row.id)
            .filter((story) => passesMapFilter(filter, story))
            .map(card),
        );
      }
    }
  }
  return {
    view,
    hasSteps: columns.length > 0,
    activities: state.activities.map((activity) => ({
      id: activity.id,
      name: activity.name,
      actor: activity.actor,
      questions: activity.questions,
      storyCount: state.stories.filter((story) => story.activityId === activity.id).length,
      steps: activity.steps.map((step) => ({ id: step.id, name: step.name })),
      progress: statusDistribution(
        state,
        state.stories.filter((story) => story.activityId === activity.id),
      ),
    })),
    steps: columns.map(({ activity, step }) => ({
      ref: stepRefOf(activity.id, step.id),
      activityId: activity.id,
      id: step.id,
      name: step.name,
      questions: step.questions,
      storyCount: storyCountForStep(state, step.id),
      current: nav['step'] === step.id,
    })),
    rows,
    cells,
    groupCells,
  };
};

/** The tasks tab's swimlanes, each card drawn as the map draws it, without the map's relations and highlight. */
export type UsmTaskBoardView = Omit<TaskBoard, 'rows'> & {
  readonly rows: readonly (Omit<TaskRow, 'cells'> & {
    readonly cells: readonly (Omit<TaskCell, 'cards'> & { readonly cards: readonly UsmCardView[] })[];
  })[];
};

export const presentUsmTaskBoard = (state: UsmState, nav: Navigation, comments: UsmCommentCount): UsmTaskBoardView => {
  const board = presentTaskBoard(state);
  const statuses = statusViews(state);
  const openStoryId = nav['story'];
  return {
    ...board,
    rows: board.rows.map((row) => ({
      ...row,
      cells: row.cells.map((cell) => ({
        ...cell,
        cards: cell.cards.map(({ story, stepName }) => ({
          ...presentUsmCard(state, comments, null, openStoryId, statuses, story),
          stepName,
          relation: undefined,
        })),
      })),
    })),
  };
};

/** The cards of one activity-view cell. */
export const usmCellCards = (vm: UsmMapView, stepId: string, milestoneId: string | undefined): readonly UsmCardView[] =>
  vm.cells.get(cellKeyOf(stepId, milestoneId)) ?? [];

/** The cards of one group-view cell. */
export const usmGroupCellCards = (
  vm: UsmMapView,
  activityId: string,
  milestoneId: string | undefined,
): readonly UsmCardView[] => vm.groupCells.get(groupKeyOf(activityId, milestoneId)) ?? [];

/** One page tab with what it counts, as the bar draws it. */
export type UsmPageTabView = { readonly tab: UsmTab; readonly count: number };

const tabCountOf = (state: UsmState, tab: UsmTab): number => {
  switch (tab) {
    case 'map':
      return state.stories.length;
    case 'list':
      return state.stories.length;
    case 'dependencies':
      return state.stories.reduce((sum, story) => sum + (story.blockedBy?.length ?? 0), 0);
    case 'tasks':
      return state.stories.length;
    case 'milestones':
      return state.milestones.length;
    case 'burndown':
      return state.snapshots.length;
  }
};

export const presentUsmTabs = (state: UsmState): readonly UsmPageTabView[] =>
  usmTabsOf(state).map((tab) => ({ tab, count: tabCountOf(state, tab) }));

export const presentUsmTab = (state: UsmState, nav: Navigation): UsmTab => usmTabOf(state, nav);

export type UsmHighlightView = {
  readonly on: boolean;
  /** How many stories the critical path holds; `null` while it is off. */
  readonly count: number | null;
};

export const presentUsmHighlight = (state: UsmState, nav: Navigation): UsmHighlightView => {
  const on = highlightOf(nav) === 'critical-path';
  return { on, count: on ? criticalPathOf(state).ids.size : null };
};

/** The dependencies tab: the figure, and the open story when the figure draws it. */
export type UsmDependenciesView = {
  readonly graph: DependencyGraph;
  readonly selection: string | null;
};

export const presentUsmDependencies = (state: UsmState, nav: Navigation): UsmDependenciesView => {
  const storyId = nav['story'];
  const graph = presentDependencyGraph(state, { critical: highlightOf(nav) === 'critical-path' });
  // Only a story the figure draws can be focused in it.
  const selection = storyId !== undefined && graph.nodes.some((node) => node.id === storyId) ? storyId : null;
  return { graph, selection };
};

/** What the map's filter draws: one field per key that has anything to choose, in the order the keys are declared. */
export type UsmFilterMark =
  | { readonly kind: 'status'; readonly icon: StatusIcon; readonly progress: number | undefined }
  | { readonly kind: 'dot'; readonly tone: StatusTone | undefined }
  | { readonly kind: 'points'; readonly points: number }
  | { readonly kind: 'none' };

export type UsmFilterOptionView = {
  readonly id: string;
  readonly name: string;
  readonly count: number;
  readonly mark: UsmFilterMark;
  readonly tone: StatusTone | undefined;
  /** What the option's link puts in the hash, or `null` to clear the key. */
  readonly param: string | null;
  readonly none: boolean;
};

export type UsmFilterFieldView = {
  readonly key: MapFilterKey;
  readonly options: readonly UsmFilterOptionView[];
  readonly selected: ReadonlySet<string>;
  readonly summary: string;
};

export type UsmFilterView = {
  readonly fields: readonly UsmFilterFieldView[];
  readonly filtered: boolean;
  readonly showFinished: { readonly label: string; readonly shown: boolean; readonly count: number } | null;
};

const filterOptionCount = (
  state: UsmState,
  hiddenStatusIds: ReadonlySet<string>,
  test: (story: UserStory) => boolean,
): number =>
  state.stories.filter((story) => story.statusId === undefined || !hiddenStatusIds.has(story.statusId)).filter(test)
    .length;

const filterOptionsOf = (
  m: UsmMessages,
  state: UsmState,
  hiddenStatusIds: ReadonlySet<string>,
  selected: ReadonlySet<string>,
  key: MapFilterKey,
): readonly UsmFilterOptionView[] => {
  const count = (test: (story: UserStory) => boolean): number => filterOptionCount(state, hiddenStatusIds, test);
  /** The hash value that turns one option on over what the reader already selected. */
  const paramOf = (id: string, selected: ReadonlySet<string>): string | null =>
    mapFilterParam(state, key, toggleFilterValue(selected, id));
  switch (key) {
    case 'status':
      return statusViews(state)
        .filter((view) => !hiddenStatusIds.has(view.id))
        .map((view) => ({
          id: view.id,
          name: view.name,
          count: count((story) => story.statusId === view.id),
          mark: { kind: 'status', icon: view.icon, progress: view.progress },
          tone: view.tone,
          param: paramOf(view.id, selected),
          none: false,
        }));
    case 'label':
      return filterOptionIds(state, key).map((id) => {
        const label = state.labels.find((each) => each.id === id);
        return {
          id,
          name: label?.name ?? m.noLabel,
          count: count((story) => (label ? (story.labelIds ?? []).includes(id) : (story.labelIds ?? []).length === 0)),
          mark: { kind: 'dot', tone: label?.tone },
          tone: label?.tone,
          param: paramOf(id, selected),
          none: id === NO_VALUE,
        };
      });
    case 'estimate':
      return filterOptionIds(state, key).map((id) => {
        const estimate = findEstimate(state, id);
        return {
          id,
          name: estimate?.name ?? m.unestimatedFilter,
          count: count((story) => (story.estimateId ?? NO_VALUE) === id),
          mark: estimate ? { kind: 'points', points: estimate.points } : { kind: 'none' },
          tone: undefined,
          param: paramOf(id, selected),
          none: id === NO_VALUE,
        };
      });
    case 'assignee':
      return filterOptionIds(state, key).map((id) => {
        const member = findMember(state, id);
        return {
          id,
          name: member?.name ?? m.noAssigneeFilter,
          count: count((story) => (story.assigneeId ?? NO_VALUE) === id),
          mark: { kind: 'dot', tone: member?.tone },
          tone: member?.tone,
          param: paramOf(id, selected),
          none: id === NO_VALUE,
        };
      });
  }
};

const filterSummary = (m: UsmMessages, chosen: readonly UsmFilterOptionView[]): string => {
  const [first] = chosen;
  if (!first) return m.filterAll;
  return chosen.length === 1 ? first.name : `${first.name} +${chosen.length - 1}`;
};

export const presentUsmFilter = (m: UsmMessages, state: UsmState, nav: Navigation): UsmFilterView => {
  const keys = MAP_FILTER_KEYS.filter((key) => filterOptionIds(state, key).length > 0);
  const filter = mapFilterOf(state, nav);
  const done = doneStatusOf(state);
  const showFinished =
    done === undefined || state.statuses.length < 2
      ? null
      : {
          label: m.showFinished(done.name),
          shown: hiddenStatusesOf(state, nav).size === 0,
          count: state.stories.filter((story) => isFinished(state, story)).length,
        };
  return {
    fields: keys.map((key) => {
      const selected = filter[key];
      const options = filterOptionsOf(m, state, filter.hiddenStatusIds, selected, key);
      const chosen = options.filter((option) => selected.has(option.id));
      return { key, options, selected, summary: filterSummary(m, chosen) };
    }),
    filtered: isFiltered(filter),
    showFinished,
  };
};

/** The step picker a drop on another activity opens; `null` when there is no such activity or story. */
export type UsmMoveDialogView = {
  readonly storyName: string;
  readonly steps: readonly { readonly id: string; readonly name: string }[];
};

export const presentUsmMoveDialog = (
  state: UsmState,
  storyId: string,
  activityId: string,
): UsmMoveDialogView | null => {
  const story = findStory(state, storyId);
  const activity = findActivity(state, activityId);
  if (!story || !activity) return null;
  return { storyName: story.name, steps: activity.steps.map((step) => ({ id: step.id, name: step.name })) };
};

/** The settings panel's own content, one overview at a time. */
export type UsmSettingsSectionKind = 'statuses' | 'labels' | 'members';

export type UsmSettingsView =
  | { readonly kind: 'statuses'; readonly overview: StatusOverview }
  | { readonly kind: 'labels'; readonly overview: LabelOverview }
  | { readonly kind: 'members'; readonly overview: MemberOverview };

export const presentUsmSettings = (kind: UsmSettingsSectionKind, state: UsmState): UsmSettingsView => {
  if (kind === 'labels') return { kind, overview: presentLabelOverview(state) };
  if (kind === 'members') return { kind, overview: presentMemberOverview(state) };
  return { kind: 'statuses', overview: presentStatusOverview(state) };
};

/** One recorded snapshot in the burndown's side panel. */
export type UsmSnapshotView = {
  readonly id: string;
  readonly at: string;
  readonly storyCount: number;
};

/** What the burndown draws: the milestone it follows, its charts, and the settings behind them. */
export type UsmBurndownView = {
  readonly milestones: readonly { readonly id: string; readonly name: string }[];
  readonly milestone: Milestone | null;
  readonly measure: UsmMeasure;
  readonly combined: readonly BurndownPoint[];
  readonly due: number | null;
  readonly byStatus: readonly { readonly status: StoryStatus; readonly points: readonly BurndownPoint[] }[];
  /** `Date.now()` of the render: the charts end at today. */
  readonly now: number;
  readonly unestimated: number;
  readonly snapshots: readonly UsmSnapshotView[];
  readonly estimates: readonly Estimate[];
  readonly weights: {
    readonly statuses: readonly StatusView[];
    readonly dividers: readonly number[];
  };
  readonly scale: string;
  readonly weightSummary: string;
};

export const presentUsmBurndown = (state: UsmState, nav: Navigation, now: Date): UsmBurndownView => {
  const milestone = burndownMilestoneOf(state, nav) ?? null;
  const measure = measureOf(state);
  const burndown = milestone === null ? null : burndownOf(state, milestone.id, now.getTime());
  const statuses = statusesToDone(state);
  const dividers = weightDividersOf(statuses);
  return {
    milestones: state.milestones.map((option) => ({ id: option.id, name: option.name })),
    milestone,
    measure,
    combined: burndown?.combined ?? [],
    due: burndown?.due ?? null,
    byStatus: burndown?.byStatus ?? [],
    now: now.getTime(),
    unestimated:
      milestone === null
        ? 0
        : state.stories.filter((story) => story.milestoneId === milestone.id && story.estimateId === undefined).length,
    snapshots: [...state.snapshots].reverse().map((snapshot) => ({
      id: snapshot.id,
      at: momentLabel(snapshot.at),
      storyCount: snapshot.tally.reduce((sum, row) => sum + row.stories, 0),
    })),
    estimates: state.estimates,
    weights: { statuses: statusViews(state).slice(0, statuses.length), dividers },
    scale: state.estimates.map((estimate) => `${estimate.name} ${estimate.points}`).join(' · '),
    weightSummary: weightsBetween(dividers)
      .map((weight, index) => `${statuses[index]?.name ?? ''} ${Math.round(weight * 10) / 10}`)
      .join(' · '),
  };
};

/** One story in a dependency list: where it sits, how it reads, and whether it is finished. */
export type UsmDependencyRowView = {
  readonly id: string;
  readonly name: string;
  readonly tone: StatusTone | undefined;
  readonly icon: { readonly icon: StatusIcon; readonly progress: number | undefined } | null;
  readonly finished: boolean;
};

/** A story the dependency picker offers, with the place it sits for the list's second line. */
export type UsmDependencyChoiceView = {
  readonly id: string;
  readonly name: string;
  readonly tone: StatusTone | undefined;
  readonly icon: { readonly icon: StatusIcon; readonly progress: number | undefined } | null;
  readonly place: readonly string[];
};

export const presentUsmDependencyChoices = (
  state: UsmState,
  storyId: string,
  side: DependencySide,
  query: string,
): readonly UsmDependencyChoiceView[] => {
  const views = statusViews(state);
  return dependencyChoices(state, storyId, side, query).map(({ story, place }) => {
    const status = views.find((view) => view.id === story.statusId);
    return {
      id: story.id,
      name: story.name,
      tone: status?.tone,
      icon: status === undefined ? null : { icon: status.icon, progress: status.progress },
      place,
    };
  });
};

/** A link the story carries, as the list labels it. */
export type UsmLinkView = {
  readonly url: string;
  readonly text: string;
  readonly title: string;
  readonly kind: ReturnType<typeof describeLink>['kind'];
};

export type UsmStoryLabelView = {
  readonly id: string;
  readonly name: string;
  readonly tone: StatusTone;
  readonly on: boolean;
};

export type UsmEstimateOptionView = {
  readonly id: string | null;
  readonly name: string;
  readonly title: string;
};

/** What a story's detail draws, derived in one place from the map. */
export type UsmStoryDetailView = {
  readonly story: UserStory;
  readonly where: { readonly activity: string; readonly step: string } | null;
  readonly milestoneName: string;
  readonly statuses: readonly StatusView[];
  readonly hasEstimates: boolean;
  readonly hasAssignees: boolean;
  readonly estimateOptions: readonly UsmEstimateOptionView[];
  readonly members: readonly Member[];
  readonly labels: readonly UsmStoryLabelView[];
  readonly dependencies: {
    readonly blockers: readonly UsmDependencyRowView[];
    readonly dependents: readonly UsmDependencyRowView[];
  };
  readonly links: readonly UsmLinkView[];
  readonly comments: readonly NonNullable<UserStory['comments']>[number][];
  /** The story as its "copy the info" menu writes it. */
  readonly infoMarkdown: string;
};

export const presentUsmStoryDetail = (m: UsmMessages, state: UsmState, story: UserStory): UsmStoryDetailView => {
  const views = statusViews(state);
  const rowOf = (id: string): UsmDependencyRowView | null => {
    const other = findStory(state, id);
    if (!other) return null;
    const status = views.find((view) => view.id === other.statusId);
    return {
      id,
      name: other.name,
      tone: status?.tone,
      icon: status === undefined ? null : { icon: status.icon, progress: status.progress },
      finished: isFinished(state, other),
    };
  };
  const dependency = dependencyOf(state, story.id);
  const carried = new Set(story.labelIds ?? []);
  const located = findStep(state, `${story.activityId}.${story.stepId}`);
  return {
    story,
    where: located === undefined ? null : { activity: located.activity.name, step: located.step.name },
    milestoneName: findMilestone(state, story.milestoneId)?.name ?? m.unassigned,
    statuses: views,
    hasEstimates: hasFeature(state, 'estimates') && state.estimates.length > 0,
    hasAssignees: hasFeature(state, 'assignees'),
    estimateOptions: [
      { id: null, name: m.unestimated, title: m.unestimated },
      ...state.estimates.map((estimate) => ({
        id: estimate.id,
        name: estimate.name,
        title: m.estimateText(estimate.name, estimate.points),
      })),
    ],
    members: state.members,
    labels: state.labels.map((label) => ({
      id: label.id,
      name: label.name,
      tone: label.tone,
      on: carried.has(label.id),
    })),
    dependencies: {
      blockers: dependency.blockers.flatMap((id) => rowOf(id) ?? []),
      dependents: dependency.dependents.flatMap((id) => rowOf(id) ?? []),
    },
    links: (story.links ?? []).map((link) => {
      const label = describeLink(link.url);
      return { url: link.url, text: link.label ?? label.text, title: label.title, kind: label.kind };
    }),
    comments: story.comments ?? [],
    infoMarkdown: mustStoryInfoMarkdown(m, state, story),
  };
};

/** The copy menu's text, kept out of the template. */
const mustStoryInfoMarkdown = (m: UsmMessages, state: UsmState, story: UserStory): string =>
  storyInfoMarkdown(m, state, story);
