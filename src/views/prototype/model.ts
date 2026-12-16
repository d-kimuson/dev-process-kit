import * as v from 'valibot';

import { entityIdSchema, splitPath } from '../../core/schema';

/**
 * What a preview looks like: a browser window, a phone app, a received e-mail, a
 * spreadsheet app, or `plain` — no device at all, for what is not a screen (a
 * handwritten memo, a FAX, a paper form), whose look the light DOM draws itself.
 */
export const PREVIEW_KINDS = ['browser', 'native', 'mail', 'sheet', 'plain'] as const;
export const PREVIEW_VIEWPORTS = ['mobile', 'tablet', 'desktop', 'fluid'] as const;
export type PreviewKind = (typeof PREVIEW_KINDS)[number];
export type PreviewViewport = (typeof PREVIEW_VIEWPORTS)[number];

/** The envelope a `mail` preview shows above its body. Every field is cosmetic. */
export type PreviewMail = {
  readonly from?: string;
  readonly to?: string;
  readonly cc?: string;
  readonly subject?: string;
  readonly date?: string;
};

/**
 * One tab along the bottom of a `sheet` preview: the sheet the reader is on, or
 * another one of the workbook.
 */
export type PreviewSheetTab = {
  readonly label: string;
  /** The sheet the reader is on. The first tab when none says so. */
  readonly active?: boolean;
  /** The screen the tab opens, e.g. an import log. A tab without one is decorative. */
  readonly screen?: string;
};

/**
 * What a `sheet` preview opens: the file named in its title bar and the tabs
 * along its bottom. The frame draws the app around the author's table.
 */
export type PreviewSheet = {
  readonly file?: string;
  readonly tabs?: readonly PreviewSheetTab[];
};

export type UiNote = {
  /** Unique across the page's notes. */
  readonly id: string;
  /** The element, as a `ui` target names it: relative to the preview's light DOM element. */
  readonly selector: string;
  /** What the element said when the note was written. */
  readonly text?: string;
  /** The page of the preview's iframe the element is on, as `UiTarget.url` names it. */
  readonly url?: string;
  readonly body: string;
  readonly createdAt?: string;
};

export type PrototypePreview = {
  readonly id: string;
  readonly kind: PreviewKind;
  readonly viewport: PreviewViewport;
  readonly label?: string;
  readonly url?: string;
  /** Only for `kind: "mail"`. */
  readonly mail?: PreviewMail;
  /** Only for `kind: "sheet"`. */
  readonly sheet?: PreviewSheet;
  /** Notes kept on its elements, oldest first. */
  readonly notes?: readonly UiNote[];
};

/**
 * Selectors are relative to the preview's light DOM element; it plays on the renditions on screen only, and nothing enters the draft.
 */
export type ScreenAction = {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly fill?: Readonly<Record<string, string | boolean>>;
  readonly click?: readonly string[];
};

/**
 * Its previews are renditions of the same screen, switched with tabs; a screen knows nothing of the scenarios that pass through it.
 */
export type PrototypeScreen = {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly previews: readonly PrototypePreview[];
  readonly actions: readonly ScreenAction[];
  /** The elements this revision changed, relative to each preview's light DOM element. */
  readonly changes?: readonly string[];
};

/** One application of the product, typically per audience; the app view shows one at a time. */
export type PrototypeApp = {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  /** Who the app is for, e.g. `Administrator`: the profile its browser is signed in with. */
  readonly actor?: string;
  readonly screens: readonly PrototypeScreen[];
};

/**
 * Without `preview` the reader switches between the screen's renditions; with one, the step shows that rendition alone.
 */
export type ScreenPane = {
  readonly screen: string;
  readonly preview?: string;
};

/** Something the user has at hand outside the product: a handwritten memo, a FAX. */
export type MaterialPane = {
  readonly material: PrototypePreview;
};

/** One pane of a step: a screen of the product, or a material only the story knows. */
export type StepPane = ScreenPane | MaterialPane;

export const isScreenPane = (pane: StepPane): pane is ScreenPane => 'screen' in pane;

/**
 * `panes` are the screens of the product and the materials at hand, `situation` what only the story knows.
 */
export type PrototypeStep = {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  /** Who acts in the step, e.g. `Administrator`. Overrides the story's and activity's. */
  readonly actor?: string;
  /**
   * Shown just above the previews.
   */
  readonly situation?: string;
  /** What the user sees, in order; empty until someone prototypes the step. */
  readonly panes: readonly StepPane[];
};

