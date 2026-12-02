import type { ElementActionResult } from '../../core/element-actions';
import type { ActionTarget, DraftAction } from '../../core/types';
import type { ExampleMappingMessages } from './messages';
import type { ExampleMappingState } from './model';

import { elementActionTone, replayElementActions, type ElementActionStep } from '../../core/replay';
import { elementRefSegments } from '../base/model';
import { exampleMappingActions } from './actions';
import { applyExampleMappingAction } from './apply';
import { describeExampleMappingAction } from './present';

/** `<provider-id>/<kind>/<id>` → `{type: kind, id}`. */
const nativeTargetOf = (targetId: string): ActionTarget | null => {
  const segments = elementRefSegments(targetId);
  if (segments === null || segments.length !== 3) return null;
  const [, kind, id] = segments;
  return kind === undefined || id === undefined || kind === '' || id === '' ? null : { type: kind, id };
};

/** One action applied to the authored board; `null` leaves a type outside the vocabulary unsupported. */
export const applyExampleMappingElementAction = (
  m: ExampleMappingMessages,
  state: ExampleMappingState,
  action: DraftAction,
): ElementActionStep<ExampleMappingState> | null => {
  const title = describeExampleMappingAction(m, action, state).title;
  if (!(action.type in exampleMappingActions)) return null;
  const target = nativeTargetOf(action.target.id);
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
