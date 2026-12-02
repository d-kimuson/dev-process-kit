import { describe, expect, it } from 'vitest';

import { COMMENT_MODE_OFF, reduceCommentMode, type CommentMode } from './mode';

type Target = { readonly id: string };
const mode = (value: CommentMode<Target, 'comment'>): CommentMode<Target, 'comment'> => value;

describe('reduceCommentMode', () => {
  it('turns on into picking with the surface kind, and off again', () => {
    const picking = reduceCommentMode(COMMENT_MODE_OFF, { kind: 'toggle' }, 'comment');
    expect(picking).toEqual({ kind: 'picking', as: 'comment' });
    expect(reduceCommentMode(picking, { kind: 'toggle' }, 'comment')).toEqual(COMMENT_MODE_OFF);
    expect(reduceCommentMode(picking, { kind: 'exit' }, 'comment')).toEqual(COMMENT_MODE_OFF);
  });

  it('picking an element opens the composer, and picking another keeps what was typed', () => {
    const picked = reduceCommentMode(
      mode({ kind: 'picking', as: 'comment' }),
      { kind: 'pick', target: { id: 'a' } },
      'comment',
    );
    expect(picked).toEqual({ kind: 'composing', target: { id: 'a' }, body: '', as: 'comment' });
    const typed = reduceCommentMode(picked, { kind: 'input', body: 'too loud' }, 'comment');
    const other = reduceCommentMode(typed, { kind: 'pick', target: { id: 'b' } }, 'comment');
    expect(other).toEqual({ kind: 'composing', target: { id: 'b' }, body: 'too loud', as: 'comment' });
  });

  it('goes back to picking after a comment is posted or dismissed, and ignores a pick while off', () => {
    const composing = mode({ kind: 'composing', target: { id: 'a' }, body: 'x', as: 'comment' });
    expect(reduceCommentMode(composing, { kind: 'submitted' }, 'comment')).toEqual({ kind: 'picking', as: 'comment' });
    expect(reduceCommentMode(composing, { kind: 'dismiss' }, 'comment')).toEqual({ kind: 'picking', as: 'comment' });
    expect(reduceCommentMode(COMMENT_MODE_OFF, { kind: 'pick', target: { id: 'a' } }, 'comment')).toEqual(
      COMMENT_MODE_OFF,
    );
    expect(reduceCommentMode(COMMENT_MODE_OFF, { kind: 'input', body: 'x' }, 'comment')).toEqual(COMMENT_MODE_OFF);
  });

  it('keeps the kind the reader chose for the next element', () => {
    const withKinds = reduceCommentMode<Target, 'feedback' | 'note'>(
      { kind: 'composing', target: { id: 'a' }, body: '', as: 'feedback' },
      { kind: 'choose', as: 'note' },
      'feedback',
    );
    expect(withKinds).toMatchObject({ as: 'note' });
    const next = reduceCommentMode(withKinds, { kind: 'pick', target: { id: 'b' } }, 'feedback');
    expect(next).toMatchObject({ as: 'note' });
  });
});