export type PrototypeStory = {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  /** Who acts in the story's steps unless a step says otherwise. */
  readonly actor?: string;
  readonly steps: readonly PrototypeStep[];
};

export type PrototypeActivity = {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  /** Who acts in the activity's steps unless a story or step says otherwise. */
  readonly actor?: string;
  readonly stories: readonly PrototypeStory[];
};

export type PrototypeState = {
  readonly title?: string;
  /**
   * Defaults to `https://<slugified title>.example.com`.
   */
  readonly baseUrl?: string;
  readonly apps: readonly PrototypeApp[];
  readonly activities: readonly PrototypeActivity[];
};

export const previewMailSchema = v.strictObject({
  from: v.exactOptional(v.string()),
  to: v.exactOptional(v.string()),
  cc: v.exactOptional(v.string()),
  subject: v.exactOptional(v.string()),
  date: v.exactOptional(v.string()),
});

/** A tab of a sheet preview: a label, and the screen it opens when it has one. */
export const previewSheetTabSchema = v.strictObject({
  label: v.pipe(v.string(), v.minLength(1)),
  active: v.exactOptional(v.boolean()),
  screen: v.exactOptional(entityIdSchema),
});

/** What a sheet preview calls itself and the tabs below its grid. */
export const previewSheetSchema = v.strictObject({
  file: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  tabs: v.exactOptional(v.array(previewSheetTabSchema)),
});

const previewEntries = {
  id: entityIdSchema,
  kind: v.optional(v.picklist(PREVIEW_KINDS), 'browser'),
  viewport: v.optional(v.picklist(PREVIEW_VIEWPORTS), 'fluid'),
  label: v.exactOptional(v.string()),
  url: v.exactOptional(v.string()),
  mail: v.exactOptional(previewMailSchema),
  sheet: v.exactOptional(previewSheetSchema),
};

/** A note's text: never blank. */
export const uiNoteBodySchema = v.pipe(
  v.string(),
  v.check((body) => body.trim() !== '', 'a note needs some text'),
);

export const uiNoteAtSchema = v.pipe(v.string(), v.isoTimestamp());

const uiNoteSchema = v.strictObject({
  id: entityIdSchema,
  selector: v.pipe(v.string(), v.minLength(1)),
  text: v.exactOptional(v.string()),
  url: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  body: uiNoteBodySchema,
  createdAt: v.exactOptional(uiNoteAtSchema),
});

const MAIL_NEEDS_KIND = 'a preview `mail` envelope needs `"kind": "mail"`';
const SHEET_NEEDS_KIND = 'a preview `sheet` needs `"kind": "sheet"`';

/** A preview's `mail` envelope and `sheet` fields belong to their kind alone. */
export const previewSchema = v.pipe(
  v.strictObject(previewEntries),
  v.check((preview) => preview.mail === undefined || preview.kind === 'mail', MAIL_NEEDS_KIND),
  v.check((preview) => preview.sheet === undefined || preview.kind === 'sheet', SHEET_NEEDS_KIND),
);

const basePreviewSchema = v.pipe(
  v.strictObject({ ...previewEntries, notes: v.exactOptional(v.array(uiNoteSchema)) }),
  v.check((preview) => preview.mail === undefined || preview.kind === 'mail', MAIL_NEEDS_KIND),
  v.check((preview) => preview.sheet === undefined || preview.kind === 'sheet', SHEET_NEEDS_KIND),
);

const screenPaneSchema = v.strictObject({ screen: entityIdSchema, preview: v.exactOptional(entityIdSchema) });

/** A step's pane, shared by the base and `ADD_STEP`. */
export const paneSchema = v.union([screenPaneSchema, v.strictObject({ material: previewSchema })]);

const basePaneSchema = v.union([screenPaneSchema, v.strictObject({ material: basePreviewSchema })]);

const stepSchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  description: v.exactOptional(v.string()),
  actor: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  situation: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  panes: v.optional(v.array(basePaneSchema), []),
});

const storySchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  description: v.exactOptional(v.string()),
  actor: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  steps: v.optional(v.array(stepSchema), []),
});

const activitySchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  description: v.exactOptional(v.string()),
  actor: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  stories: v.optional(v.array(storySchema), []),
});

const selectorSchema = v.pipe(v.string(), v.minLength(1));

const screenActionSchema = v.strictObject({
  id: entityIdSchema,
  label: v.pipe(v.string(), v.minLength(1)),
  description: v.exactOptional(v.string()),
  fill: v.exactOptional(v.record(selectorSchema, v.union([v.string(), v.boolean()]))),
  click: v.exactOptional(v.array(selectorSchema)),
});

