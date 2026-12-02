import type { ViewRenderContext } from '../../core/shell/contracts';
import type { DelegationPokerMessages } from './messages';

import { assertNever } from '../../core/schema';
import { createEntityId } from '../../core/target';
import { delegationPokerAction } from './actions';
import { playIntent, type PlayMode } from './mode';
import { allDelegationPokerIds, type DelegationLevel, type DelegationPokerState } from './model';

/** A strict-mode card the reader has still to confirm. */
export type PendingPlay = {
  readonly decisionId: string;
  readonly decisionName: string;
  readonly level: DelegationLevel;
  /** "Don't ask again" is ticked. */
  readonly skip: boolean;
};

export type PokerIntents = {
  readonly play: (decisionId: string, level: DelegationLevel) => void;
  /** The card itself, without the strict-mode confirmation. */
  readonly applyPlay: (decisionId: string, level: DelegationLevel) => void;
  readonly agree: (decisionId: string, level: DelegationLevel) => void;
  readonly addDecision: () => void;
  readonly rename: (decisionId: string, name: string) => void;
  readonly deleteDecision: (decisionId: string) => void;
  /** Opens the review rail with a note on `target` (`decision:deps`). */
  readonly comment: (target: string) => void;
};

export type PokerIntentEffects = {
  /** Strict mode asks before the card becomes final. */
  readonly confirm: (pending: PendingPlay) => void;
};

export const delegationPokerIntents = (
  context: ViewRenderContext<DelegationPokerState>,
  m: DelegationPokerMessages,
  mode: PlayMode,
  skipConfirm: boolean,
  effects: PokerIntentEffects,
): PokerIntents => {
  const applyPlay = (decisionId: string, level: DelegationLevel): void => {
    context.dispatch(delegationPokerAction.playCard(decisionId, level));
  };
  return {
    applyPlay,
    play: (decisionId, level) => {
      const decision = context.state.decisions.find((candidate) => candidate.id === decisionId);
      if (decision === undefined) return;
      const intent = playIntent(mode, decision, skipConfirm);
      switch (intent.kind) {
        case 'play':
          applyPlay(decisionId, level);
          return;
        case 'confirm':
          effects.confirm({ decisionId, decisionName: decision.name, level, skip: false });
          return;
        case 'locked':
          return;
        default:
          assertNever(intent);
      }
    },
    agree: (decisionId, level) => {
      context.dispatch(delegationPokerAction.agreeLevel(decisionId, level));
    },
    addDecision: () => {
      const id = createEntityId('decision', allDelegationPokerIds(context.state));
      context.dispatch(delegationPokerAction.addDecision(id, m.newDecision));
    },
    rename: (decisionId, name) => {
      context.dispatch(delegationPokerAction.setDecisionName(decisionId, name));
    },
    deleteDecision: (decisionId) => {
      context.dispatch(delegationPokerAction.deleteDecision(decisionId));
    },
    comment: (target) => context.requestComment(target),
  };
};
