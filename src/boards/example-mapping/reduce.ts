import type { DraftAction } from '../../core/types';
import type { ExampleMappingMessages } from './messages';
import type { ExampleMappingState } from './model';

import { elementActionTarget, type ElementActionResult } from '../../core/element-actions';
import { elementActionTone, replayElementActions, type ElementActionStep } from '../../core/replay';
import { exampleMappingActions } from './actions';
import { applyExampleMappingAction } from './apply';
import { describeExampleMappingAction } from './present';

/** One action applied to the authored board; `null` leaves a type outside the vocabulary unsupported. */
export const applyExampleMappingElementAction = (
  m: ExampleMappingMessages,
  state: ExampleMappingState,
  action: DraftAction,
): ElementActionStep<ExampleMappingState> | null => {
  const title = describeExampleMappingAction(m, action, state).title;
  if (!(action.type in exampleMappingActions)) return null;
  const target = elementActionTarget(action.target.id);
  if (target === null) return { stale: 'target-missing', title };
  const native: DraftAction = { ...action, target };
  const next = applyExampleMappingAction(state, native);
  if (next === null) return { stale: 'constraint-violated', title };
  const description = describeExampleMappingAction(m, native, next, state);
  return {
    data: next,
    title: description.title,
    tone: elementActionTone(description.tone),
    ...(description.summary === undefined ? {} : { summary: description.summary }),
  };
};

export const reduceExampleMappingActions = (
  m: ExampleMappingMessages,
  data: ExampleMappingState,
  actions: readonly DraftAction[],
): { readonly data: ExampleMappingState; readonly results: readonly ElementActionResult[] } =>
  replayElementActions(data, actions, (state, action) => applyExampleMappingElementAction(m, state, action));
