import { describe, expect, it } from 'vitest';

import type { ActionTarget, ViewDefinition } from '../types';

import { COMMENT_ACTION } from '../action';
import { coreMessages } from '../messages';
import { NODE_TARGET_TYPE } from './target';
import { withNodeTargets } from './targets';

const messages = coreMessages('en');

const definition = (): ViewDefinition<Record<string, never>> => ({
  kind: 'view',
  name: 'plain',
  label: 'Plain',
  parseBase: () => ({}),
  emptyBase: () => ({}),
  actions: {},
  apply: () => null,
  hasTarget: () => false,
  describe: (action) => ({ title: action.type, targetLabel: action.target.id, tone: 'meta' }),
  serialize: (action) => action.type,
  resolveNavigation: (_state, navigation) => navigation,
  commentTargets: () => [],
  title: () => 'Plain',
});

const comment = (target: ActionTarget) => ({
  id: 'a1',
  type: COMMENT_ACTION,
  target,
  payload: { body: 'too loud' },
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('withNodeTargets', () => {
  it('takes an element of the page as a comment target, and names it by its locator', () => {
    const extended = withNodeTargets(definition(), messages);
    const action = comment({ type: NODE_TARGET_TYPE, id: 'main > p:nth-of-type(2) "Pay now"' });
    expect(extended.hasTarget({}, action.target)).toBe(true);
    expect(extended.describe(action, {}).targetLabel).toBe('page › "Pay now"');
  });

  it('leaves the template’s own targets, labels and actions exactly as they were', () => {
    const extended = withNodeTargets(definition(), messages);
    expect(extended.hasTarget({}, { type: 'section', id: 'terms' })).toBe(false);
    const other = comment({ type: 'section', id: 'terms' });
    expect(extended.describe(other, {}).targetLabel).toBe('terms');
    expect(extended.serialize(other)).toBe('comment');
  });
});
