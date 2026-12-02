import * as v from 'valibot';

import type { ActionDescriptor } from './types';

import { COMMENT_ACTION } from './action';

/**
 * Free comments are draft actions like any other: same envelope,
 * same pipeline, same CommentPanel. `payload.body` is core-owned; `quote` is
 * the words of the page the comment is about, for a comment left on a
 * selection, and `element` is what the reader picked in element comment mode:
 * the element's tag, which says what those words alone cannot. Both are
 * optional so every draft written before them still loads.
 */
export const commentActionSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  type: v.literal(COMMENT_ACTION),
  target: v.object({ type: v.pipe(v.string(), v.minLength(1)), id: v.pipe(v.string(), v.minLength(1)) }),
  payload: v.object({
    body: v.pipe(v.string(), v.minLength(1)),
    quote: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
    element: v.exactOptional(v.object({ tag: v.pipe(v.string(), v.minLength(1)) })),
  }),
  note: v.exactOptional(v.string()),
  createdAt: v.pipe(v.string(), v.minLength(1)),
});

export type CommentPayload = v.InferOutput<typeof commentActionSchema>['payload'];

export const COMMENT_DESCRIPTOR: ActionDescriptor = {
  schema: commentActionSchema,
  mode: 'append',
  targetType: 'page',
};

/** A comment's body is external input: validate the payload instead of asserting it. */
const commentBodySchema = v.object({ body: v.string() });

export const commentBody = (action: { payload: unknown }): string => {
  const parsed = v.safeParse(commentBodySchema, action.payload);
  return parsed.success ? parsed.output.body : '';
};

const commentQuoteSchema = v.object({ quote: v.exactOptional(v.string()) });

/** The words the comment is about, or `null` for a comment on a whole target. */
export const commentQuote = (action: { payload: unknown }): string | null => {
  const parsed = v.safeParse(commentQuoteSchema, action.payload);
  if (!parsed.success) return null;
  const quote = parsed.output.quote?.trim() ?? '';
  return quote === '' ? null : quote;
};

const commentElementSchema = v.object({ element: v.exactOptional(v.object({ tag: v.string() })) });

/** The tag of the element an element comment was left on (`img`, `button`), or `null`. */
export const commentElementTag = (action: { payload: unknown }): string | null => {
  const parsed = v.safeParse(commentElementSchema, action.payload);
  if (!parsed.success) return null;
  const tag = parsed.output.element?.tag.trim() ?? '';
  return tag === '' ? null : tag;
};
