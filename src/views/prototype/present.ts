import type {
  ActionDescription,
  ActionTarget,
  ActionTone,
  CommentTargetOption,
  DraftAction,
  Navigation,
  NavigationPatch,
} from '../../core/types';
import type { PrototypeMessages } from './messages';

import { commentBody } from '../../core/comment';
import { parseHash } from '../../core/navigation';
import { payloadFor, type ActionName } from '../../core/schema';
import { slugify, targetRef } from '../../core/target';
import { prototypeActions } from './actions';
import {
  allPreviews,
  allScreens,
  findActivity,
  findPreview,
  findScreen,
  findStep,
  findStory,
  flattenSteps,
  stepRef,
  stepRefOf,
  isScreenPane,
  stepMaterials,
  stepScreens,
  stepShowsScreen,
  storyRef,
  type PrototypeActivity,
  type PrototypeApp,
  type PrototypePreview,
  type PrototypeState,
  type PrototypeStep,
  type PrototypeStory,
  type PrototypeScreen,
  type ScreenAction,
  type ScreenLocation,
  type StepLocation,
  type UiNote,
  type UiTarget,
  parseUiTargetId,
  UI_TARGET,
} from './model';
import { prototypeViewOf, VIEW_KEY, type PrototypeView } from './view-mode';

type Summary = {
  readonly title: string;
  readonly tone: ActionTone;
  readonly body?: string;
};

const arrow = (before: string | undefined, after: string): string => {
  return before === undefined ? `→ "${after}"` : `"${before}" → "${after}"`;
};

const describers = (m: PrototypeMessages): Record<string, (action: DraftAction, state: PrototypeState) => Summary> =>
  ({
    SET_ACTIVITY_NAME: (action, state) => ({
      title: m.renameActivity,
      tone: 'update',
      body: arrow(
        findActivity(state, action.target.id)?.name,
        payloadFor(prototypeActions.SET_ACTIVITY_NAME, action).name,
      ),
    }),
    SET_ACTIVITY_DESCRIPTION: (action, state) => ({
      title: m.updateActivityDescription,
      tone: 'update',
      body: preview(
        findActivity(state, action.target.id)?.description,
        payloadFor(prototypeActions.SET_ACTIVITY_DESCRIPTION, action).description,
      ),
    }),
    SET_STORY_NAME: (action, state) => ({
      title: m.renameStory,
      tone: 'update',
      body: arrow(
        findStory(state, action.target.id)?.story.name,
        payloadFor(prototypeActions.SET_STORY_NAME, action).name,
      ),
    }),
    SET_STORY_DESCRIPTION: (action, state) => ({
      title: m.updateStoryDescription,
      tone: 'update',
      body: preview(
        findStory(state, action.target.id)?.story.description,
        payloadFor(prototypeActions.SET_STORY_DESCRIPTION, action).description,
      ),
    }),
    SET_STEP_NAME: (action, state) => ({
      title: m.renameStep,
      tone: 'update',
      body: arrow(
        findStep(state, action.target.id)?.step.name,
        payloadFor(prototypeActions.SET_STEP_NAME, action).name,
      ),
    }),
    SET_STEP_DESCRIPTION: (action, state) => ({
      title: m.updateStepDescription,
      tone: 'update',
      body: preview(
        findStep(state, action.target.id)?.step.description,
        payloadFor(prototypeActions.SET_STEP_DESCRIPTION, action).description,
      ),
    }),
    SET_PREVIEW_KIND: (action, state) => ({
      title: m.changePreviewKind,
      tone: 'update',
      body: arrow(
        findPreview(state, action.target.id)?.preview.kind,
        payloadFor(prototypeActions.SET_PREVIEW_KIND, action).kind,
      ),
    }),
    SET_PREVIEW_VIEWPORT: (action, state) => ({
      title: m.changePreviewViewport,
      tone: 'update',
      body: arrow(
        findPreview(state, action.target.id)?.preview.viewport,
        payloadFor(prototypeActions.SET_PREVIEW_VIEWPORT, action).viewport,
      ),
    }),
    SET_PREVIEW_LABEL: (action) => ({
      title: m.changePreviewLabel,
      tone: 'update',
      body: `→ "${payloadFor(prototypeActions.SET_PREVIEW_LABEL, action).label}"`,
    }),
    REORDER_ACTIVITY: (action) =>
      reorderSummary(m, m.activityGroup, payloadFor(prototypeActions.REORDER_ACTIVITY, action).after),
    REORDER_STORY: (action) =>
      reorderSummary(m, m.storyGroup, payloadFor(prototypeActions.REORDER_STORY, action).after),
    REORDER_STEP: (action) => reorderSummary(m, m.stepGroup, payloadFor(prototypeActions.REORDER_STEP, action).after),
    MOVE_STORY: (action, state) => ({
      title: m.moveStory,
      tone: 'move',
      body: `→ ${findActivity(state, payloadFor(prototypeActions.MOVE_STORY, action).toActivity)?.name ?? payloadFor(prototypeActions.MOVE_STORY, action).toActivity}`,
    }),
    MOVE_STEP: (action, state) => ({
      title: m.moveStep,
      tone: 'move',
      body: `→ ${findStory(state, payloadFor(prototypeActions.MOVE_STEP, action).toStory)?.story.name ?? payloadFor(prototypeActions.MOVE_STEP, action).toStory}`,
    }),
    ADD_ACTIVITY: (action) => addSummary(m, m.activityGroup, payloadFor(prototypeActions.ADD_ACTIVITY, action).name),
    ADD_STORY: (action) => addSummary(m, m.storyGroup, payloadFor(prototypeActions.ADD_STORY, action).name),
    ADD_STEP: (action) => addSummary(m, m.stepGroup, payloadFor(prototypeActions.ADD_STEP, action).name),
    ADD_PREVIEW: (action) =>
      addSummary(
        m,
        m.previewGroup,
        payloadFor(prototypeActions.ADD_PREVIEW, action).label ?? payloadFor(prototypeActions.ADD_PREVIEW, action).id,
      ),
    DELETE_ACTIVITY: (action, state) => deleteSummary(m, findActivity(state, action.target.id)?.name),
    DELETE_STORY: (action, state) => deleteSummary(m, findStory(state, action.target.id)?.story.name),
    DELETE_STEP: (action, state) => deleteSummary(m, findStep(state, action.target.id)?.step.name),
    DELETE_PREVIEW: (action, state) => deleteSummary(m, findPreview(state, action.target.id)?.preview.label),
    ADD_UI_NOTE: (action) => ({
      title: m.addUiNote,
      tone: 'create',
      body: `+ "${shorten(payloadFor(prototypeActions.ADD_UI_NOTE, action).body)}"`,
    }),
    SET_UI_NOTE_BODY: (action, state) => {
      const { noteId, body } = payloadFor(prototypeActions.SET_UI_NOTE_BODY, action);
      return { title: m.editUiNote, tone: 'update', body: preview(findUiNote(state, noteId)?.body, body) };
    },
    DELETE_UI_NOTE: (action, state) => {
      const { noteId } = payloadFor(prototypeActions.DELETE_UI_NOTE, action);
      const note = findUiNote(state, noteId);
      return {
        title: m.deleteUiNote,
        tone: 'delete',
        body: note === undefined ? m.unknownTarget : `− "${shorten(note.body)}"`,
      };
    },
  }) satisfies Record<ActionName<typeof prototypeActions>, (action: DraftAction, state: PrototypeState) => Summary>;

