/** Folds actions into the state they produce, for a component that has no draft to read one from: its enclosing template stores its actions uninterpreted. */
import type { StaleReason } from './derive';
import type { ElementActionResult } from './element-actions';
import type { ActionTone, DraftAction } from './types';

/** A result's tone: an element action never carries the comment tone a content's descriptions may. */
export type ElementActionTone = NonNullable<ElementActionResult['tone']>;

/** What one action does to the data: the next data, or why it does not apply. */
export type ElementActionStep<S> =
  | { readonly data: S; readonly title: string; readonly summary?: string; readonly tone?: ElementActionTone }
  | { readonly stale: StaleReason; readonly title: string };

/** How one action applies to the data; `null` leaves its type to the unsupported answer. */
export type ElementActionHandler<S> = (data: S, action: DraftAction) => ElementActionStep<S> | null;

export type ElementActionReplay<S> = {
  readonly data: S;
  readonly results: readonly ElementActionResult[];
};

export const elementActionTone = (tone: ActionTone): ElementActionTone => (tone === 'comment' ? 'meta' : tone);

const replayOnto = <S>(
  data: S,
  actions: readonly DraftAction[],
  handle: ElementActionHandler<S>,
): ElementActionReplay<S> => {
  let state = data;
  const results = actions.map((action): ElementActionResult => {
    const step = handle(state, action);
    if (step === null) return { id: action.id, title: action.type, stale: 'unsupported-action-type' };
    if ('stale' in step) return { id: action.id, title: step.title, stale: step.stale };
    state = step.data;
    return {
      id: action.id,
      title: step.title,
      ...(step.summary === undefined ? {} : { summary: step.summary }),
      ...(step.tone === undefined ? {} : { tone: step.tone }),
    };
  });
  return { data: state, results };
};

/**
 * Replays the draft's element actions over the base data, in order. Each action
 * is reported on: applied, or why it is stale. Pure when `handle` is.
 *
 * `null` is data the element could not read: none of the actions' targets can
 * be there, so every action is reported as such without asking `handle`.
 */
export function replayElementActions<S>(
  data: S,
  actions: readonly DraftAction[],
  handle: ElementActionHandler<S>,
): ElementActionReplay<S>;
export function replayElementActions<S>(
  data: S | null,
  actions: readonly DraftAction[],
  handle: ElementActionHandler<S>,
): ElementActionReplay<S | null>;
export function replayElementActions<S>(
  data: S | null,
  actions: readonly DraftAction[],
  handle: ElementActionHandler<S>,
): ElementActionReplay<S | null> {
  if (data !== null) return replayOnto(data, actions, handle);
  return {
    data: null,
    results: actions.map((action) => ({ id: action.id, title: action.type, stale: 'target-missing' })),
  };
}
