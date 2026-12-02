import type { DraftAction } from '../../core/types';
import type { EventStormingMessages } from './messages';
import type { EventStormingState } from './model';

import { elementActionTarget, type ElementActionResult } from '../../core/element-actions';
import { elementActionTone, replayElementActions, type ElementActionStep } from '../../core/replay';
import { eventStormingActions } from './actions';
import { applyEventStormingAction } from './apply';
import { describeEventStormingAction } from './present';

/**
 * One action applied to the authored board, reusing the domain's own
 * `apply`/`describe` (unchanged since the template days — only how a target is
 * addressed changed). `null` leaves a type outside the vocabulary unsupported.
 */
export const applyEventStormingElementAction = (
  m: EventStormingMessages,
  state: EventStormingState,
  action: DraftAction,
): ElementActionStep<EventStormingState> | null => {
  const title = describeEventStormingAction(m, action, state).title;
  if (!(action.type in eventStormingActions)) return null;
  const target = elementActionTarget(action.target.id);
  if (target === null) return { stale: 'target-missing', title };
  const native: DraftAction = { ...action, target };
  const next = applyEventStormingAction(state, native);
  if (next === null) return { stale: 'constraint-violated', title };
  const description = describeEventStormingAction(m, native, next, state);
  return {
    data: next,
    title: description.title,
    tone: elementActionTone(description.tone),
    ...(description.summary === undefined ? {} : { summary: description.summary }),
  };
};

export const reduceEventStormingActions = (
  m: EventStormingMessages,
  data: EventStormingState,
  actions: readonly DraftAction[],
): { readonly data: EventStormingState; readonly results: readonly ElementActionResult[] } =>
  replayElementActions(data, actions, (state, action) => applyEventStormingElementAction(m, state, action));
