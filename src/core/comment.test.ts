import * as v from 'valibot';
import { describe, expect, it } from 'vitest';

import { buildAction, COMMENT_ACTION } from './action';
import { COMMENT_DESCRIPTOR, commentActionSchema, commentBody, commentQuote } from './comment';

const build = (payload: unknown) =>
  buildAction({ type: COMMENT_ACTION, target: 'page:plain', payload }, COMMENT_DESCRIPTOR);

describe('a comment with a quote', () => {
  it('keeps the words the comment is about beside its body', () => {
    const built = build({ body: 'too loud', quote: 'Pay now' });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.action.payload).toEqual({ body: 'too loud', quote: 'Pay now' });
    expect(commentQuote(built.action)).toBe('Pay now');
    expect(commentBody(built.action)).toBe('too loud');
  });

  it('loads a draft written before the quote existed', () => {
    const old = {
      id: 'a1',
      type: COMMENT_ACTION,
      target: { type: 'page', id: 'plain' },
      payload: { body: 'looks fine' },
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    expect(v.safeParse(commentActionSchema, old).success).toBe(true);
    const parsed = build({ body: 'looks fine' });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(commentQuote(parsed.action)).toBeNull();
    expect(parsed.action.payload).toEqual({ body: 'looks fine' });
  });

  it('rejects a blank quote and a blank body', () => {
    expect(build({ body: 'too loud', quote: '' }).ok).toBe(false);
    expect(build({ body: '', quote: 'Pay now' }).ok).toBe(false);
  });
});
