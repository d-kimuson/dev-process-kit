import type { DecisionArea } from './model';

/** `strict` allows one card per decision area; `lax` lets the reader play again after the row turns face up. */
export type PlayMode = 'strict' | 'lax';

/** An absent or unknown attribute keeps the forgiving default. */
export const parsePlayMode = (value: string | null | undefined): PlayMode => {
  return value === 'strict' ? 'strict' : 'lax';
};

export type PlayIntent = { readonly kind: 'play' } | { readonly kind: 'confirm' } | { readonly kind: 'locked' };

export const isLocked = (mode: PlayMode, decision: DecisionArea): boolean => {
  return mode === 'strict' && decision.yours !== undefined;
};

export const playIntent = (mode: PlayMode, decision: DecisionArea, skipConfirm: boolean): PlayIntent => {
  if (mode === 'lax') return { kind: 'play' };
  if (isLocked(mode, decision)) return { kind: 'locked' };
  return skipConfirm ? { kind: 'play' } : { kind: 'confirm' };
};