const preview = (before: string | undefined, after: string): string => {
  const trimmed = after.length > 90 ? `${after.slice(0, 90)}…` : after;
  return before === undefined || before === '' ? `→ "${trimmed}"` : `"${shorten(before)}" → "${trimmed}"`;
};

const shorten = (value: string): string => {
  return value.length > 60 ? `${value.slice(0, 60)}…` : value;
};

const reorderSummary = (m: PrototypeMessages, kind: string, after: string | null): Summary => {
  return {
    title: m.reorderTitle(kind),
    tone: 'move',
    body: after === null ? m.toFront : m.afterName(after),
  };
};

const addSummary = (m: PrototypeMessages, kind: string, name: string): Summary => {
  return { title: m.addTitle(kind), tone: 'create', body: `+ "${name}"` };
};

const deleteSummary = (m: PrototypeMessages, name: string | undefined): Summary => {
  return {
    title: m.deleteTitle,
    tone: 'delete',
    body: name === undefined ? m.unknownTarget : `− "${name}"`,
  };
};

export const describePrototypeAction = (
  m: PrototypeMessages,
  action: DraftAction,
  state: PrototypeState,
  base?: PrototypeState,
): ActionDescription => {
  const DESCRIBERS = describers(m);
  const describer = Object.hasOwn(DESCRIBERS, action.type) ? DESCRIBERS[action.type] : undefined;
  const summary: Summary = describer ? describer(action, base ?? state) : { title: action.type, tone: 'meta' };
  return {
    title: summary.title,
    targetLabel: prototypeTargetLabel(m, state, action.target),
    tone: summary.tone,
    ...(summary.body === undefined ? {} : { summary: summary.body }),
  };
};

export const serializePrototypeAction = (action: DraftAction): string => {
  return `${action.type} ${targetRef(action.target)} ${JSON.stringify(action.payload)}`;
};

export const prototypeTargetLabel = (m: PrototypeMessages, state: PrototypeState, target: ActionTarget): string => {
  switch (target.type) {
    case 'activity': {
      const activity = findActivity(state, target.id);
      return activity ? m.targetLabel(m.activityGroup, activity.name) : m.targetMissing(m.activityGroup, target.id);
    }
    case 'story': {
      const story = findStory(state, target.id)?.story;
      return story ? m.targetLabel(m.storyGroup, story.name) : m.targetMissing(m.storyGroup, target.id);
    }
    case 'step': {
      const step = findStep(state, target.id)?.step;
      return step ? m.targetLabel(m.stepGroup, step.name) : m.targetMissing(m.stepGroup, target.id);
    }
    case 'screen': {
      const screen = findScreen(state, target.id)?.screen;
      return screen ? m.targetLabel(m.screenGroup, screen.title) : m.targetMissing(m.screenGroup, target.id);
    }
    case 'preview': {
      const preview = findPreview(state, target.id)?.preview;
      return preview
        ? m.targetLabel(m.previewGroup, preview.label ?? preview.id)
        : m.targetMissing(m.previewGroup, target.id);
    }
    case 'page':
      return m.targetLabel(m.pageGroup, prototypeTitle(state));
    case UI_TARGET: {
      const ui = parseUiTargetId(target.id);
      const preview = ui ? findPreview(state, ui.previewId)?.preview : undefined;
      return ui && preview
        ? m.targetLabel(m.uiGroup, prototypeUiTargetName(preview, ui))
        : m.targetMissing(m.uiGroup, target.id);
    }
    default:
      return m.targetLabel(target.type, target.id);
  }
};

export const prototypeUiTargetName = (preview: PrototypePreview, target: UiTarget): string => {
  const element = target.text === undefined ? target.selector : `"${target.text}"`;
  return `${preview.label ?? preview.id} › ${element}`;
};

export type UiCommentPin = {
  readonly id: string;
  readonly previewId: string;
  readonly selector: string;
  readonly url?: string;
  readonly number: number;
  readonly body: string;
};

