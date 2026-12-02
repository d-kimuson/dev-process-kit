import type { CoreMessages } from '../messages';
import type { DraftAction } from '../types';

import { COMMENT_ACTION } from '../action';
import { commentBody } from '../comment';
import { targetRef } from '../target';

/** One comment the element comment mode can pin on what it is about. */
export type ElementCommentPin = {
  readonly id: string;
  /** The comment's target, as a ref (`node:…`, `section:…`). */
  readonly ref: string;
  readonly type: string;
  /** The target's id: a locator for a `node:` target, the target's own id otherwise. */
  readonly locator: string;
  readonly body: string;
};

/**
 * Every comment of the draft, in draft order: the layer places each one on the
 * element its target names and leaves out the ones this page cannot show
 * (another page of an app, a target the page no longer has).
 */
export const elementCommentPins = (comments: readonly DraftAction[]): readonly ElementCommentPin[] =>
  comments
    .filter((action) => action.type === COMMENT_ACTION)
    .map((action) => ({
      id: action.id,
      ref: targetRef(action.target),
      type: action.target.type,
      locator: action.target.id,
      body: commentBody(action),
    }));

/** The pin's name for a reader: `Comment 2: make this smaller`. */
export const pinTitle = (messages: CoreMessages, number: number, body: string): string =>
  messages.elementCommentPin(number, body);