const screenSchema = v.strictObject({
  id: entityIdSchema,
  title: v.pipe(v.string(), v.minLength(1)),
  description: v.exactOptional(v.string()),
  previews: v.optional(v.array(basePreviewSchema), []),
  actions: v.optional(v.array(screenActionSchema), []),
  changes: v.exactOptional(v.array(selectorSchema)),
});

const appSchema = v.strictObject({
  id: entityIdSchema,
  name: v.pipe(v.string(), v.minLength(1)),
  description: v.exactOptional(v.string()),
  actor: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
  screens: v.optional(v.array(screenSchema), []),
});

export const prototypeBaseSchema = v.strictObject({
  title: v.exactOptional(v.string()),
  baseUrl: v.exactOptional(v.string()),
  apps: v.optional(v.array(appSchema), []),
  activities: v.optional(v.array(activitySchema), []),
});

type ParsedBase = v.InferOutput<typeof prototypeBaseSchema>;

const materialsOf = (panes: readonly StepPane[]): PrototypePreview[] =>
  panes.flatMap((pane) => (isScreenPane(pane) ? [] : [pane.material]));

/**
 * Story and step ids are unique within their parent; app, screen, preview and note ids are global, since a screen is a destination and a preview names a light DOM slot.
 */
const findDuplicateId = (state: ParsedBase): string | null => {
  const previewIds = new Set<string>();
  const noteIds = new Set<string>();
  const previewProblem = (previews: readonly PrototypePreview[]): string | null => {
    for (const preview of previews) {
      if (previewIds.has(preview.id)) {
        return `duplicate preview id "${preview.id}": preview ids are global, they name a light DOM slot`;
      }
      previewIds.add(preview.id);
      for (const note of preview.notes ?? []) {
        if (noteIds.has(note.id)) return `duplicate note id "${note.id}": note ids are global`;
        noteIds.add(note.id);
      }
    }
    return null;
  };
  const appIds = new Set<string>();
  const screenIds = new Set<string>();
  for (const app of state.apps) {
    if (appIds.has(app.id)) return `duplicate app id "${app.id}"`;
    appIds.add(app.id);
    for (const screen of app.screens) {
      if (screenIds.has(screen.id)) return `duplicate screen id "${screen.id}": screen ids are global`;
      screenIds.add(screen.id);
      const problem = previewProblem(screen.previews);
      if (problem !== null) return problem;
      const actionIds = new Set<string>();
      for (const action of screen.actions) {
        if (actionIds.has(action.id)) return `duplicate action id "${action.id}" on screen "${screen.id}"`;
        actionIds.add(action.id);
      }
    }
  }
  const activityIds = new Set<string>();
  for (const activity of state.activities) {
    if (activityIds.has(activity.id)) return `duplicate activity id "${activity.id}"`;
    activityIds.add(activity.id);
    const storyIds = new Set<string>();
    for (const story of activity.stories) {
      if (storyIds.has(story.id)) return `duplicate story id "${story.id}" in activity "${activity.id}"`;
      storyIds.add(story.id);

      const stepIds = new Set<string>();
      for (const step of story.steps) {
        if (stepIds.has(step.id)) return `duplicate step id "${step.id}" in story "${story.id}"`;
        stepIds.add(step.id);
        const problem = previewProblem(materialsOf(step.panes));
        if (problem !== null) return problem;
      }
    }
  }
  return null;
};

/**
 * One preview fills one slot, so a step shows a screen at most once unless every pane pins a different rendition.
 */
const paneProblem = (
  renditionsOf: (screenId: string) => readonly string[] | undefined,
  step: Pick<PrototypeStep, 'id' | 'panes'>,
): string | null => {
  const shown = new Map<string, (string | undefined)[]>();
  for (const pane of step.panes) {
    if (!isScreenPane(pane)) continue;
    const previews = renditionsOf(pane.screen);
    if (previews === undefined) {
      return `unknown screen "${pane.screen}" on step "${step.id}": declare it under \`apps[].screens\``;
    }
    if (pane.preview !== undefined && !previews.includes(pane.preview)) {
      return `preview "${pane.preview}" on step "${step.id}" is not a rendition of screen "${pane.screen}"`;
    }
    const before = shown.get(pane.screen) ?? [];
    if (
      before.length > 0 &&
      (pane.preview === undefined || before.includes(pane.preview) || before.includes(undefined))
    ) {
      return `screen "${pane.screen}" is shown twice on step "${step.id}": give each pane a different \`preview\``;
    }
    shown.set(pane.screen, [...before, pane.preview]);
  }
  return null;
};

