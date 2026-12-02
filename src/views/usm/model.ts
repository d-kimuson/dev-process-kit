import { sortBy } from 'es-toolkit/array';
import * as v from 'valibot';

import { findBlockerCycle } from '../../core/dependencies';
import { questionRefsSchema } from '../../core/grill';
import { entityIdSchema, splitPath } from '../../core/schema';
import { httpUrlSchema } from '../../lib/link';

export type BackboneStep = {
  readonly id: string;
  readonly name: string;
  /** The page's questions (grill) this is about, space-separated refs (`Q1 Q4`): its Q badges. */
  readonly questions?: string;
};

export type BackboneActivity = {
  readonly id: string;
  readonly name: string;
  /** Whose experience it is (`管理者`, `一般ユーザー`), shown as a label. */
  readonly actor?: string;
  readonly steps: readonly BackboneStep[];
  /** The page's questions (grill) this is about, space-separated refs (`Q1 Q4`): its Q badges. */
  readonly questions?: string;
};

export type Milestone = {
  readonly id: string;
  readonly name: string;
  /** When the slice is meant to ship, as free text (`2026年10月`, `Q4`). */
  readonly timeframe?: string;
  /** What the slice stands for (`必要最低限の機能群`). */
  readonly description?: string;
  /** The day the slice is due, `YYYY-MM-DD`: where its burndown has to reach zero. */
  readonly dueDate?: string;
  /** The page's questions (grill) this is about, space-separated refs (`Q1 Q4`): its Q badges. */
  readonly questions?: string;
};

/** Palette tokens (`--dpk-<tone>`) a status may color its stories with; `gray` is the neutral ink. */
export const STATUS_TONES = ['gray', 'blue', 'violet', 'green', 'amber', 'accent'] as const;

export type StatusTone = (typeof STATUS_TONES)[number];

/** Icons a status may show; `progress` is a ring that fills up with the status's place in the workflow. */
export const STATUS_ICONS = [
  'progress',
  'circle',
  'lightbulb',
  'flag',
  'play',
  'clock',
  'eye',
  'pause',
  'check',
  'x',
] as const;

export type StatusIcon = (typeof STATUS_ICONS)[number];

export type StoryStatus = {
  readonly id: string;
  readonly name: string;
  readonly tone: StatusTone;
  readonly icon: StatusIcon;
  /**
   * Parts of 10 a story's work done here takes (another total read as a ratio); left out it counts 1.
   */
  readonly weight?: number;
};

export type Estimate = {
  readonly id: string;
  readonly name: string;
  readonly points: number;
};

export type TallyRow = {
  /** Left out for the stories in no milestone. */
  readonly milestoneId?: string;
  /** Left out on a map without statuses. */
  readonly statusId?: string;
  readonly stories: number;
  readonly points: number;
};

/** The map's totals at one moment: later edits do not rewrite it, and the burndown is drawn from it. */
export type Snapshot = {
  readonly id: string;
  /** When it was taken, as an ISO timestamp. */
  readonly at: string;
  readonly tally: readonly TallyRow[];
};

export type StoryLabel = {
  readonly id: string;
  readonly name: string;
  readonly tone: StatusTone;
};

export type Member = {
  readonly id: string;
  readonly name: string;
  readonly tone: StatusTone;
};

/** Parts a team may do without, off unless the base turns them on; while one is off what it holds is kept, only left out of sight. */
export const USM_FEATURES = ['estimates', 'assignees'] as const;

export type UsmFeature = (typeof USM_FEATURES)[number];

export const USM_MEASURES = ['stories', 'points', 'weighted'] as const;

export type UsmMeasure = (typeof USM_MEASURES)[number];

export type StoryLink = {
  readonly url: string;
  /** Shown instead of the label derived from the URL. */
  readonly label?: string;
};

/** A comment kept on a story as part of the map; unlike a review comment it stays once answered. */
export type StoryComment = {
  readonly id: string;
  readonly body: string;
  /** When it was written, as an ISO timestamp; left out, the time is not known. */
  readonly createdAt?: string;
};

