import type { DraftAction, ViewDefinition } from './types';

import { COMMENT_ACTION } from './action';
import { APP_TARGET_TYPE, PAGE_TARGET_TYPE, sameState, type Derivation } from './derive';
import { isElementAction } from './element-actions';
import { isAnswerAction } from './grill';
import { ownAction } from './schema';

/** A draft states what should change, not the history: every set of template actions whose removal leaves the page meaning the same is dropped. Only the final state decides, so a cancellation can never change what the draft asks for. */
export const compactDraft = <S>(
  definition: ViewDefinition<S>,
  derivation: Derivation<S>,
  rederive: (actions: readonly DraftAction[]) => Derivation<S>,
  /** The actions just dispatched. Omitted, the whole draft is revisited. */
  triggers?: readonly string[],
): Derivation<S> => {
  let current = derivation;
  const pending = triggers ?? templateActions(current).map((action) => action.id);
  // Newest first: a later action is the one that can undo an earlier one.
  for (const id of [...pending].reverse()) {
    current = cancel(definition, current, rederive, id, triggers !== undefined) ?? current;
  }
  return current;
};

/** Applied actions the template owns: the only ones whose effect the core can judge. */
const templateActions = <S>(derivation: Derivation<S>): readonly DraftAction[] => {
  return derivation.applied.filter((action) => !isElementAction(action) && !isAnswerAction(action));
};

const cancel = <S>(
  definition: ViewDefinition<S>,
  current: Derivation<S>,
  rederive: (actions: readonly DraftAction[]) => Derivation<S>,
  triggerId: string,
  scanRuns: boolean,
): Derivation<S> | null => {
  const actions = templateActions(current);
  const index = actions.findIndex((action) => action.id === triggerId);
  const trigger = actions[index];
  if (trigger === undefined) return null;
  const earlier = actions.slice(0, index);
  const mode = modeOf(definition, trigger);
  // Sequence actions can round-trip, and a removal can hide edits and undo a preceding addition.
  // Patches stay a plain log, even if a later patch happens to restore the base value.
  const removal = !definition.hasTarget(current.state, trigger.target) || /^(?:DELETE|REMOVE)_/.test(trigger.type);
  const cancellable = mode === 'sequence' || removal;
  const candidates = [
    ...(scanRuns && cancellable ? closedRuns(definition, current.base, actions, index) : []),
    ...(cancellable ? relatedSets(definition, earlier, trigger) : []),
  ];
  const seen = new Set<string>();
  const ordered = candidates
    .filter((ids) => {
      const key = ids.join(' ');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.length - a.length);
  for (const ids of ordered) {
    const result = withoutActions(definition, current, rederive, ids);
    if (result !== null) return result;
  }
  return null;
};

/** Runs `actions[start..index]` that end where they started. */
const closedRuns = <S>(
  definition: ViewDefinition<S>,
  base: S,
  actions: readonly DraftAction[],
  index: number,
): string[][] => {
  const before: S[] = [];
  let state = base;
  for (const action of actions.slice(0, index + 1)) {
    before.push(state);
    state = definition.apply(state, action) ?? state;
  }
  return before.flatMap((candidate, start) =>
    sameState(definition, candidate, state) ? [actions.slice(start, index + 1).map((action) => action.id)] : [],
  );
};

/** Earlier actions naming an entity the trigger names: runs ending at the trigger (all, or only those of the same mode), pairs with it, and on their own. */
const relatedSets = <S>(
  definition: ViewDefinition<S>,
  earlier: readonly DraftAction[],
  trigger: DraftAction,
): string[][] => {
  const refs = referencesOf(trigger);
  const related = earlier.filter((action) => referencesOf(action).some((ref) => refs.includes(ref)));
  const mode = modeOf(definition, trigger);
  const sameMode = related.filter((action) => modeOf(definition, action) === mode);
  const runs = (family: readonly DraftAction[]) =>
    family.map((_, start) => [...family.slice(start).map((action) => action.id), trigger.id]);
  return [
    ...runs(related),
    ...runs(sameMode),
    ...related.map((action) => [action.id, trigger.id]),
    ...related.map((action) => [action.id]),
  ];
};

/** The entity ids an action names; over-matching only adds candidates, each still checked against the final state. */
const referencesOf = (action: DraftAction): readonly string[] => {
  const whole = action.target.type === PAGE_TARGET_TYPE || action.target.type === APP_TARGET_TYPE;
  const target = whole ? [] : action.target.id.split('.');
  const payload =
    typeof action.payload === 'object' && action.payload !== null
      ? Object.values(action.payload).filter((value): value is string => typeof value === 'string' && value !== '')
      : [];
  return [...target, ...payload];
};

const modeOf = <S>(definition: ViewDefinition<S>, action: DraftAction) => {
  return ownAction(definition.actions, action.type)?.mode;
};

/** `null` when dropping those actions would change what the page means. */
const withoutActions = <S>(
  definition: ViewDefinition<S>,
  current: Derivation<S>,
  rederive: (actions: readonly DraftAction[]) => Derivation<S>,
  ids: readonly string[],
): Derivation<S> | null => {
  const stale = new Set(current.stale.map((entry) => entry.action.id));
  const removed = new Set(ids);
  for (;;) {
    const next = rederive(current.actions.filter((action) => !removed.has(action.id)));
    const orphaned = next.stale.filter((entry) => !stale.has(entry.action.id)).map((entry) => entry.action);
    if (orphaned.length === 0) return sameState(definition, next.state, current.state) ? next : null;
    if (orphaned.some((action) => action.type === COMMENT_ACTION || isElementAction(action) || isAnswerAction(action)))
      return null;
    for (const action of orphaned) removed.add(action.id);
  }
};
