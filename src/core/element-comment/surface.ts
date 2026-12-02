import type { ActionTarget } from '../types';

/** What the rail's element comment toggle drives; `null` for a root that draws no chrome. */
export type ElementCommentSurface = {
  readonly elementCommentOn: boolean;
  setElementCommentOn(on: boolean): void;
};

/**
 * Fired by a surface that ends the mode itself (Escape, or its own toggle), so
 * the rail's toggle follows: a prototype page inside an app keeps its own UI
 * comment mode, and both toggles drive that one mode.
 */
export const ELEMENT_COMMENT_STATE_EVENT = 'dpk-element-comment-state';

/** Asks the overlay to close: the reader pressed Escape while it was picking. */
export const ELEMENT_COMMENT_EXIT_EVENT = 'dpk-element-comment-exit';

/**
 * A comment posted from the element comment mode: the target ref, the reader's
 * words, and the element it was picked on (so the host can qualify the target
 * with the page it belongs to).
 */
export type ElementCommentSubmission = (target: string, body: string, element: Element) => boolean;

/** The composer's name for a target the reader picked, and the element it was picked on. */
export type ElementCommentLabel = (target: ActionTarget, element: Element) => string;