/**
 * A sheet tab that names a screen must name one the page declares, the way a
 * step's pane does; a decorative tab names nothing and is left alone.
 */
const findSheetProblem = (state: ParsedBase): string | null => {
  const screens = new Set(state.apps.flatMap((app) => app.screens.map((screen) => screen.id)));
  for (const preview of allPreviews(state)) {
    for (const tab of preview.sheet?.tabs ?? []) {
      if (tab.screen !== undefined && !screens.has(tab.screen)) {
        return `sheet tab "${tab.label}" of preview "${preview.id}" names screen "${tab.screen}": declare it under \`apps[].screens\``;
      }
    }
  }
  return null;
};

const findPaneProblem = (state: ParsedBase): string | null => {
  const renditions = new Map(
    state.apps.flatMap((app) => app.screens.map((screen) => [screen.id, screen.previews.map((preview) => preview.id)])),
  );
  for (const step of state.activities.flatMap((activity) => activity.stories.flatMap((story) => story.steps))) {
    const problem = paneProblem((screenId) => renditions.get(screenId), step);
    if (problem !== null) return problem;
  }
  return null;
};

export const stepPaneProblem = (state: PrototypeState, step: Pick<PrototypeStep, 'id' | 'panes'>): string | null =>
  paneProblem((screenId) => findScreen(state, screenId)?.screen.previews.map((preview) => preview.id), step);

export const UI_TARGET = 'ui';

/**
 * `<preview id>/<selector> "<text>"`; in an iframe the selector goes on into the frame's body after ` >>> `, and ` @ <url>` ends the id.
 */
export type UiTarget = {
  readonly previewId: string;
  readonly selector: string;
  readonly text?: string;
  readonly url?: string;
};

/**
 * Without spaces, so the id still ends at its last ` @ `, and without `@`, so the page qualifier an app adds after it is not read off the address.
 */
export const uiTargetUrl = (url: string): string => url.replaceAll(/[\s@]/g, encodeURIComponent);

export const uiTargetId = (target: UiTarget): string => {
  const text = target.text?.replaceAll('"', "'");
  const url = target.url === undefined ? undefined : uiTargetUrl(target.url);
  return `${target.previewId}/${target.selector}${text === undefined ? '' : ` "${text}"`}${url === undefined ? '' : ` @ ${url}`}`;
};

export const parseUiTargetId = (id: string): UiTarget | undefined => {
  const slash = id.indexOf('/');
  if (slash <= 0) return undefined;
  const previewId = id.slice(0, slash);
  if (!v.is(entityIdSchema, previewId)) return undefined;
  const located = id.slice(slash + 1);
  const at = / @ ([^\s"]+)$/.exec(located);
  const rest = at ? located.slice(0, at.index) : located;
  const quoted = / "([^"]*)"$/.exec(rest);
  const selector = (quoted ? rest.slice(0, quoted.index) : rest).trim();
  if (selector === '') return undefined;
  return {
    previewId,
    selector,
    ...(quoted?.[1] === undefined ? {} : { text: quoted[1] }),
    ...(at?.[1] === undefined ? {} : { url: at[1] }),
  };
};

export const parsePrototypeBase = (input: unknown): PrototypeState => {
  const parsed = v.parse(prototypeBaseSchema, input);
  const problem = findDuplicateId(parsed) ?? findPaneProblem(parsed) ?? findSheetProblem(parsed);
  if (problem !== null) throw new Error(problem);
  return parsed;
};

export const emptyPrototypeBase = (): PrototypeState => {
  return { apps: [], activities: [] };
};

export type StepLocation = {
  readonly activity: PrototypeActivity;
  readonly story: PrototypeStory;
  readonly step: PrototypeStep;
  readonly stepIndex: number;
};

export type ScreenLocation = {
  readonly app: PrototypeApp;
  readonly screen: PrototypeScreen;
};

export const allScreens = (state: PrototypeState): readonly ScreenLocation[] => {
  return state.apps.flatMap((app) => app.screens.map((screen) => ({ app, screen })));
};

export const findScreen = (state: PrototypeState, id: string | undefined): ScreenLocation | undefined => {
  if (id === undefined) return undefined;
  return allScreens(state).find((entry) => entry.screen.id === id);
};

export const stepScreens = (state: PrototypeState, step: PrototypeStep): readonly ScreenLocation[] => {
  return step.panes.flatMap((pane) => {
    const located = isScreenPane(pane) ? findScreen(state, pane.screen) : undefined;
    return located ? [located] : [];
  });
};

export const stepMaterials = (step: PrototypeStep): readonly PrototypePreview[] => materialsOf(step.panes);

