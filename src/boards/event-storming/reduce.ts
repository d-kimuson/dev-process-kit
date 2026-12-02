import type { ElementActionResult } from '../../core/element-actions';
import type { ActionTarget, DraftAction } from '../../core/types';
import type { EventStormingMessages } from './messages';
import type { EventStormingState } from './model';

import { elementActionTone, replayElementActions, type ElementActionStep } from '../../core/replay';
import { elementRefSegments } from '../base/model';
import { eventStormingActions } from './actions';
import { applyEventStormingAction } from './apply';
import { describeEventStormingAction } from './present';

/**
 * `<provider-id>/<kind>/<id>` → `{type: kind, id}`, the native target every
 * domain function (`applyEventStormingAction`, `describeEventStormingAction`)
 * already expects — the same shape the template-era actions carried before
 * they became element actions (ADR 20261023_diagram-as-board).
 */
const nativeTargetOf = (targetId: string): ActionTarget | null => {
  const segments = elementRefSegments(targetId);
  if (segments === null || segments.length !== 3) return null;
  const [, kind, id] = segments;
  return kind === undefined || id === undefined || kind === '' || id === '' ? null : { type: kind, id };
};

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
  const target = nativeTargetOf(action.target.id);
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