export const prototypeUiCommentPins = (
  comments: readonly DraftAction[],
  previewIds: readonly string[],
): readonly UiCommentPin[] => {
  const pins: UiCommentPin[] = [];
  for (const comment of comments) {
    if (comment.target.type !== UI_TARGET) continue;
    const ui = parseUiTargetId(comment.target.id);
    if (!ui || !previewIds.includes(ui.previewId)) continue;
    pins.push({
      id: comment.id,
      previewId: ui.previewId,
      selector: ui.selector,
      ...(ui.url === undefined ? {} : { url: ui.url }),
      number: pins.length + 1,
      body: commentBody(comment),
    });
  }
  return pins;
};

export type UiNoteBadge = {
  readonly previewId: string;
  readonly selector: string;
  readonly url?: string;
  readonly label: string;
  readonly notes: readonly UiNote[];
};

export const prototypeUiNoteBadges = (state: PrototypeState, previewIds: readonly string[]): readonly UiNoteBadge[] =>
  previewIds.flatMap((previewId) => {
    const preview = findPreview(state, previewId)?.preview;
    // One element is a selector on one page of the preview: a frame's other page has another element there.
    const byElement = new Map<string, UiNote[]>();
    for (const note of preview?.notes ?? []) {
      const key = JSON.stringify([note.selector, note.url ?? null]);
      byElement.set(key, [...(byElement.get(key) ?? []), note]);
    }
    if (preview === undefined) return [];
    return [...byElement.values()].map((notes) => {
      const { selector, url } = notes[0]!;
      return {
        previewId,
        selector,
        ...(url === undefined ? {} : { url }),
        label: prototypeUiTargetName(preview, { previewId, selector, ...textOf(notes) }),
        notes,
      };
    });
  });

const textOf = (notes: readonly UiNote[]): { readonly text?: string } => {
  const text = [...notes].reverse().find((note) => note.text !== undefined)?.text;
  return text === undefined ? {} : { text };
};

const findUiNote = (state: PrototypeState, noteId: string): UiNote | undefined =>
  allPreviews(state)
    .flatMap((preview) => preview.notes ?? [])
    .find((note) => note.id === noteId);

export const prototypeUiCommentCount = (comments: readonly DraftAction[], previewIds: readonly string[]): number => {
  return prototypeUiCommentPins(comments, previewIds).length;
};

const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:/i;

const siteBase = (state: PrototypeState): string => {
  const configured = state.baseUrl?.trim();
  // `slugify` answers 'item' when nothing usable is left; read that as "unnamed".
  const slug = slugify(state.title ?? '');
  const origin = configured
    ? configured.startsWith('http')
      ? configured
      : `https://${configured}`
    : `https://${slug === 'item' ? 'page' : slug}.example.com`;
  return `${origin.replace(/\/+$/, '')}/`;
};

/**
 * The mock's `data-url` wins, then `preview.url` resolved against the site's base when it is a path, then `baseUrl`, then a placeholder domain from the title.
 */
export const prototypePreviewUrl = (
  state: PrototypeState,
  preview: PrototypePreview,
  override: string | null | undefined = null,
): string => {
  const base = siteBase(state);
  const url = override === null || override === undefined || override === '' ? preview.url : override;
  if (!url) return `${base}${preview.id}`;
  if (ABSOLUTE_URL.test(url)) return url;
  try {
    return decodeURI(new URL(url, base).href);
  } catch {
    return url;
  }
};

export const prototypeNavigationFor = (target: ActionTarget): NavigationPatch | null => {
  switch (target.type) {
    case 'activity':
      return { [VIEW_KEY]: null, activity: target.id };
    case 'story':
      return { [VIEW_KEY]: null, activity: null, story: target.id };
    case 'step':
      return { [VIEW_KEY]: null, activity: null, story: null, step: target.id };
    case 'screen':
      return { screen: target.id };
    default:
      return null;
  }
};

export const prototypeStageTargets = (located: PrototypeLocation, frames: StageFrames | null): string => {
  const targets: ActionTarget[] =
    located.kind === 'screen'
      ? [{ type: 'screen', id: located.screen.id }]
      : [
          { type: 'activity', id: located.activity.id },
          { type: 'story', id: storyRef(located.activity.id, located.story.id) },
          ...(located.kind === 'step' ? [{ type: 'step', id: stepRef(located) }] : []),
        ];
  for (const pane of frames?.panes ?? []) {
    if (pane.kind === 'screen') targets.push({ type: 'screen', id: pane.screen.screen.id });
  }
  return [...new Set(targets.map(targetRef))].join(' ');
};

export type StagePane =
  | {
      readonly kind: 'screen';
      readonly screen: ScreenLocation;
      readonly preview: PrototypePreview;
      readonly pinned: boolean;
      readonly tabs: readonly PrototypePreview[];
    }
  | { readonly kind: 'material'; readonly preview: PrototypePreview };

export type StageFrames = {
  readonly layout: 'single' | 'side-by-side';
  readonly panes: readonly StagePane[];
  readonly shown: readonly PrototypePreview[];
};

const PREVIEW_SEPARATOR = ',';

const requestedRenditions = (nav: Navigation): readonly string[] => nav['preview']?.split(PREVIEW_SEPARATOR) ?? [];

const sameRendition = (a: PrototypePreview, b: PrototypePreview): boolean =>
  a.kind === b.kind && a.viewport === b.viewport;

const selectRendition = (
  state: PrototypeState,
  renditions: readonly PrototypePreview[],
  requested: readonly string[],
): PrototypePreview | undefined => {
  const named = renditions.find((preview) => requested.includes(preview.id));
  if (named) return named;
  const carried = requested.flatMap((id) => findPreview(state, id)?.preview ?? []);
  return renditions.find((preview) => carried.some((other) => sameRendition(preview, other))) ?? renditions[0];
};

