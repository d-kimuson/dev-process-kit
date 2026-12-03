import type { GenericSchema } from 'valibot';

export type Navigation = Readonly<Record<string, string>>;

/** Patch applied to the navigation. `null` removes a key. */
export type NavigationPatch = Readonly<Record<string, string | null | undefined>>;

export type ActionTarget = {
  readonly type: string;
  readonly id: string;
};

/** A pending change request produced by a human; also the payload handed back to the agent. */
export type DraftAction = {
  readonly id: string;
  readonly type: string;
  readonly target: ActionTarget;
  readonly payload: unknown;
  readonly note?: string;
  readonly createdAt: string;
};

/** Untrusted action shape accepted from user code / templates / agents. */
export type ActionInput = {
  readonly type: string;
  /** `{ type, id }` or the shorthand `"id"` (normalized with the action's target type). */
  readonly target: string | ActionTarget;
  readonly payload?: unknown;
  readonly note?: string;
  /** Only used when re-importing an exported draft. Omit for new actions. */
  readonly id?: string;
  readonly createdAt?: string;
};

/** `patch` actions express "the page should look like this" (last write wins, deduped per target); `append` actions accumulate. */
export type ActionMode = 'patch' | 'sequence' | 'append';

export type ActionDescriptor = {
  /** Validates the whole action envelope + payload. Invalid actions are never stored. */
  readonly schema: GenericSchema;
  readonly mode: ActionMode;
  /** Used to normalize the `target: "id"` shorthand, and for `describe()` fallbacks. */
  readonly targetType: string;
  /** Overrides the default patch dedupe key. Return `null` to never dedupe. */
  readonly dedupeKey?: (action: DraftAction) => string | null;
};

/** `null` means "this action cannot be applied to the current state" (stale). */
export type ApplyResult<S> = S | null;

export type ActionTone = 'comment' | 'create' | 'update' | 'delete' | 'move' | 'meta';

export type ActionDescription = {
  readonly title: string;
  readonly summary?: string;
  readonly targetLabel: string;
  readonly tone: ActionTone;
};

export type ValidationIssue = {
  readonly path: string;
  readonly message: string;
};

export type DispatchOutcome =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

export type BatchDispatchOutcome =
  | { readonly ok: true; readonly ids: readonly string[] }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

export type CommentTargetOption = {
  readonly value: string;
  readonly label: string;
  readonly group?: string;
};

/** One switch of the page's settings. Flipping it is a change of the draft, so the agent sees it. */
export type ViewSetting = {
  /** Stable within the template; exposed as `data-setting` on the option. */
  readonly key: string;
  readonly label: string;
  readonly hint?: string;
  readonly on: boolean;
  readonly toggle: ActionInput;
};

export type ViewSettings = {
  readonly items: readonly ViewSetting[];
  readonly note?: string;
};

export type ViewDefinition<S> = {
  readonly kind: 'view' | 'board';
  /** Machine name, also exposed as `element.dataset.view`. */
  readonly name: string;
  readonly label: string;
  /**
   * The name the content falls back to when its author names none of its own
   * (a board's `defaultHeading`). Unset when the content's name is not the
   * author's to write; a page whose label is this name is unnamed to the app's
   * sidebar, which draws the document's title or an ordinal instead.
   */
  readonly defaultLabel?: string;

  /** Defaults to `true`; set `false` when the page only makes sense pre-filled by an agent. The author can still write its HTML themselves. */
  readonly addable?: boolean;

  /** Validates and normalizes the JSON baked into the HTML. Throws when invalid. */
  parseBase(input: unknown): S;
  emptyBase(): S;

  /** Action vocabulary. `comment` is contributed by the core. */
  readonly actions: Readonly<Record<string, ActionDescriptor>>;

  /** For a definition whose vocabulary depends on the target; without it, `actions[type]` is used. */
  actionFor?(type: string, target: ActionTarget | undefined): ActionDescriptor | undefined;

  /** Without it a comment on a page always applies; a page holding boards says a board that is gone no longer does. */
  pageTargetExists?(state: S, target: ActionTarget): boolean;

  /** `page:<name>` when left out; an app, one document of several pages, names itself instead. */
  readonly wholeTarget?: ActionTarget;

  /** Pure reducer for a single action. `null` when not applicable. */
  apply(state: S, action: DraftAction): ApplyResult<S>;

  /** Rewrites incidental structure so that two states meaning the same page compare equal; without it states are compared as they are. */
  canonicalState?(state: S): S;

  /** Resolves a live shorthand target to its canonical reference before storing. */
  canonicalTarget?(state: S, target: ActionTarget): ActionTarget;

  hasTarget(state: S, target: ActionTarget): boolean;

  /** Must not throw on stale actions; `base` is the pre-draft state, for the "before" side of a summary. */
  describe(action: DraftAction, state: S, base?: S): ActionDescription;

  /** Stable one-line serialization for the draft list and agent exports. */
  serialize(action: DraftAction): string;

  /** Fills navigation defaults without writing to the URL. */
  resolveNavigation(state: S, nav: Navigation): Navigation;

  /** Outermost first (`['activity', 'story', 'step']`): a patch that names a level drops the deeper levels it leaves out, so `story=x` lands on that story. */
  readonly navigationHierarchy?: readonly string[];

  /** For the change notices' "Show"; `null` when it is always on screen or the hash cannot reach it. */
  navigationFor?(state: S, target: ActionTarget): NavigationPatch | null;

  commentTargets(state: S, nav: Navigation): readonly CommentTargetOption[];

  /**
   * The page as a whole: where a comment goes when the reader names no target.
   * Left out, that is `wholeTarget`, or `page:<name>`. An app names the page it
   * shows, since the whole document is a different target there.
   */
  pageTarget?(state: S, nav: Navigation): CommentTargetOption | null;

  /** When provided, the composer offers a checkbox that attaches a note to that element; otherwise the note is page-wide. */
  currentTarget?(state: S, nav: Navigation): CommentTargetOption | null;

  /**
   * The page's settings, behind the gear in the floating menu. Without it (or
   * with no items) the floating menu has no settings button.
   */
  settings?(state: S): ViewSettings;

  title(state: S): string;
};