export type UserStory = {
  readonly id: string;
  /**
   * Unique on the map, `STORY-<number>`; left out, the story takes the number after the highest.
   */
  readonly number: number;
  readonly name: string;
  readonly description?: string;
  readonly activityId: string;
  readonly stepId: string;
  readonly milestoneId?: string;
  /**
   * Left out, the first status while the map has statuses; a map without statuses has none.
   */
  readonly statusId?: string;
  readonly links?: readonly StoryLink[];
  /** The labels the story carries, each once. */
  readonly labelIds?: readonly string[];
  /** The stories that must be finished before this one can start, each once; never a cycle. */
  readonly blockedBy?: readonly string[];
  /** Its size on the map's estimate scale; left out, it is not estimated yet. */
  readonly estimateId?: string;
  /** The member it is assigned to; left out, no one is. */
  readonly assigneeId?: string;
  /** Comments kept on the story, oldest first. */
  readonly comments?: readonly StoryComment[];
  /** The page's questions (grill) this is about, space-separated refs (`Q1 Q4`): its Q badges. */
  readonly questions?: string;
};

export type UsmState = {
  readonly title?: string;
  /** The optional features turned on, in the order of `USM_FEATURES`. */
  readonly features: readonly UsmFeature[];
  /**
   * Left out, by points once the map has an estimate scale, else by stories; while estimates are off the work is counted in stories.
   */
  readonly measure?: UsmMeasure;
  /**
   * It and every status after it count as done; left out, the last status is.
   */
  readonly doneStatusId?: string;
  readonly activities: readonly BackboneActivity[];
  readonly milestones: readonly Milestone[];
  readonly statuses: readonly StoryStatus[];
  readonly labels: readonly StoryLabel[];
  readonly members: readonly Member[];
  readonly estimates: readonly Estimate[];
  readonly stories: readonly UserStory[];
  readonly snapshots: readonly Snapshot[];
};

/** A real calendar day as `YYYY-MM-DD`: `2026-02-30` is not one. */
export const dueDateSchema = v.pipe(
  v.string(),
  v.isoDate(),
  v.check((value) => {
    const [year = 0, month = 0, day = 0] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }, 'a due date must be a calendar day'),
);
export const statusWeightSchema = v.pipe(v.number(), v.finite(), v.minValue(0));
export const estimatePointsSchema = v.pipe(v.number(), v.finite(), v.minValue(0));
export const tallyRowSchema = v.strictObject({
  milestoneId: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  statusId: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  stories: v.pipe(v.number(), v.integer(), v.minValue(0)),
  points: v.pipe(v.number(), v.finite(), v.minValue(0)),
});
export const snapshotAtSchema = v.pipe(v.string(), v.isoTimestamp());
const stepSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  name: v.pipe(v.string(), v.minLength(1)),
  questions: questionRefsSchema,
});
const activitySchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  actor: v.exactOptional(v.string()),
  steps: v.optional(v.array(stepSchema), []),
  questions: questionRefsSchema,
});
const milestoneSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  name: v.pipe(v.string(), v.minLength(1)),
  timeframe: v.exactOptional(v.string()),
  description: v.exactOptional(v.string()),
  dueDate: v.exactOptional(dueDateSchema),
  questions: questionRefsSchema,
});
export const statusToneSchema = v.picklist(STATUS_TONES);
export const statusIconSchema = v.picklist(STATUS_ICONS);
/** Only web links: a story never points at `javascript:` or a local file. */
export const linkUrlSchema = httpUrlSchema;
const linkSchema = v.strictObject({ url: linkUrlSchema, label: v.exactOptional(v.pipe(v.string(), v.minLength(1))) });
const statusSchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  tone: v.optional(statusToneSchema),
  icon: v.optional(statusIconSchema),
  weight: v.exactOptional(statusWeightSchema),
});
const labelSchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  tone: v.optional(statusToneSchema),
});
/** A comment's text: never blank. */
export const storyCommentBodySchema = v.pipe(
  v.string(),
  v.check((body) => body.trim() !== '', 'a comment needs some text'),
);
const storyCommentSchema = v.strictObject({
  id: entityIdSchema,
  body: storyCommentBodySchema,
  createdAt: v.exactOptional(snapshotAtSchema),
});
export const storyNumberSchema = v.pipe(v.number(), v.integer(), v.minValue(1));
const storySchema = v.strictObject({
  id: entityIdSchema,
  number: v.exactOptional(storyNumberSchema),
  name: v.pipe(v.string(), v.minLength(1)),
  description: v.exactOptional(v.string()),
  activityId: v.pipe(v.string(), v.minLength(1)),
  stepId: v.pipe(v.string(), v.minLength(1)),
  milestoneId: v.exactOptional(v.string()),
  statusId: v.exactOptional(v.string()),
  links: v.exactOptional(v.array(linkSchema)),
  labelIds: v.exactOptional(v.array(v.pipe(v.string(), v.minLength(1)))),
  blockedBy: v.exactOptional(v.array(v.pipe(v.string(), v.minLength(1)))),
  estimateId: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  assigneeId: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  comments: v.exactOptional(v.array(storyCommentSchema)),
  questions: questionRefsSchema,
});
const memberSchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  tone: v.optional(statusToneSchema),
});
export const usmFeatureSchema = v.picklist(USM_FEATURES);
export const usmMeasureSchema = v.picklist(USM_MEASURES);
const estimateSchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  points: estimatePointsSchema,
});
const snapshotSchema = v.strictObject({
  id: entityIdSchema,
  at: snapshotAtSchema,
  tally: v.array(tallyRowSchema),
});