const screenPane = (
  state: PrototypeState,
  screen: ScreenLocation,
  pinned: string | undefined,
  nav: Navigation,
): StagePane | undefined => {
  const renditions = screen.screen.previews;
  const preview =
    pinned === undefined
      ? selectRendition(state, renditions, requestedRenditions(nav))
      : renditions.find((candidate) => candidate.id === pinned);
  if (!preview) return undefined;
  const switchable = pinned === undefined && renditions.length > 1;
  return { kind: 'screen', screen, preview, pinned: pinned !== undefined, tabs: switchable ? renditions : [] };
};

const stageFrames = (panes: readonly StagePane[]): StageFrames => ({
  layout: panes.length > 1 ? 'side-by-side' : 'single',
  panes,
  shown: panes.map((pane) => pane.preview),
});

const stepPanes = (state: PrototypeState, step: PrototypeStep, nav: Navigation): readonly StagePane[] =>
  step.panes.flatMap((pane): StagePane[] => {
    if (!isScreenPane(pane)) return [{ kind: 'material', preview: pane.material }];
    const screen = findScreen(state, pane.screen);
    const shown = screen && screenPane(state, screen, pane.preview, nav);
    return shown ? [shown] : [];
  });

export const prototypeStageFrames = (state: PrototypeState, located: StageLocation, nav: Navigation): StageFrames => {
  if (located.kind === 'screen') {
    const pane = screenPane(state, located, undefined, nav);
    return stageFrames(pane ? [pane] : []);
  }
  return stageFrames(stepPanes(state, located.step, nav));
};

export const prototypeRenditionSelection = (frames: StageFrames, previewId: string): string => {
  return frames.panes
    .flatMap((pane) => {
      if (pane.kind !== 'screen' || pane.tabs.length === 0) return [];
      return [pane.tabs.some((tab) => tab.id === previewId) ? previewId : pane.preview.id];
    })
    .join(PREVIEW_SEPARATOR);
};

export type ScreenActionGroup = {
  readonly screen: PrototypeScreen;
  readonly previewIds: readonly string[];
  readonly actions: readonly ScreenAction[];
};

export const prototypeScreenActions = (
  state: PrototypeState,
  shownIds: readonly string[],
): readonly ScreenActionGroup[] => {
  const groups = new Map<string, { screen: PrototypeScreen; previewIds: string[] }>();
  for (const id of shownIds) {
    const owner = findPreview(state, id)?.owner;
    if (owner?.kind !== 'screen' || owner.screen.actions.length === 0) continue;
    const group = groups.get(owner.screen.id) ?? { screen: owner.screen, previewIds: [] };
    group.previewIds.push(id);
    groups.set(owner.screen.id, group);
  }
  return [...groups.values()].map(({ screen, previewIds }) => ({ screen, previewIds, actions: screen.actions }));
};

export const prototypeStepPreviews = (state: PrototypeState, step: PrototypeStep): readonly PrototypePreview[] => {
  return [...stepMaterials(step), ...stepScreens(state, step).flatMap((entry) => entry.screen.previews)];
};

/** What a place of the sidebar leads to: screens this revision changed, and the notes kept on their elements. */
export type NavMarks = {
  readonly changed: boolean;
  readonly notes: number;
};

const NO_MARKS: NavMarks = { changed: false, notes: 0 };

const mergeMarks = (marks: readonly NavMarks[]): NavMarks =>
  marks.reduce((sum, mark) => ({ changed: sum.changed || mark.changed, notes: sum.notes + mark.notes }), NO_MARKS);

const notesOn = (previews: readonly PrototypePreview[]): number =>
  previews.reduce((sum, preview) => sum + (preview.notes?.length ?? 0), 0);

const isChanged = (screen: PrototypeScreen): boolean => (screen.changes?.length ?? 0) > 0;

/** The app view is the product alone: it shows no notes, so its places lead to changes only. */
export const prototypeScreenMarks = (screen: PrototypeScreen): NavMarks => ({ changed: isChanged(screen), notes: 0 });

const stepMarks = (state: PrototypeState, step: PrototypeStep): NavMarks => ({
  changed: stepScreens(state, step).some((entry) => isChanged(entry.screen)),
  notes: notesOn(prototypeStepPreviews(state, step)),
});

const storyMarks = (state: PrototypeState, story: PrototypeStory): NavMarks =>
  mergeMarks(story.steps.map((step) => stepMarks(state, step)));

const activityMarks = (state: PrototypeState, activity: PrototypeActivity): NavMarks =>
  mergeMarks(activity.stories.map((story) => storyMarks(state, story)));

export const prototypeAppMarks = (app: PrototypeApp): NavMarks => mergeMarks(app.screens.map(prototypeScreenMarks));

export const prototypeHasChanges = (state: PrototypeState): boolean =>
  allScreens(state).some((entry) => isChanged(entry.screen));

/** The changed elements of a screen on stage, with the renditions of it the stage shows. */
export type ScreenChanges = {
  readonly previewIds: readonly string[];
  readonly selectors: readonly string[];
};

export const prototypeStageChanges = (state: PrototypeState, shownIds: readonly string[]): readonly ScreenChanges[] => {
  const groups = new Map<string, { selectors: readonly string[]; previewIds: string[] }>();
  for (const id of shownIds) {
    const owner = findPreview(state, id)?.owner;
    if (owner?.kind !== 'screen' || !isChanged(owner.screen)) continue;
    const group = groups.get(owner.screen.id) ?? { selectors: owner.screen.changes ?? [], previewIds: [] };
    group.previewIds.push(id);
    groups.set(owner.screen.id, group);
  }
  return [...groups.values()];
};

export type LinkProblem = 'no-destination' | 'unknown-target';

const NAVIGATION_KEYS = ['activity', 'story', 'step', 'screen', 'preview'] as const;

