import { isEqual } from 'es-toolkit/predicate';
import { array, parse, safeParse, unknown } from 'valibot';

import type { Reach } from './sync/log';
import type { Author, SyncHost } from './sync/protocol';
import type {
  ActionDescriptor,
  ActionTarget,
  BatchDispatchOutcome,
  DispatchOutcome,
  DraftAction,
  ViewDefinition,
  ValidationIssue,
} from './types';

import { actionInputSchema, appendAction, buildAction, COMMENT_ACTION, firstIssue, type BuildOutcome } from './action';
import { createActionId } from './action-id';
import { EMPTY_ADDRESSED, isAddressed, type AddressedSet } from './addressed';
import { COMMENT_DESCRIPTOR, commentBody, commentQuote } from './comment';
import { componentSnapshotSchema, withComponentSnapshot } from './comment-targets';
import { compactDraft } from './compact';
import { derive, liveActions, type Derivation } from './derive';
import {
  ELEMENT_DESCRIPTOR,
  elementResultsById,
  isElementAction,
  providerOf,
  type ComponentSnapshot,
  type ElementActionResult,
} from './element-actions';
import { ANSWER_ACTION, ANSWER_DESCRIPTOR, applyAnswer, EMPTY_GRILL, isAnswerAction, replaceAnswer } from './grill';
import { withGrill, type GrillLayer } from './grill-targets';
import { defaultStorage, defaultStorageKey, type DraftStorage } from './persistence';
import { draftActionEnvelopeSchema, ownAction } from './schema';
import { SyncChannel, type ChannelChange, type SyncState } from './sync/channel';
import { toTarget } from './target';
import {
  canRedo,
  canUndo,
  clearRedo,
  recordBatch,
  redoStep,
  takeStep,
  undoStep,
  EMPTY_UNDO_REDO,
  type UndoRedoState,
} from './undo-redo';

export type DraftControllerOptions<S> = {
  readonly definition: ViewDefinition<S>;
  readonly base: S;
  readonly storage?: DraftStorage | null;
  readonly storageKey?: string;
  readonly initialActions?: readonly DraftAction[];
  /** The questions the page asks; none until `setGrill`. */
  readonly grill?: GrillLayer;
  /**
   * Shares the draft through a host (`dpk-sync-request`) instead of storage:
   * the host's order is the draft, the reader's own changes ride on top.
   */
  readonly sync?: SyncHost;
  /**
   * Whether the page has read everything a target can live in (its base, its
   * questions, its pages). Only then does a missing target mean the target is
   * gone, and the draft drops what points at it. Omitted, nothing is dropped.
   */
  readonly settled?: () => boolean;
};

export type DraftExport = {
  readonly template: string;
  readonly frameworkVersion: string;
  readonly exportedAt: string;
  readonly actions: readonly DraftAction[];
};

export type ControllerListener = () => void;

const batchInputSchema = array(unknown());

/** Owns validation, canonical actions, derivation and a single persistence/notification boundary. */
export class DraftController<S> {
  #template: ViewDefinition<S>;
  #definition: ViewDefinition<S>;
  #snapshot: ComponentSnapshot = { targets: [], providers: [] };
  #grill: GrillLayer;
  #elementResults: ReadonlyMap<string, ElementActionResult> = new Map();
  #base: S;
  #actions: DraftAction[];
  #derivation: Derivation<S>;
  readonly #storage: DraftStorage | null;
  readonly #storageKey: string;
  readonly #listeners = new Set<ControllerListener>();
  #lastIssues: readonly ValidationIssue[] = [];
  #prunedCount = 0;
  #undoRedo: UndoRedoState = EMPTY_UNDO_REDO;
  readonly #sync: SyncChannel | null;
  /** While shared, the steps `undo` took back, for `redo` to add again; never stored. */
  #sharedRedo: readonly (readonly DraftAction[])[] = [];
  readonly #settled: () => boolean;
  /** What the change log says the author handled; see `setAddressed`. */
  #addressed: AddressedSet = EMPTY_ADDRESSED;