export const stepShowsScreen = (step: PrototypeStep, screenId: string): boolean =>
  step.panes.some((pane) => isScreenPane(pane) && pane.screen === screenId);

export const findActivity = (state: PrototypeState, id: string | undefined): PrototypeActivity | undefined => {
  if (id === undefined) return undefined;
  return state.activities.find((activity) => activity.id === id);
};

/** Canonical reference of a story: `onboarding.account`. */
export const storyRef = (activityId: string, storyId: string): string => {
  return `${activityId}.${storyId}`;
};

export const findStory = (
  state: PrototypeState,
  ref: string | undefined,
): { activity: PrototypeActivity; story: PrototypeStory } | undefined => {
  if (ref === undefined) return undefined;
  const path = splitPath(ref, 2);
  if (path) {
    const [activityId, storyId] = path;
    if (activityId === undefined || storyId === undefined) return undefined;
    const activity = state.activities.find((candidate) => candidate.id === activityId);
    const story = activity?.stories.find((candidate) => candidate.id === storyId);
    return activity && story ? { activity, story } : undefined;
  }
  if (ref.includes('.')) return undefined;
  const matches = state.activities.flatMap((activity) =>
    activity.stories.filter((story) => story.id === ref).map((story) => ({ activity, story })),
  );
  return matches.length === 1 ? matches[0] : undefined;
};

export const localId = (ref: string): string => {
  const index = ref.lastIndexOf('.');
  return index >= 0 ? ref.slice(index + 1) : ref;
};

/**
 * A bare step id is not enough on its own — two stories may both own a `landing` step — so refs carry the path.
 */
export const stepRef = (location: StepLocation): string => {
  return `${location.activity.id}.${location.story.id}.${location.step.id}`;
};

export const stepRefOf = (activity: PrototypeActivity, story: PrototypeStory, step: PrototypeStep): string => {
  return `${activity.id}.${story.id}.${step.id}`;
};

export const findStep = (state: PrototypeState, ref: string | undefined): StepLocation | undefined => {
  if (ref === undefined) return undefined;
  const path = splitPath(ref, 3);
  if (path) {
    const [activityId, storyId, stepId] = path;
    if (activityId === undefined || storyId === undefined || stepId === undefined) return undefined;
    const activity = state.activities.find((candidate) => candidate.id === activityId);
    const story = activity?.stories.find((candidate) => candidate.id === storyId);
    const stepIndex = story ? story.steps.findIndex((candidate) => candidate.id === stepId) : -1;
    const step = story && stepIndex >= 0 ? story.steps[stepIndex] : undefined;
    return activity && story && step ? { activity, story, step, stepIndex } : undefined;
  }
  if (ref.includes('.')) return undefined;
  const matches = flattenSteps(state).filter((location) => location.step.id === ref);
  return matches.length === 1 ? matches[0] : undefined;
};

export type PreviewOwner = ({ readonly kind: 'screen' } & ScreenLocation) | ({ readonly kind: 'step' } & StepLocation);

/** Preview ids are global: a preview id names a light DOM slot, so the base schema rejects duplicates. */
export const findPreview = (
  state: PrototypeState,
  id: string | undefined,
): { owner: PreviewOwner; preview: PrototypePreview } | undefined => {
  if (id === undefined) return undefined;
  for (const entry of allScreens(state)) {
    const preview = entry.screen.previews.find((candidate) => candidate.id === id);
    if (preview) return { owner: { kind: 'screen', ...entry }, preview };
  }
  for (const location of flattenSteps(state)) {
    const preview = stepMaterials(location.step).find((candidate) => candidate.id === id);
    if (preview) return { owner: { kind: 'step', ...location }, preview };
  }
  return undefined;
};

export const allPreviews = (state: PrototypeState): readonly PrototypePreview[] => [
  ...allScreens(state).flatMap((entry) => entry.screen.previews),
  ...flattenSteps(state).flatMap((location) => stepMaterials(location.step)),
];

export const allUiNoteIds = (state: PrototypeState): readonly string[] =>
  allPreviews(state).flatMap((preview) => (preview.notes ?? []).map((note) => note.id));

export const flattenSteps = (state: PrototypeState): readonly StepLocation[] => {
  return state.activities.flatMap((activity) =>
    activity.stories.flatMap((story) =>
      story.steps.map((step, stepIndex) => ({
        activity,
        story,
        step,
        stepIndex,
      })),
    ),
  );
};

export const allStepIds = (state: PrototypeState): string[] => {
  return flattenSteps(state).map((location) => location.step.id);
};