export const usmBaseSchema = v.strictObject({
  title: v.exactOptional(v.string()),
  features: v.optional(v.array(usmFeatureSchema), []),
  measure: v.exactOptional(usmMeasureSchema),
  doneStatusId: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  activities: v.optional(v.array(activitySchema), []),
  milestones: v.optional(v.array(milestoneSchema), []),
  statuses: v.optional(v.array(statusSchema), []),
  labels: v.optional(v.array(labelSchema), []),
  members: v.optional(v.array(memberSchema), []),
  estimates: v.optional(v.array(estimateSchema), []),
  stories: v.optional(v.array(storySchema), []),
  snapshots: v.optional(v.array(snapshotSchema), []),
});

export const defaultStatusTone = (index: number): StatusTone => STATUS_TONES[index % STATUS_TONES.length] ?? 'gray';

/** Takes the palette by position, skipping the neutral gray so a fresh label stands out from the card. */
export const defaultLabelTone = (index: number): StatusTone => defaultStatusTone(index + 1);

export const parseUsmBase = (input: unknown): UsmState => {
  const raw = v.parse(usmBaseSchema, input);
  if (new Set(raw.features).size !== raw.features.length) throw new Error('the base turns a feature on twice');
  const firstStatus = raw.statuses[0]?.id;
  const numbers = raw.stories.flatMap((story) => (story.number === undefined ? [] : [story.number]));
  const repeated = numbers.find((number, index) => numbers.indexOf(number) !== index);
  if (repeated !== undefined) throw new Error(`two stories share the number ${repeated}`);
  let nextNumber = Math.max(0, ...numbers);
  const parsed: UsmState = {
    ...raw,
    stories: raw.stories.map((story) => ({
      ...story,
      number: story.number ?? ++nextNumber,
      ...(firstStatus === undefined || story.statusId !== undefined ? {} : { statusId: firstStatus }),
    })),
    statuses: raw.statuses.map((status, index) => ({
      ...status,
      tone: status.tone ?? defaultStatusTone(index),
      icon: status.icon ?? 'progress',
    })),
    labels: raw.labels.map((label, index) => ({ ...label, tone: label.tone ?? defaultLabelTone(index) })),
    members: raw.members.map((member, index) => ({ ...member, tone: member.tone ?? defaultLabelTone(index) })),
    features: USM_FEATURES.filter((feature) => raw.features.includes(feature)),
  };
  const stepIds = new Map<string, string>();
  for (const activity of parsed.activities) {
    for (const step of activity.steps) stepIds.set(step.id, activity.id);
  }
  const milestoneIds = new Set(parsed.milestones.map((milestone) => milestone.id));
  const statusIds = new Set(parsed.statuses.map((status) => status.id));
  const labelIds = new Set(parsed.labels.map((label) => label.id));
  if (parsed.doneStatusId !== undefined && !statusIds.has(parsed.doneStatusId)) {
    throw new Error(`the base references unknown doneStatusId "${parsed.doneStatusId}"`);
  }
  const seen = new Set<string>();
  const checkDuplicate = (kind: string, id: string): void => {
    if (seen.has(id)) throw new Error(`duplicate id "${id}" in ${kind}`);
    seen.add(id);
  };
  for (const activity of parsed.activities) {
    checkDuplicate('activities', activity.id);
    for (const step of activity.steps) checkDuplicate('steps', step.id);
  }
  for (const milestone of parsed.milestones) checkDuplicate('milestones', milestone.id);
  for (const status of parsed.statuses) checkDuplicate('statuses', status.id);
  for (const label of parsed.labels) checkDuplicate('labels', label.id);
  for (const member of parsed.members) checkDuplicate('members', member.id);
  for (const estimate of parsed.estimates) checkDuplicate('estimates', estimate.id);
  for (const snapshot of parsed.snapshots) checkDuplicate('snapshots', snapshot.id);
  const estimateIds = new Set(parsed.estimates.map((estimate) => estimate.id));
  const memberIds = new Set(parsed.members.map((member) => member.id));
  for (const story of parsed.stories) {
    checkDuplicate('stories', story.id);
    for (const comment of story.comments ?? []) checkDuplicate('story comments', comment.id);
    const ownerActivity = stepIds.get(story.stepId);
    if (ownerActivity === undefined || ownerActivity !== story.activityId) {
      throw new Error(`story "${story.id}" references unknown activityId/stepId`);
    }
    if (story.milestoneId !== undefined && !milestoneIds.has(story.milestoneId)) {
      throw new Error(`story "${story.id}" references unknown milestoneId "${story.milestoneId}"`);
    }
    const urls = (story.links ?? []).map((link) => link.url);
    if (new Set(urls).size !== urls.length) throw new Error(`story "${story.id}" links the same URL twice`);
    if (story.statusId !== undefined && !statusIds.has(story.statusId)) {
      throw new Error(`story "${story.id}" references unknown statusId "${story.statusId}"`);
    }
    const storyLabels = story.labelIds ?? [];
    if (new Set(storyLabels).size !== storyLabels.length) throw new Error(`story "${story.id}" has a label twice`);
    const unknownLabel = storyLabels.find((id) => !labelIds.has(id));
    if (unknownLabel !== undefined) {
      throw new Error(`story "${story.id}" references unknown labelId "${unknownLabel}"`);
    }
    if (story.estimateId !== undefined && !estimateIds.has(story.estimateId)) {
      throw new Error(`story "${story.id}" references unknown estimateId "${story.estimateId}"`);
    }
    if (story.assigneeId !== undefined && !memberIds.has(story.assigneeId)) {
      throw new Error(`story "${story.id}" references unknown assigneeId "${story.assigneeId}"`);
    }
  }
  for (const snapshot of parsed.snapshots) {
    const problem = tallyProblem(parsed, snapshot.tally);
    if (problem !== null) throw new Error(`snapshot "${snapshot.id}" ${problem}`);
  }
  const storyIds = new Set(parsed.stories.map((story) => story.id));
  for (const story of parsed.stories) {
    const blockers = story.blockedBy ?? [];
    if (blockers.includes(story.id)) throw new Error(`story "${story.id}" is blocked by itself`);
    if (new Set(blockers).size !== blockers.length) throw new Error(`story "${story.id}" has a blocker twice`);
    const unknownBlocker = blockers.find((id) => !storyIds.has(id));
    if (unknownBlocker !== undefined) {
      throw new Error(`story "${story.id}" references unknown blocker "${unknownBlocker}"`);
    }
  }
  const cycle = findBlockerCycle(parsed.stories);
  if (cycle !== null) throw new Error(`stories block one another in a cycle: ${cycle.join(' → ')}`);
  return parsed;
};

