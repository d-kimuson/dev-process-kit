/**
 * Reaches the review (the comments and the questions the side panel draws, and
 * the activity log beside the floating menu), from the tests of the element
 * that owns them.
 */
import { panelFrameOf } from '../settings/element.testing';

type Updating = HTMLElement & { readonly updateComplete: Promise<unknown> };

const isUpdating = (element: Element | null | undefined): element is Updating =>
  element instanceof HTMLElement && 'updateComplete' in element;

/** The shadow root of the comment panel the owner's side panel shows on its comments. */
export const shownCommentPanelOf = async (owner: Element): Promise<ShadowRoot> => {
  const frame = await panelFrameOf(owner);
  const panel = frame.querySelector('dpk-comment-panel');
  if (!isUpdating(panel)) throw new Error('no comment panel in the side panel');
  await panel.updateComplete;
  if (panel.shadowRoot === null) throw new Error('no comment panel shadow root');
  return panel.shadowRoot;
};

/** The shadow root of the questions the owner's side panel shows. */
export const shownQuestionsOf = async (owner: Element): Promise<ShadowRoot> => {
  const frame = await panelFrameOf(owner);
  const review = frame.querySelector('dpk-internal-layout-review');
  if (!isUpdating(review)) throw new Error('no questions in the side panel');
  await review.updateComplete;
  if (review.shadowRoot === null) throw new Error('no review shadow root');
  return review.shadowRoot;
};

/** The shadow root of the comment panel in the activity log, which floats beside the floating menu, open or not. */
export const shownLogOf = async (owner: Element): Promise<ShadowRoot> => {
  const panel = owner.shadowRoot?.querySelector('#dpk-log dpk-comment-panel');
  if (!isUpdating(panel)) throw new Error('no activity log');
  await panel.updateComplete;
  if (panel.shadowRoot === null) throw new Error('no activity log shadow root');
  return panel.shadowRoot;
};
