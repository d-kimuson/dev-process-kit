import type { UiTarget } from './model';

import {
  COMMENT_MODE_OFF,
  reduceCommentMode,
  type CommentIntent,
  type CommentMode,
} from '../../core/element-comment/mode';

/**
 * What the reader writes on an element: feedback is a review comment for the
 * agent, gone once it is answered; a note is kept on the element as part of
 * the prototype (`previews[].notes`).
 */
export type UiCommentKind = 'feedback' | 'note';

/**
 * Commenting on the UI itself: the reader turns the mode on, clicks an element
 * of a preview, and writes a comment anchored to that element. The mode is the
 * reader's ephemeral UI state, never part of the draft or the navigation. It
 * keeps the kind last chosen, so several notes in a row need one choice.
 *
 * The transition is the one every element comment mode shares
 * (`core/element-comment/mode.ts`); this template adds the kind it can write.
 */
export type UiCommentMode = CommentMode<UiTarget, UiCommentKind>;

export type UiCommentIntent = CommentIntent<UiTarget, UiCommentKind>;

export const UI_COMMENT_OFF: UiCommentMode = COMMENT_MODE_OFF;

export const reduceUiComment = (mode: UiCommentMode, intent: UiCommentIntent): UiCommentMode =>
  reduceCommentMode(mode, intent, 'feedback');