export const tallyProblem = (state: UsmState, tally: readonly TallyRow[]): string | null => {
  const seen = new Set<string>();
  for (const row of tally) {
    if (row.milestoneId !== undefined && !findMilestone(state, row.milestoneId)) {
      return `references unknown milestoneId "${row.milestoneId}"`;
    }
    if (row.statusId !== undefined && !findStatus(state, row.statusId)) {
      return `references unknown statusId "${row.statusId}"`;
    }
    const key = tallyKey(row);
    if (seen.has(key)) return `tallies "${key}" twice`;
    seen.add(key);
  }
  return null;
};

export const tallyKey = (row: {
  readonly milestoneId?: string | undefined;
  readonly statusId?: string | undefined;
}): string => `${row.milestoneId ?? ''}/${row.statusId ?? ''}`;

export const emptyUsmBase = (): UsmState => {
  return {
    features: [],
    activities: [],
    milestones: [],
    statuses: [],
    labels: [],
    members: [],
    estimates: [],
    stories: [],
    snapshots: [],
  };
};

export const findActivity = (state: UsmState, id: string | undefined): BackboneActivity | undefined => {
  if (id === undefined) return undefined;
  return state.activities.find((activity) => activity.id === id);
};

export const stepRefOf = (activityId: string, stepId: string): string => {
  return `${activityId}.${stepId}`;
};

