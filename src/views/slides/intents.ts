import type { ViewRenderContext } from '../../core/shell/contracts';
import type { Slide, SlidesState } from './model';

import { COMMENT_ACTION } from '../../core/action';
import { slidesAction } from './actions';
import { stepSlide, type SlideStep } from './interactions';
import { slidesPresentation } from './present';

/** What a slide's templates ask for: navigate the deck, change the draft, or edit the text the reader has not sent. */
export type SlidesIntents = {
  readonly href: (slideId: string) => string;
  readonly step: (step: SlideStep) => void;
  readonly present: () => void;
  readonly exit: () => void;
  readonly fullscreen: () => void;
  readonly draftComment: (slideId: string, body: string) => void;
  readonly comment: (slideId: string) => void;
  readonly deleteComment: (commentId: string) => void;
  readonly draftNotes: (slide: Slide, text: string) => void;
  readonly saveNotes: (slideId: string, text: string) => void;
};

/** The element's own state and effects; the intents read the unsent text and keep the focus and the fullscreen. */
export type SlidesIntentEffects = {
  /** The slide on screen is navigation, so the element resolves a step against it. */
  readonly currentSlide: () => string | undefined;
  readonly draftComment: (slideId: string) => string;
  readonly draftNotes: (slide: Slide) => string;
  readonly setDraftComment: (slideId: string, body: string) => void;
  readonly setDraftNotes: (slide: Slide, text: string) => void;
  readonly clearDraftNotes: (slideId: string) => void;
  readonly removeAction: (id: string) => void;
  readonly fullscreen: () => void;
};

export const slidesIntents = (
  context: ViewRenderContext<SlidesState>,
  effects: SlidesIntentEffects,
): SlidesIntents => ({
  href: (slideId) => context.hashFor({ slide: slideId }),
  step: (step) => {
    const id = stepSlide(context.state, effects.currentSlide(), step);
    if (id !== undefined) context.navigate({ slide: id });
  },
  present: () => context.navigate(slidesPresentation(true)),
  exit: () => context.navigate(slidesPresentation(false)),
  fullscreen: () => effects.fullscreen(),
  draftComment: (slideId, body) => effects.setDraftComment(slideId, body),
  comment: (slideId) => {
    const body = effects.draftComment(slideId).trim();
    if (body === '') return;
    const outcome = context.dispatch({
      type: COMMENT_ACTION,
      target: { type: 'slide', id: slideId },
      payload: { body },
    });
    if (outcome.ok) effects.setDraftComment(slideId, '');
  },
  deleteComment: (commentId) => effects.removeAction(commentId),
  draftNotes: (slide, text) => effects.setDraftNotes(slide, text),
  saveNotes: (slideId, text) => {
    const outcome = context.dispatch(slidesAction.setNotes(slideId, text.trim()));
    if (outcome.ok) effects.clearDraftNotes(slideId);
  },
});
