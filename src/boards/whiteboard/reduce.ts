import type { ElementActionResult } from '../../core/element-actions';
import type { ActionTarget, DraftAction } from '../../core/types';
import type { WhiteboardMessages } from './messages';
import type { WhiteboardState } from './model';

import { elementActionTone, replayElementActions, type ElementActionStep } from '../../core/replay';
import { elementRefSegments } from '../base/model';
import { whiteboardActions } from './actions';
import { applyWhiteboardAction } from './apply';
import { describeWhiteboardAction } from './present';

/** `<provider-id>/<kind>/<id>` → `{type: kind, id}`. */
const nativeTargetOf = (targetId: string): ActionTarget | null => {
  const segments = elementRefSegments(targetId);
  if (segments === null || segments.length !== 3) return null;
  const [, kind, id] = segments;
  return kind === undefined || id === undefined || kind === '' || id === '' ? null : { type: kind, id };
};

/** One action applied to the authored board; `null` leaves a type outside the vocabulary unsupported. */
export const applyWhiteboardElementAction = (
  m: WhiteboardMessages,
  state: WhiteboardState,
  action: DraftAction,
): ElementActionStep<WhiteboardState> | null => {
  const title = describeWhiteboardAction(m, action, state).title;
  if (!(action.type in whiteboardActions)) return null;
  const target = nativeTargetOf(action.target.id);
  if (target === null) return { stale: 'target-missing', title };
  const native: DraftAction = { ...action, target };
  const next = applyWhiteboardAction(state, native);
  if (next === null) return { stale: 'constraint-violated', title };
  const description = describeWhiteboardAction(m, native, next, state);
  return {
    data: next,
    title: description.title,
    tone: elementActionTone(description.tone),
    ...(description.summary === undefined ? {} : { summary: description.summary }),
  };
};

export const reduceWhiteboardActions = (
  m: WhiteboardMessages,
  data: WhiteboardState,
  actions: readonly DraftAction[],
): { readonly data: WhiteboardState; readonly results: readonly ElementActionResult[] } =>
  replayElementActions(data, actions, (state, action) => applyWhiteboardElementAction(m, state, action));