const destinationExists = (state: PrototypeState, key: (typeof NAVIGATION_KEYS)[number], id: string): boolean => {
  switch (key) {
    case 'activity':
      return findActivity(state, id) !== undefined;
    case 'story':
      // A bare id two activities share still resolves: the current activity wins.
      return (
        findStory(state, id) !== undefined ||
        state.activities.some((activity) => activity.stories.some((story) => story.id === id))
      );
    case 'step':
      return findStep(state, id) !== undefined || flattenSteps(state).some((location) => location.step.id === id);
    case 'screen':
      return findScreen(state, id) !== undefined;
    case 'preview':
      return findPreview(state, id) !== undefined;
    default:
      return false;
  }
};

export const prototypeLinkProblem = (
  state: PrototypeState,
  link: { readonly href: string | null; readonly navigate: string | null },
): LinkProblem | null => {
  let target: string;
  if (link.navigate !== null) target = link.navigate.includes('=') ? link.navigate : `step=${link.navigate}`;
  else {
    const href = link.href?.trim() ?? '';
    if (href === '' || href === '#' || href.toLowerCase().startsWith('javascript:')) return 'no-destination';
    if (!href.startsWith('#')) return null;
    target = href;
  }
  const navigation = parseHash(target);
  const keys = NAVIGATION_KEYS.filter((key) => navigation[key] !== undefined);
  if (keys.length === 0) return link.navigate === null ? null : 'unknown-target';
  return keys.every((key) => destinationExists(state, key, navigation[key] ?? '')) ? null : 'unknown-target';
};

export type MailHeader = {
  readonly subject?: string;
  readonly sender?: string;
  readonly initial?: string;
  readonly rows: readonly { readonly label: string; readonly value: string }[];
};

