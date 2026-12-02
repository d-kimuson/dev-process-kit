import type { ElementActionResult } from '../../core/element-actions';
import type { ActionTarget, ActionTone, DraftAction } from '../../core/types';
import type { ExampleMappingMessages } from './messages';
import type { ExampleMappingState } from './model';

import { elementRefSegments } from '../base/model';
import { exampleMappingActions } from './actions';
import { applyExampleMappingAction } from './apply';
import { describeExampleMappingAction } from './present';

/** `'comment'` is not in this board's vocabulary, so it never maps a real tone to something else. */
const elementToneOf = (tone: ActionTone): 'create' | 'update' | 'delete' | 'move' | 'meta' => {
  return tone === 'comment' ? 'meta' : tone;
};

/** `<provider-id>/<kind>/<id>` → `{type: kind, id}`. */
const nativeTargetOf = (targetId: string): ActionTarget | null => {
  const segments = elementRefSegments(targetId);
  if (segments === null || segments.length !== 3) return null;
  const [, kind, id] = segments;
  return kind === undefined || id === undefined || kind === '' || id === '' ? null : { type: kind, id };
};

export const reduceExampleMappingActions = (
  m: ExampleMappingMessages,
  data: ExampleMappingState,
  actions: readonly DraftAction[],
): { readonly data: ExampleMappingState; readonly results: readonly ElementActionResult[] } => {
  let state = data;
  const results: ElementActionResult[] = [];
  for (const action of actions) {
    const title = describeExampleMappingAction(m, action, state).title;
    if (!(action.type in exampleMappingActions)) {
      results.push({ id: action.id, title, stale: 'unsupported-action-type' });
      continue;
    }
    const target = nativeTargetOf(action.target.id);
    if (target === null) {
      results.push({ id: action.id, title, stale: 'target-missing' });
      continue;
    }
    const native: DraftAction = { ...action, target };
    const next = applyExampleMappingAction(state, native);
    if (next === null) {
      results.push({ id: action.id, title, stale: 'constraint-violated' });
      continue;
    }
    const description = describeExampleMappingAction(m, native, next, state);
    results.push({
      id: action.id,
      title: description.title,
      tone: elementToneOf(description.tone),
      ...(description.summary === undefined ? {} : { summary: description.summary }),
    });
    state = next;
  }
  return { data: state, results };
};
