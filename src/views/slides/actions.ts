import * as v from 'valibot';

import type { ActionInput, DraftAction } from '../../core/types';

import { defineAction, type ActionSpecs, type ViewAction } from '../../core/schema';
import { findSlideIndex, type SlidesState } from './model';

/** The speaker notes are a patch (the author's material), not a comment. */
export const SET_SLIDE_NOTES = 'SET_SLIDE_NOTES';

export const slideNotesPayloadSchema = v.object({ notes: v.string() });

export const slidesActions = {
  [SET_SLIDE_NOTES]: defineAction(SET_SLIDE_NOTES, 'slide', slideNotesPayloadSchema),
} satisfies ActionSpecs;

export type SlidesAction = ViewAction<typeof slidesActions>;

export const slidesAction = {
  setNotes: (id: string, notes: string): ActionInput => ({
    type: SET_SLIDE_NOTES,
    target: { type: 'slide', id },
    payload: { notes },
  }),
};

/** `null` leaves a note on a slide the base no longer has as a stale draft action. */
export const applySlidesAction = (state: SlidesState, action: DraftAction): SlidesState | null => {
  switch (action.type) {
    case SET_SLIDE_NOTES: {
      if (action.target.type !== 'slide') return null;
      const index = findSlideIndex(state, action.target.id);
      if (index === -1) return null;
      const parsed = slidesActions[SET_SLIDE_NOTES].parse(action);
      if (parsed === null) return null;
      const { notes } = parsed.payload;
      return { ...state, slides: state.slides.map((slide, at) => (at === index ? { ...slide, notes } : slide)) };
    }
    default:
      return null;
  }
};
