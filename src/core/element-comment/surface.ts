import type { ActionTarget } from '../types';
export { ELEMENT_COMMENT_STATE_EVENT, ELEMENT_COMMENT_EXIT_EVENT } from '../events';

/** What the rail's element comment toggle drives; `null` for a root that draws no chrome. */
export type ElementCommentSurface = {
  readonly elementCommentOn: boolean;
  setElementCommentOn(on: boolean): void;
};

/**
 * A comment posted from the element comment mode: the target ref, the reader's
 * words, and the element it was picked on (so the host can qualify the target
 * with the page it belongs to).
 */
export type ElementCommentSubmission = (target: string, body: string, element: Element) => boolean;

/** The composer's name for a target the reader picked, and the element it was picked on. */
export type ElementCommentLabel = (target: ActionTarget, element: Element) => string;