export const prototypeMailHeader = (m: PrototypeMessages, preview: PrototypePreview): MailHeader => {
  const mail = preview.mail ?? {};
  const rows = [
    { label: m.mailFrom, value: mail.from },
    { label: m.mailTo, value: mail.to },
    { label: m.mailCc, value: mail.cc },
    { label: m.mailDate, value: mail.date },
  ].flatMap((row) =>
    row.value === undefined || row.value.trim() === '' ? [] : [{ label: row.label, value: row.value }],
  );
  const sender =
    mail.from
      ?.replace(/<[^>]*>/g, '')
      .replace(/["']/g, '')
      .trim() || mail.from?.trim();
  const initial = sender ? Array.from(sender)[0]?.toUpperCase() : undefined;
  return {
    ...(mail.subject === undefined || mail.subject.trim() === '' ? {} : { subject: mail.subject }),
    ...(sender ? { sender } : {}),
    ...(initial === undefined ? {} : { initial }),
    rows,
  };
};

export const prototypeCommentTargets = (
  m: PrototypeMessages,
  state: PrototypeState,
): readonly CommentTargetOption[] => {
  const options: CommentTargetOption[] = [];
  for (const activity of state.activities) {
    options.push({
      value: targetRef({ type: 'activity', id: activity.id }),
      label: activity.name,
      group: m.activityGroup,
    });
    for (const story of activity.stories) {
      options.push({
        value: targetRef({ type: 'story', id: storyRef(activity.id, story.id) }),
        label: `${activity.name} › ${story.name}`,
        group: m.storyGroup,
      });
      for (const step of story.steps) {
        options.push({
          value: targetRef({ type: 'step', id: stepRefOf(activity, story, step) }),
          label: `${story.name} › ${step.name}`,
          group: m.stepGroup,
        });
      }
    }
  }
  for (const { app, screen } of allScreens(state)) {
    options.push({
      value: targetRef({ type: 'screen', id: screen.id }),
      label: `${app.name} › ${screen.title}`,
      group: m.screenGroup,
    });
  }
  return options;
};

/**
 * What the reader is looking at: the step in the scenario view, the screen in
 * the app view. The composer's "attach to this step" checkbox, and the target
 * of an page-wide note's counterpart.
 */
export const prototypeCurrentTarget = (
  m: PrototypeMessages,
  state: PrototypeState,
  nav: Navigation,
): CommentTargetOption | null => {
  const located = locatePrototype(state, nav);
  if (located?.kind === 'screen') {
    const { screen } = located;
    return { value: targetRef({ type: 'screen', id: screen.id }), label: screen.title, group: m.screenGroup };
  }
  if (located?.kind !== 'step') return null;
  return { value: targetRef({ type: 'step', id: stepRef(located) }), label: located.step.name, group: m.stepGroup };
};

/** What the stage can show: a step of a story, or a screen of the app view. */
export type StageLocation = ({ readonly kind: 'step' } & StepLocation) | ({ readonly kind: 'screen' } & ScreenLocation);

export type { ScreenLocation } from './model';

/**
 * Where the reader is. In the scenario view, always a story, and one of its
 * steps unless it has none yet; in the app view, a screen unless the product
 * has none.
 */
export type PrototypeLocation =
  | StageLocation
  | { readonly kind: 'story'; readonly activity: PrototypeActivity; readonly story: PrototypeStory };

/** Reads a resolved navigation (see `resolvePrototypeNavigation`). */
export const locatePrototype = (state: PrototypeState, nav: Navigation): PrototypeLocation | undefined => {
  if (prototypeViewOf(nav) === 'app') {
    const screen = findScreen(state, nav['screen']);
    return screen ? { kind: 'screen', ...screen } : undefined;
  }
  const step = findStep(state, nav['step']);
  if (step) return { kind: 'step', ...step };
  const activity = findActivity(state, nav['activity']);
  const story = activity?.stories.find(
    (entry) => entry.id === nav['story'] || storyRef(activity.id, entry.id) === nav['story'],
  );
  return activity && story ? { kind: 'story', activity, story } : undefined;
};

export type PageHeading = {
  /** Who uses the page; absent when no level names one. */
  readonly actor?: string;
  readonly title: string;
};

/**
 * The stage heading. A screen is headed by its title and the user its app is
 * for. A step showing one screen is headed by the screen's title, and the
 * nearest actor of step › story › activity › app; a step showing several
 * screens, or none, by its own name and the scenario's actor.
 */
export const prototypePageHeading = (state: PrototypeState, located: StageLocation): PageHeading => {
  const heading = (title: string, actor: string | undefined): PageHeading =>
    actor === undefined ? { title } : { actor, title };
  if (located.kind === 'screen') return heading(located.screen.title, located.app.actor);
  const { activity, story, step } = located;
  const screens = stepScreens(state, step);
  const screen = screens.length === 1 ? screens[0] : undefined;
  return heading(screen?.screen.title ?? step.name, step.actor ?? story.actor ?? activity.actor ?? screen?.app.actor);
};

/** The stage heading of a story that has no steps yet: its actor and its name. */
export const prototypeStoryHeading = (activity: PrototypeActivity, story: PrototypeStory): PageHeading => {
  const actor = story.actor ?? activity.actor;
  return actor === undefined ? { title: story.name } : { actor, title: story.name };
};

/** How many notes a target holds. */
export type CommentCount = (target: string | ActionTarget) => number;

/** One step of the sidebar, with the notes written on it and on the UI of what it shows. */
export type NavStep = {
  readonly ref: string;
  readonly step: PrototypeStep;
  readonly commentCount: number;
  readonly marks: NavMarks;
};

export type PrototypeNavView = {
  readonly view: PrototypeView;
  /** The app view's sidebar: one section per app. */
  readonly app: {
    readonly sections: readonly AppSection[];
    readonly current: AppSection | undefined;
    readonly currentScreenId: string | undefined;
    readonly description: string | undefined;
  };
  /** The scenario view's sidebar; `null` while the app view is on. */
  readonly scenario: {
    readonly activities: readonly { readonly id: string; readonly name: string; readonly marks: NavMarks }[];
    readonly stories: readonly { readonly id: string; readonly name: string; readonly marks: NavMarks }[];
    readonly activityId: string;
    readonly storyId: string;
    readonly steps: readonly NavStep[];
    readonly current: PrototypeStep | undefined;
    readonly currentRef: string | undefined;
    readonly screens: readonly ScreenLocation[];
  } | null;
  /** Notes on each screen: the comments on it, plus those on the UI of its previews. */
  readonly screenNotes: ReadonlyMap<string, number>;
  /** Changes and kept notes on each screen. */
  readonly screenMarks: ReadonlyMap<string, NavMarks>;
};

/** Notes on one screen: a comment on the screen and one on the UI of its preview are both about it. */
const screenNotesOf = (entry: AppScreen, comments: readonly DraftAction[], commentCount: CommentCount): number => {
  return (
    commentCount({ type: 'screen', id: entry.screen.id }) +
    prototypeUiCommentCount(
      comments,
      entry.screen.previews.map((preview) => preview.id),
    )
  );
};

export const presentPrototypeNav = (
  state: PrototypeState,
  nav: Navigation,
  comments: readonly DraftAction[],
  commentCount: CommentCount,
): PrototypeNavView => {
  const view = prototypeViewOf(nav);
  const location = locatePrototype(state, nav);
  const screenNotes = new Map<string, number>();
  for (const entry of allScreens(state)) {
    screenNotes.set(entry.screen.id, screenNotesOf(entry, comments, commentCount));
  }
  const sections = view === 'app' ? prototypeAppSections(state) : [];
  const current = prototypeCurrentAppSection(sections, location);
  const scenarioLocation = location !== undefined && location.kind !== 'screen' ? location : undefined;
  return {
    view,
    app: {
      sections,
      current,
      currentScreenId: location?.kind === 'screen' ? location.screen.id : undefined,
      description: location?.kind === 'screen' ? location.screen.description : undefined,
    },
    scenario:
      scenarioLocation === undefined
        ? null
        : {
            activities: state.activities.map((entry) => ({
              id: entry.id,
              name: entry.name,
              marks: activityMarks(state, entry),
            })),
            stories: scenarioLocation.activity.stories.map((entry) => ({
              id: entry.id,
              name: entry.name,
              marks: storyMarks(state, entry),
            })),
            activityId: scenarioLocation.activity.id,
            storyId: scenarioLocation.story.id,
            steps: scenarioLocation.story.steps.map((step) => ({
              ref: stepRefOf(scenarioLocation.activity, scenarioLocation.story, step),
              step,
              marks: stepMarks(state, step),
              commentCount:
                commentCount({ type: 'step', id: stepRefOf(scenarioLocation.activity, scenarioLocation.story, step) }) +
                prototypeUiCommentCount(
                  comments,
                  prototypeStepPreviews(state, step).map((preview) => preview.id),
                ),
            })),
            current: scenarioLocation.kind === 'step' ? scenarioLocation.step : undefined,
            currentRef: scenarioLocation.kind === 'step' ? stepRef(scenarioLocation) : undefined,
            screens: scenarioLocation.kind === 'step' ? stepScreens(state, scenarioLocation.step) : [],
          },
    screenNotes,
    screenMarks: new Map(allScreens(state).map((entry) => [entry.screen.id, prototypeScreenMarks(entry.screen)])),
  };
};

export type PrototypeStageView = {
  readonly view: PrototypeView;
  readonly located: PrototypeLocation | undefined;
  /** Where the stage is: a story nothing has prototyped yet has no location to draw. */
  readonly location: StageLocation | undefined;
  readonly heading: PageHeading | undefined;
  readonly storyHeading: PageHeading | undefined;
  readonly situation: string | undefined;
  readonly frames: StageFrames | null;
  /** Every preview a slot can route: the ones off stage still need one. */
  readonly declaredPreviewIds: readonly string[];
  /** Each preview's address, its own `data-url` and the app's base applied. */
  readonly previewUrls: ReadonlyMap<string, string>;
};

export const presentPrototypeStage = (
  state: PrototypeState,
  nav: Navigation,
  previewOverrides: ReadonlyMap<string, string>,
): PrototypeStageView => {
  const view = prototypeViewOf(nav);
  const located = locatePrototype(state, nav);
  const location = located === undefined || located.kind === 'story' ? undefined : located;
  const declared = [
    ...allScreens(state).flatMap((entry) => entry.screen.previews),
    ...flattenSteps(state).flatMap((entry) => stepMaterials(entry.step)),
  ];
  return {
    view,
    located,
    location,
    heading: location === undefined ? undefined : prototypePageHeading(state, location),
    storyHeading: located?.kind === 'story' ? prototypeStoryHeading(located.activity, located.story) : undefined,
    situation: location?.kind === 'step' ? location.step.situation : undefined,
    frames: location === undefined ? null : prototypeStageFrames(state, location, nav),
    declaredPreviewIds: declared.map((preview) => preview.id),
    previewUrls: new Map(
      allPreviews(state).map((preview) => [
        preview.id,
        prototypePreviewUrl(state, preview, previewOverrides.get(preview.id)),
      ]),
    ),
  };
};

export const prototypeTitle = (state: PrototypeState): string => {
  return state.title ?? 'UX Prototype';
};

const withPreview = (nav: Record<string, string>, preview: string | undefined): Navigation => {
  if (preview) nav['preview'] = preview;
  else delete nav['preview'];
  return nav;
};

/** The selected rendition of every screen of the step the step does not pin, in pane order. */
const stepRenditions = (
  state: PrototypeState,
  step: PrototypeStep | undefined,
  nav: Navigation,
): string | undefined => {
  if (!step) return undefined;
  const selected = stepPanes(state, step, nav).flatMap((pane) =>
    pane.kind === 'screen' && !pane.pinned ? [pane.preview.id] : [],
  );
  return selected.length === 0 ? undefined : selected.join(PREVIEW_SEPARATOR);
};

/**
 * The app view names a screen and its rendition, nothing of a scenario. A
 * hash that comes from the scenario opens the screen of its step.
 */
const resolveAppNavigation = (state: PrototypeState, nav: Navigation): Navigation => {
  const fromScenario = (): ScreenLocation | undefined => {
    if (nav['step'] === undefined && nav['story'] === undefined) return undefined;
    const scenario = resolveScenarioNavigation(state, { ...nav, [VIEW_KEY]: '' });
    const location = findStep(state, scenario['step']);
    return location && stepScreens(state, location.step)[0];
  };
  const screen = findScreen(state, nav['screen']) ?? fromScenario() ?? allScreens(state)[0];
  const next: Record<string, string> = { ...nav, [VIEW_KEY]: 'app' };
  for (const key of ['activity', 'story', 'step'] as const) delete next[key];
  if (screen) next['screen'] = screen.screen.id;
  else delete next['screen'];
  return withPreview(next, screen && selectRendition(state, screen.screen.previews, requestedRenditions(nav))?.id);
};

/**
 * The step a link to a screen leads to in the scenario: the step on stage if
 * it shows the screen, the next one of the story that does, the nearest
 * earlier one, then the first on the page.
 */
const stepShowing = (state: PrototypeState, screenId: string, current: StepLocation | undefined) => {
  const shows = (location: StepLocation): boolean => stepShowsScreen(location.step, screenId);
  if (current && shows(current)) return current;
  const steps = current?.story.steps ?? [];
  const inStory = (index: number): StepLocation | undefined => {
    const step = steps[index];
    return current && step ? { ...current, step, stepIndex: index } : undefined;
  };
  for (let index = (current?.stepIndex ?? 0) + 1; index < steps.length; index += 1) {
    const location = inStory(index);
    if (location && shows(location)) return location;
  }
  for (let index = (current?.stepIndex ?? 0) - 1; index >= 0; index -= 1) {
    const location = inStory(index);
    if (location && shows(location)) return location;
  }
  return flattenSteps(state).find(shows);
};

const resolveScenarioNavigation = (state: PrototypeState, nav: Navigation): Navigation => {
  const requestedActivity = findActivity(state, nav['activity']);
  const requestedStory = nav['story'];
  // A bare story id names a story of the requested activity first, then the
  // one story of the page with that id, whose activity it then brings along.
  const scopedStory = requestedActivity?.stories.find(
    (story) => story.id === requestedStory || storyRef(requestedActivity.id, story.id) === requestedStory,
  );
  const storyLocation =
    scopedStory && requestedActivity
      ? { activity: requestedActivity, story: scopedStory }
      : findStory(state, requestedStory);
  const requestedStep = nav['step'];
  const scopedStep =
    storyLocation && requestedStep
      ? findStep(state, `${storyRef(storyLocation.activity.id, storyLocation.story.id)}.${requestedStep}`)
      : undefined;
  const current = scopedStep ?? findStep(state, requestedStep);
  // A link to a screen (`screen=…`) moves the story to a step showing it; a
  // screen no step shows is the app view's.
  const requestedScreen = nav['screen'];
  const showing = requestedScreen === undefined ? undefined : stepShowing(state, requestedScreen, current);
  if (requestedScreen !== undefined && !showing && findScreen(state, requestedScreen)) {
    return resolveAppNavigation(state, { ...nav, [VIEW_KEY]: 'app' });
  }
  const located = showing ?? current;
  const activity = located?.activity ?? storyLocation?.activity ?? requestedActivity ?? state.activities[0];
  const story =
    located?.story ??
    (storyLocation && storyLocation.activity === activity ? storyLocation.story : undefined) ??
    activity?.stories[0];
  const step = located?.step ?? story?.steps[0];
  const next: Record<string, string> = { ...nav };
  delete next['screen'];
  if (activity) next['activity'] = activity.id;
  else delete next['activity'];
  if (story && activity) next['story'] = findStory(state, story.id) ? story.id : storyRef(activity.id, story.id);
  else delete next['story'];
  if (step && story && activity) next['step'] = findStep(state, step.id) ? step.id : stepRefOf(activity, story, step);
  else delete next['step'];
  // Only the app view is written: the scenario view is the default.
  delete next[VIEW_KEY];
  // The rendition is navigation state too: it must be shareable and survive
  // back/forward, so it lives in the hash and falls back to the first one.
  return withPreview(next, stepRenditions(state, step, nav));
};

/**
 * The keys of the hash from the outermost: moving to another place drops the
 * keys beneath it. `preview` is not one of them: it names the renditions the
 * reader is on, which a move to another screen or step carries over to the
 * same kind of rendition there (`resolvePrototypeNavigation`).
 */
export const prototypeNavigationHierarchy: readonly string[] = ['activity', 'story', 'step', 'screen'];

export const resolvePrototypeNavigation = (state: PrototypeState, nav: Navigation): Navigation => {
  return prototypeViewOf(nav) === 'app' ? resolveAppNavigation(state, nav) : resolveScenarioNavigation(state, nav);
};

/** One screen of the app view's sidebar. */
export type AppScreen = ScreenLocation;

/**
 * One path of a URL tree. A path no screen sits at folds into its only child
 * (`/checkout` + `/done` -> `/checkout/done`), so the tree only branches where
 * the app does.
 */
export type ScreenTreeNode = {
  /** The part of the path below the parent, e.g. `/orders`; `/` for the root. */
  readonly segment: string;
  /** The whole path, e.g. `/mypage/orders`. */
  readonly path: string;
  /** The screens whose page has this path, e.g. a list and its empty state. */
  readonly screens: readonly AppScreen[];
  readonly children: readonly ScreenTreeNode[];
};

/** The web pages of one origin, from its root path. */
export type ScreenTree = {
  readonly origin: string;
  readonly root: ScreenTreeNode;
};

/** The screens of one app. */
export type AppSection = {
  readonly app: PrototypeApp;
  /** Every screen, in page order. */
  readonly screens: readonly AppScreen[];
  /** The screens shown in a browser, as URL trees. */
  readonly trees: readonly ScreenTree[];
  /** The other screens (a phone app, a mail). */
  readonly others: readonly AppScreen[];
};

type WebAddress = { readonly origin: string; readonly segments: readonly string[] };

/** Where a screen lives on the web: the address of its first browser rendition. */
const webAddressOf = (state: PrototypeState, entry: AppScreen): WebAddress | undefined => {
  const preview = entry.screen.previews.find((candidate) => candidate.kind === 'browser');
  if (!preview) return undefined;
  let url: URL;
  try {
    url = new URL(prototypePreviewUrl(state, preview), 'https://page.example.com');
  } catch {
    return undefined;
  }
  const segments = url.pathname
    .split('/')
    .filter((segment) => segment !== '')
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
  return { origin: url.origin, segments };
};

type MutableNode = { readonly screens: AppScreen[]; readonly children: Map<string, MutableNode> };

const emptyNode = (): MutableNode => ({ screens: [], children: new Map<string, MutableNode>() });

const freezeNode = (node: MutableNode, segment: string, path: string): ScreenTreeNode => {
  // A path no screen sits at, with one way down, is only a step towards it.
  const [only, ...rest] = node.children.entries();
  if (node.screens.length === 0 && only && rest.length === 0 && path !== '/') {
    const [childSegment, child] = only;
    return freezeNode(child, `${segment}/${childSegment}`, `${path}/${childSegment}`);
  }
  return {
    segment,
    path,
    screens: node.screens,
    children: [...node.children.entries()].map(([childSegment, child]) =>
      freezeNode(child, `/${childSegment}`, `${path === '/' ? '' : path}/${childSegment}`),
    ),
  };
};

const buildTrees = (entries: readonly (readonly [AppScreen, WebAddress])[]): readonly ScreenTree[] => {
  const roots = new Map<string, MutableNode>();
  for (const [screen, address] of entries) {
    const root = roots.get(address.origin) ?? emptyNode();
    roots.set(address.origin, root);
    let node = root;
    for (const segment of address.segments) {
      const child = node.children.get(segment) ?? emptyNode();
      node.children.set(segment, child);
      node = child;
    }
    node.screens.push(screen);
  }
  return [...roots.entries()].map(([origin, root]) => ({ origin, root: freezeNode(root, '/', '/') }));
};

const appSection = (state: PrototypeState, app: PrototypeApp): AppSection => {
  const screens = app.screens.map((screen) => ({ app, screen }));
  const web: (readonly [AppScreen, WebAddress])[] = [];
  const others: AppScreen[] = [];
  for (const screen of screens) {
    const address = webAddressOf(state, screen);
    if (address) web.push([screen, address]);
    else others.push(screen);
  }
  return { app, screens, trees: buildTrees(web), others };
};

/**
 * The app view's sidebar: the screens of each app, in declared order. An app
 * with no screens yet is left out.
 */
export const prototypeAppSections = (state: PrototypeState): readonly AppSection[] => {
  return state.apps.map((app) => appSection(state, app)).filter((section) => section.screens.length > 0);
};

/** The section the reader is in: the app of the screen on stage, else the first. */
export const prototypeCurrentAppSection = (
  sections: readonly AppSection[],
  location: PrototypeLocation | undefined,
): AppSection | undefined => {
  if (location?.kind !== 'screen') return sections[0];
  return sections.find((section) => section.app.id === location.app.id) ?? sections[0];
};