/** Accepts `activityId.stepId` or a bare step id; two activities may share a step id, so a draft action uses the path. */
export const findStep = (
  state: UsmState,
  ref: string | undefined,
): { activity: BackboneActivity; step: BackboneStep } | undefined => {
  if (ref === undefined) return undefined;
  const path = splitPath(ref, 2);
  if (path) {
    const [activityId, stepId] = path;
    if (activityId === undefined || stepId === undefined) return undefined;
    const activity = state.activities.find((candidate) => candidate.id === activityId);
    const step = activity?.steps.find((candidate) => candidate.id === stepId);
    return activity && step ? { activity, step } : undefined;
  }
  if (ref.includes('.')) return undefined;
  for (const activity of state.activities) {
    const step = activity.steps.find((candidate) => candidate.id === ref);
    if (step) return { activity, step };
  }
  return undefined;
};

export const findMilestone = (state: UsmState, id: string | undefined): Milestone | undefined => {
  if (id === undefined) return undefined;
  return state.milestones.find((milestone) => milestone.id === id);
};

export const findStatus = (state: UsmState, id: string | undefined): StoryStatus | undefined => {
  if (id === undefined) return undefined;
  return state.statuses.find((status) => status.id === id);
};

export const findLabel = (state: UsmState, id: string | undefined): StoryLabel | undefined => {
  if (id === undefined) return undefined;
  return state.labels.find((label) => label.id === id);
};

export const hasFeature = (state: UsmState, feature: UsmFeature): boolean => state.features.includes(feature);

export const findMember = (state: UsmState, id: string | undefined): Member | undefined => {
  if (id === undefined) return undefined;
  return state.members.find((member) => member.id === id);
};

export const assigneeOf = (state: UsmState, story: UserStory): Member | undefined =>
  findMember(state, story.assigneeId);

export const findEstimate = (state: UsmState, id: string | undefined): Estimate | undefined => {
  if (id === undefined) return undefined;
  return state.estimates.find((estimate) => estimate.id === id);
};

export const findSnapshot = (state: UsmState, id: string | undefined): Snapshot | undefined => {
  if (id === undefined) return undefined;
  return state.snapshots.find((snapshot) => snapshot.id === id);
};

export const labelsOfStory = (state: UsmState, story: UserStory): readonly StoryLabel[] => {
  const carried = new Set(story.labelIds ?? []);
  return state.labels.filter((label) => carried.has(label.id));
};

export const findStory = (state: UsmState, id: string | undefined): UserStory | undefined => {
  if (id === undefined) return undefined;
  return state.stories.find((story) => story.id === id);
};

export const flatSteps = (state: UsmState): readonly { activity: BackboneActivity; step: BackboneStep }[] => {
  return state.activities.flatMap((activity) => activity.steps.map((step) => ({ activity, step })));
};

/** Their order across cells is incidental: a cell only ever shows its own stories. */
export const canonicalUsmState = (state: UsmState): UsmState => ({
  ...state,
  stories: sortBy(state.stories, [(story) => `${story.activityId}/${story.stepId}/${story.milestoneId ?? ''}`]),
});

export const storiesInCell = (
  state: UsmState,
  stepId: string,
  milestoneId: string | undefined,
): readonly UserStory[] => {
  return state.stories.filter((story) => story.stepId === stepId && (story.milestoneId ?? undefined) === milestoneId);
};

export const storiesInActivity = (
  state: UsmState,
  activityId: string,
  milestoneId: string | undefined,
): readonly UserStory[] => {
  return state.stories.filter(
    (story) => story.activityId === activityId && (story.milestoneId ?? undefined) === milestoneId,
  );
};

export const allUsmIds = (state: UsmState): string[] => {
  return [
    ...state.activities.map((activity) => activity.id),
    ...state.activities.flatMap((activity) => activity.steps.map((step) => step.id)),
    ...state.milestones.map((milestone) => milestone.id),
    ...state.statuses.map((status) => status.id),
    ...state.labels.map((label) => label.id),
    ...state.members.map((member) => member.id),
    ...state.estimates.map((estimate) => estimate.id),
    ...state.stories.map((story) => story.id),
    ...state.stories.flatMap((story) => (story.comments ?? []).map((comment) => comment.id)),
    ...state.snapshots.map((snapshot) => snapshot.id),
  ];
};

export const storyCountForStep = (state: UsmState, stepId: string): number => {
  return state.stories.filter((story) => story.stepId === stepId).length;
};