  constructor(options: DraftControllerOptions<S>) {
    this.#template = options.definition;
    this.#settled = options.settled ?? (() => false);
    this.#grill = options.grill ?? { grill: EMPTY_GRILL, locale: 'en' };
    this.#definition = this.#wrap();
    this.#base = options.base;
    this.#storageKey = options.storageKey ?? defaultStorageKey(options.definition.name);
    this.#sync =
      options.sync === undefined
        ? null
        : new SyncChannel(
            options.sync,
            (input) => normalizeRestored(this.definition, [input])[0] ?? null,
            (change) => this.#onShared(change),
          );
    if (this.#sync !== null) {
      // The host holds the draft; the reader's unsent ops wait with the host.
      this.#storage = null;
      this.#actions = this.#sync.actions;
      this.#rewrap();
      this.#derivation = this.#derive(this.#actions);
      return;
    }
    this.#storage = options.storage === undefined ? defaultStorage() : options.storage;
    const restored = options.initialActions ?? this.#storage?.load(this.#storageKey, this.definition.name) ?? [];
    this.#actions = normalizeRestored(this.definition, restored);
    this.#derivation = this.#derive(this.#actions);
    if (this.#normalize()) this.#persist();
  }

  get definition(): ViewDefinition<S> {
    return this.#definition;
  }

  /**
   * What the page's components registered: comment targets and the results
   * of their element actions. Refreshes applicability without creating actions
   * or writing to storage.
   */
  setComponentSnapshot(input: unknown): void {
    const snapshot = parse(componentSnapshotSchema, input);
    if (isEqual(snapshot, this.#snapshot)) return;
    this.#snapshot = snapshot;
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    for (const listener of this.#listeners) listener();
  }

  /**
   * What this root's components registered. A page reads its content's snapshot
   * to derive with the same element action results the content itself replays.
   */
  get componentSnapshot(): ComponentSnapshot {
    return this.#snapshot;
  }

  /**
   * Replaces the template with the same one in another language. The draft,
   * the base and storage stay as they are; only the text derived from them changes.
   */
  setTemplate(definition: ViewDefinition<S>): void {
    this.#template = definition;
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    for (const listener of this.#listeners) listener();
  }

  /**
   * The questions the page asks, read apart from the base data. Answers to
   * questions that are gone stay in the draft as stale, like any action.
   */
  setGrill(layer: GrillLayer): void {
    this.#grill = layer;
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    for (const listener of this.#listeners) listener();
  }

  /**
   * The draft actions the change log says the author handled. They leave the
   * draft: shared, every reader's page takes them back from the host (the
   * host ignores a removal it already took), so the log is the one place
   * that says so, and an action arriving later is dropped the same way.
   */
  setAddressed(set: AddressedSet): void {
    if (set === this.#addressed) return;
    this.#addressed = set;
    if (this.#sync !== null) {
      if (this.#dropAddressedShared(this.#sync)) this.#refresh();
      return;
    }
    // The commit's normalize drops them.
    if (this.#actions.some((action) => isAddressed(set, action.id))) this.#commit(this.#actions);
  }

  /** Element results are keyed by action id, so they follow the draft. */
  #rewrap(): void {
    this.#elementResults = elementResultsById(this.#actions, this.#snapshot.providers);
    this.#definition = this.#wrap();
  }

  #wrap(): ViewDefinition<S> {
    return withGrill(withComponentSnapshot(this.#template, this.#snapshot.targets, this.#elementResults), this.#grill);
  }

  #derive(actions: readonly DraftAction[]): Derivation<S> {
    return derive(
      this.definition,
      this.#base,
      actions,
      elementResultsById(actions, this.#snapshot.providers),
      this.#grill.grill,
    );
  }

  get base(): S {
    return this.#base;
  }
  get actions(): readonly DraftAction[] {
    return this.#actions;
  }
  get derivation(): Derivation<S> {
    return this.#derivation;
  }
  get lastIssues(): readonly ValidationIssue[] {
    return this.#lastIssues;
  }
  get prunedCount(): number {
    return this.#prunedCount;
  }
  /** Whether there is a draft entry `undo()` would remove. */
  get canUndo(): boolean {
    const sync = this.#sync;
    if (sync !== null) return this.#actions.some((action) => sync.isOwn(action.id));
    return canUndo(this.#actions);
  }
  /** Whether there is a removed entry `redo()` would replay. */
  get canRedo(): boolean {
    if (this.#sync !== null) return this.#sharedRedo.length > 0;
    return canRedo(this.#undoRedo);
  }

  /** Where sharing stands, `null` for a draft kept in storage. */
  get sync(): SyncState | null {
    return this.#sync?.state ?? null;
  }

  /** Whether the review counts the draft's changes: always, unless its host counts none. */
  get countsChanges(): boolean {
    return this.#sync?.host.countsChanges ?? true;
  }

  /** Who wrote an action of a shared draft; `undefined` for an unshared one. */
  authorOf(id: string): Author | undefined {
    return this.#sync?.authorOf(id);
  }

  /** Whether the reader may take the action back as their own; every action of an unshared draft is. */
  isOwnAction(id: string): boolean {
    return this.#sync?.isOwn(id) ?? this.#actions.some((action) => action.id === id);
  }

  /** Ends sharing: the host stops sending and the draft stays as it is. Changes wait for `reopen()`. */
  close(): void {
    this.#sync?.close();
  }

  /** Shares again after `close()`, sending what waited meanwhile. */
  reopen(): void {
    this.#sync?.reopen();
  }

  /** Comments, answers and component element actions are core-owned; the rest is the template's vocabulary. */
  descriptorFor(type: string, target?: ActionTarget): ActionDescriptor | undefined {
    return descriptorOf(this.definition, type, target);
  }

  dispatch(input: unknown): DispatchOutcome {
    const built = this.#build(input, this.#derivation.state);
    if (!built.ok) return this.#reject([built.issue]);
    const descriptor = this.descriptorFor(built.action.type, built.action.target);
    if (!descriptor) return this.#reject([{ path: 'type', message: 'unknown action type' }]);
    this.#commit(append(this.#actions, built.action, descriptor), { dispatched: [built.action.id] });
    return { ok: true, id: built.action.id };
  }

  /** UI commands are all-or-nothing; intermediate states never escape to storage or subscribers. */
  dispatchBatch(input: unknown): BatchDispatchOutcome {
    const parsed = safeParse(batchInputSchema, input);
    if (!parsed.success) return this.#reject([firstIssue(parsed.issues)]);
    const inputs = parsed.output;
    if (inputs.length === 0) return { ok: true, ids: [] };
    let actions = this.#actions;
    let state = this.#derivation.state;
    let answers = this.#derivation.answers;
    const ids: string[] = [];
    for (const input of inputs) {
      const built = this.#build(input, state);
      if (!built.ok) return this.#reject([built.issue]);
      const action = built.action;
      const descriptor = this.descriptorFor(action.type, action.target);
      if (!descriptor) return this.#reject([{ path: 'type', message: 'unknown action type' }]);
      // Comments, answers and component actions never change template state.
      const next = isAnswerAction(action)
        ? applyAnswer(this.#grill.grill, answers, action) === null
          ? null
          : state
        : action.type === 'comment' || isElementAction(action)
          ? action.target.type === 'page' || this.definition.hasTarget(state, action.target)
            ? state
            : null
          : this.definition.apply(state, action);
      if (next === null) return this.#reject([{ path: 'target', message: 'batch action is not applicable' }]);
      actions = append(actions, action, descriptor);
      // Per-target dedupe can replace a patch with a different payload. Validate
      // following inputs against the draft we will actually commit, not `next`.
      const derivation = this.#derive(actions);
      state = derivation.state;
      answers = derivation.answers;
      ids.push(action.id);
    }
    this.#commit(actions, { dispatched: ids });
    this.#undoRedo = recordBatch(this.#undoRedo, ids);
    return { ok: true, ids };
  }

  #build(input: unknown, state: S): BuildOutcome {
    const parsed = safeParse(actionInputSchema, input);
    if (!parsed.success) return { ok: false, issue: firstIssue(parsed.issues) };
    const descriptor = this.descriptorFor(
      parsed.output.type,
      typeof parsed.output.target === 'string' ? toTarget(parsed.output.target, 'page') : parsed.output.target,
    );
    if (!descriptor)
      return {
        ok: false,
        issue: { path: 'type', message: `unknown action type "${parsed.output.type}"` },
      };
    const built = buildAction(parsed.output, descriptor);
    if (!built.ok) return built;
    const target = this.definition.canonicalTarget?.(state, built.action.target) ?? built.action.target;
    return { ok: true, action: { ...built.action, target } };
  }

  #reject(issues: readonly ValidationIssue[]): { readonly ok: false; readonly issues: readonly ValidationIssue[] } {
    this.#lastIssues = issues;
    return { ok: false, issues };
  }

  /**
   * Rewrites a comment the reader already posted. Only the body changes: the
   * comment keeps its id, target, time and place in the draft, so nothing else
   * in the draft is revisited.
   */
  editComment(id: string, body: string): DispatchOutcome {
    const existing = this.#actions.find((action) => action.id === id);
    if (existing?.type !== COMMENT_ACTION)
      return this.#reject([{ path: 'id', message: `no comment "${id}" in the draft` }]);
    if (commentBody(existing) === body) return { ok: true, id };
    // The words the comment is about stay with it: an edit changes only what the reader said.
    const quote = commentQuote(existing);
    const parsed = safeParse(COMMENT_DESCRIPTOR.schema, {
      ...existing,
      payload: quote === null ? { body } : { body, quote },
    });
    if (!parsed.success) return this.#reject([firstIssue(parsed.issues)]);
    const edited = safeParse(draftActionEnvelopeSchema, parsed.output);
    if (!edited.success) return this.#reject([firstIssue(edited.issues)]);
    const replacement = edited.output;
    if (this.#sync !== null) {
      // Another reader's copy keeps the old body; only a new action reaches it.
      if (!this.#sync.isOwn(id)) return this.#reject([{ path: 'id', message: `comment "${id}" is another reader's` }]);
      const posted = { ...replacement, id: createActionId() };
      this.#commit(
        this.#actions.map((action) => (action === existing ? posted : action)),
        { dispatched: [posted.id], reach: 'own' },
      );
      return { ok: true, id: posted.id };
    }
    this.#commit(
      this.#actions.map((action) => (action === existing ? replacement : action)),
      { dispatched: [] },
    );
    return { ok: true, id };
  }

  removeAction(id: string): void {
    const next = this.#actions.filter((action) => action.id !== id);
    if (next.length !== this.#actions.length) this.#commit(next, { reach: 'any' });
  }

  clearActions(): void {
    this.prepareClear()();
  }

  /**
   * Clears what the reader sees now, when the returned function is called.
   * Shared, what others add in between stays: ask the reader in between.
   */
  prepareClear(): () => void {
    const sync = this.#sync;
    if (sync === null) {
      return () => {
        if (this.#actions.length > 0) this.#commit([]);
      };
    }
    const mark = sync.clearMark();
    return () => {
      sync.clear(mark);
      this.#sharedRedo = [];
      this.#refresh();
    };
  }

  replaceActions(actions: readonly unknown[]): void {
    this.#commit(normalizeRestored(this.definition, actions), { reach: 'any' });
  }

  setBase(base: S): void {
    this.#base = base;
    this.#commit(this.#actions);
  }

  /**
   * Removes the draft's last entry (comments included) and re-derives. `false`
   * when the draft is empty. Shared, the entry is the reader's own last one.
   */
  undo(): boolean {
    const sync = this.#sync;
    if (sync !== null) {
      const last = [...this.#actions].reverse().find((action) => sync.isOwn(action.id));
      if (last === undefined) return false;
      const taken = takeStep(
        this.#actions.filter((action) => sync.isOwn(action.id)),
        this.#undoRedo,
        last,
      );
      this.#undoRedo = taken.state;
      this.#sharedRedo = [...this.#sharedRedo, taken.removed];
      this.#commit(
        this.#actions.filter((action) => !taken.removed.includes(action)),
        { preserveRedo: true, reach: 'own' },
      );
      return true;
    }
    const outcome = undoStep(this.#actions, this.#undoRedo);
    if (outcome === null) return false;
    this.#undoRedo = outcome.state;
    this.#commit([...outcome.actions], { preserveRedo: true });
    return true;
  }

  /** Replays the most recently undone entry. `false` when there is nothing to redo. */
  redo(): boolean {
    if (this.#sync !== null) {
      const last = this.#sharedRedo.at(-1);
      if (last === undefined) return false;
      this.#sharedRedo = this.#sharedRedo.slice(0, -1);
      // The host has seen the old ids; the same ids would be taken for a retry.
      const again = last.map((action) => ({ ...action, id: createActionId() }));
      const ids = again.map((action) => action.id);
      this.#commit([...this.#actions, ...again], { preserveRedo: true, dispatched: ids });
      this.#undoRedo = recordBatch(this.#undoRedo, ids);
      return true;
    }
    const outcome = redoStep(this.#actions, this.#undoRedo);
    if (outcome === null) return false;
    this.#undoRedo = outcome.state;
    this.#commit([...outcome.actions], { preserveRedo: true });
    return true;
  }

  subscribe(listener: ControllerListener): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  exportDraft(frameworkVersion: string): DraftExport {
    return {
      template: this.definition.name,
      frameworkVersion,
      exportedAt: new Date().toISOString(),
      actions: this.#actions,
    };
  }

  /**
   * `preserveRedo` keeps the redo stack `undo`/`redo` just adjusted; any
   * other commit clears it. `reach` is what a shared draft may take back.
   */
  #commit(
    actions: DraftAction[],
    options?: { readonly preserveRedo?: boolean; readonly dispatched?: readonly string[]; readonly reach?: Reach },
  ): void {
    if (this.#sync !== null) {
      this.#commitShared(this.#sync, actions, options);
      return;
    }
    this.#lastIssues = [];
    this.#actions = actions;
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    this.#normalize(options?.dispatched);
    if (options?.preserveRedo !== true) this.#undoRedo = clearRedo(this.#undoRedo);
    this.#persist();
    for (const listener of this.#listeners) listener();
  }

  /**
   * Shared, the draft is the host's: the change goes out as ops and the draft
   * is what the reader sees afterwards. Nothing is compacted — another
   * reader's action is not this reader's to fold — and what the change makes
   * obsolete is kept from the host only when it is the reader's own and unsent.
   * Obsolete is judged on what the reader will see: an action `reach` cannot
   * take back stays, and a change of it back to the base is not a no-op.
   */
  #commitShared(
    sync: SyncChannel,
    actions: readonly DraftAction[],
    options?: { readonly preserveRedo?: boolean; readonly reach?: Reach },
  ): void {
    this.#lastIssues = [];
    const shown = new Set(this.#actions.map((action) => action.id));
    const reach = options?.reach ?? 'pending';
    const obsolete = new Set(
      this.#derive(sync.preview(actions, reach))
        .obsolete.filter((action) => !shown.has(action.id) || sync.isPending(action.id))
        .map((action) => action.id),
    );
    this.#prunedCount += obsolete.size;
    sync.change(
      actions.filter((action) => !obsolete.has(action.id)),
      reach,
    );
    if (options?.preserveRedo !== true) this.#sharedRedo = [];
    this.#refresh();
  }

  /**
   * The host's word: the draft is what the reader sees now. An unsent own
   * action the update left without a target (another reader deleted it) is
   * dropped quietly; a comment stays, as it does in an unshared draft.
   */
  #onShared(change: ChannelChange): void {
    const sync = this.#sync;
    if (sync === null) return;
    if (change === 'status') {
      for (const listener of this.#listeners) listener();
      return;
    }
    const before = new Set(this.#derivation.stale.map(({ action }) => action.id));
    this.#actions = sync.actions;
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    const stranded = new Set(
      this.#derivation.stale
        .filter(({ action }) => action.type !== COMMENT_ACTION && !before.has(action.id) && sync.isPending(action.id))
        .map(({ action }) => action.id),
    );
    if (stranded.size > 0)
      sync.change(
        this.#actions.filter((action) => !stranded.has(action.id)),
        'pending',
      );
    this.#dropAddressedShared(sync);
    this.#refresh();
  }

  /** Takes back from the host what the change log says was handled, whoever wrote it. */
  #dropAddressedShared(sync: SyncChannel): boolean {
    const handled = sync.actions.filter((action) => isAddressed(this.#addressed, action.id));
    if (handled.length === 0) return false;
    this.#prunedCount += handled.length;
    sync.change(
      sync.actions.filter((action) => !handled.includes(action)),
      'any',
    );
    return true;
  }

  /** Re-derives from what a shared draft shows and tells the subscribers. */
  #refresh(): void {
    if (this.#sync !== null) this.#actions = this.#sync.actions;
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    for (const listener of this.#listeners) listener();
  }

  /** `dispatched` narrows the cancellation search to what just changed; omitted, the whole draft is revisited. */
  #normalize(dispatched?: readonly string[]): boolean {
    // Before compaction: an addition and its deletion cancel only once the
    // comment left on the deleted entity no longer holds them in the draft.
    const addressed = this.#pruneAddressed();
    const missing = this.#pruneMissing() || addressed;
    const pruned = this.#prune() || missing;
    const compacted = compactDraft(this.definition, this.#derivation, (actions) => this.#derive(actions), dispatched);
    if (compacted === this.#derivation) return pruned;
    this.#prunedCount += this.#actions.length - compacted.actions.length;
    this.#actions = [...compacted.actions];
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    this.#prune();
    return true;
  }

  /** Drops patches the base (or an earlier action) already satisfies. */
  #prune(): boolean {
    if (this.#derivation.obsolete.length === 0) return false;
    this.#prunedCount += this.#derivation.obsolete.length;
    this.#actions = liveActions(this.#derivation);
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    return true;
  }

  #pruneAddressed(): boolean {
    const kept = this.#actions.filter((action) => !isAddressed(this.#addressed, action.id));
    if (kept.length === this.#actions.length) return false;
    this.#prunedCount += this.#actions.length - kept.length;
    this.#actions = kept;
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    return true;
  }

  /**
   * Drops actions whose target is gone once the page has settled. A component
   * may register its targets after the draft starts (or only while shown), so
   * its element actions and the comments on its targets are never judged here.
   */
  #pruneMissing(): boolean {
    if (!this.#settled()) return false;
    const missing = new Set(
      this.#derivation.stale
        .filter(({ action, reason }) => reason === 'target-missing' && providerOf(action.target) === null)
        .map(({ action }) => action.id),
    );
    if (missing.size === 0) return false;
    this.#prunedCount += missing.size;
    this.#actions = this.#actions.filter((action) => !missing.has(action.id));
    this.#rewrap();
    this.#derivation = this.#derive(this.#actions);
    return true;
  }

  #persist(): void {
    this.#storage?.save(this.#storageKey, this.definition.name, this.#actions);
  }
}

const descriptorOf = <S>(
  definition: ViewDefinition<S>,
  type: string,
  target: ActionTarget | undefined,
): ActionDescriptor | undefined => {
  if (type === 'comment') return COMMENT_DESCRIPTOR;
  if (type === ANSWER_ACTION) return ANSWER_DESCRIPTOR;
  if (target !== undefined && isElementAction({ type, target })) return ELEMENT_DESCRIPTOR;
  if (definition.actionFor) return definition.actionFor(type, target);
  return ownAction(definition.actions, type);
};

/** An answer replaces the question's last one; everything else follows its descriptor. */
const append = (actions: readonly DraftAction[], action: DraftAction, descriptor: ActionDescriptor): DraftAction[] =>
  isAnswerAction(action) ? replaceAnswer(actions, action) : appendAction(actions, action, descriptor);

/** Validate the envelope before reading fields; preserve normalized schema output. */
const normalizeRestored = <S>(definition: ViewDefinition<S>, actions: readonly unknown[]): DraftAction[] => {
  return actions.flatMap((input) => {
    const envelope = safeParse(draftActionEnvelopeSchema, input);
    if (!envelope.success) return [];
    const action = envelope.output;
    const descriptor = descriptorOf(definition, action.type, action.target);
    if (!descriptor) return [];
    const parsed = safeParse(descriptor.schema, action);
    if (!parsed.success) return [];
    const normalized = safeParse(draftActionEnvelopeSchema, parsed.output);
    return normalized.success ? [normalized.output] : [];
  });
};
