import * as v from 'valibot';
import { describe, expect, it } from 'vitest';

import { buildAction, COMMENT_ACTION } from './action';
import { COMMENT_DESCRIPTOR, commentActionSchema, commentBody, commentElementTag, commentQuote } from './comment';

const build = (payload: unknown) =>
  buildAction({ type: COMMENT_ACTION, target: 'page:plain', payload }, COMMENT_DESCRIPTOR, () => 'a1');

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

describe('a comment on a picked element', () => {
  it('keeps the element it was picked on beside the words it reads as', () => {
    const built = build({ body: 'make this smaller', quote: 'Pay now', element: { tag: 'button' } });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.action.payload).toEqual({ body: 'make this smaller', quote: 'Pay now', element: { tag: 'button' } });
    expect(commentElementTag(built.action)).toBe('button');
    expect(commentQuote(built.action)).toBe('Pay now');
  });

  it('names an element that says nothing by its tag alone', () => {
    const built = build({ body: 'this icon reads as delete', element: { tag: 'svg' } });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(commentElementTag(built.action)).toBe('svg');
    expect(commentQuote(built.action)).toBeNull();
  });

  it('rejects a blank tag and keeps an element-less comment as it was', () => {
    expect(build({ body: 'too loud', element: { tag: '' } }).ok).toBe(false);
    const built = build({ body: 'looks fine' });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(commentElementTag(built.action)).toBeNull();
  });
});
