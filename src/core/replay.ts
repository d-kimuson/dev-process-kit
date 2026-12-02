/** Folds actions into the state they produce, for a component that has no draft to read one from: its enclosing template stores its actions uninterpreted. */
import type { ApplyResult, DraftAction } from './types';

export const replayActions = <S>(
  base: S,
  actions: readonly DraftAction[],
  apply: (state: S, action: DraftAction) => ApplyResult<S>,
): S => actions.reduce((state, action) => apply(state, action) ?? state, base);
