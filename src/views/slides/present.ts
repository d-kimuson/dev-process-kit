import type {
  ActionDescription,
  ActionTarget,
  CommentTargetOption,
  DraftAction,
  Navigation,
  NavigationPatch,
} from '../../core/types';
import type { SlidesMessages } from './messages';

import { COMMENT_ACTION } from '../../core/action';
import { commentBody } from '../../core/comment';
import { targetRef } from '../../core/target';
import { SET_SLIDE_NOTES } from './actions';
import { findSlideIndex, type Slide, type SlidesState } from './model';

/** Presentation is viewing state in the hash (`#present=1`), never a draft action. */
export const PRESENT_KEY = 'present';
export const PRESENT_ON = '1';

export const slidesPresenting = (nav: Navigation): boolean => nav[PRESENT_KEY] === PRESENT_ON;

export const slidesPresentation = (presenting: boolean): NavigationPatch => ({
  [PRESENT_KEY]: presenting ? PRESENT_ON : null,
});

export const slidesTitle = (state: SlidesState): string => (state.title === '' ? 'Slides' : state.title);

/** `3. 仕組み` — the number is how a reader refers to a slide. */
const slideLabel = (slide: Slide, index: number): string => `${index + 1}. ${slide.title}`;

/** Never throws: an unknown target falls back to its raw id. */
export const slidesTargetLabel = (m: SlidesMessages, state: SlidesState, target: ActionTarget): string => {
  switch (target.type) {
    case 'slide': {
      const index = findSlideIndex(state, target.id);
      const slide = state.slides[index];
      return slide === undefined ? target.id : slideLabel(slide, index);
    }
    case 'page':
      return m.wholeDeck;
    default:
      return target.id;
  }
};

export const describeSlidesAction = (m: SlidesMessages, action: DraftAction, state: SlidesState): ActionDescription => {
  const targetLabel = slidesTargetLabel(m, state, action.target);
  switch (action.type) {
    case SET_SLIDE_NOTES:
      return { title: m.speakerNotes, targetLabel, tone: 'update' };
    default:
      // A comment (the panel labels it) or an action from a newer base: the raw type is all this build can name.
      return { title: action.type, targetLabel, tone: 'meta' };
  }
};

export const serializeSlidesAction = (action: DraftAction): string =>
  `${action.type} ${targetRef(action.target)} ${JSON.stringify(action.payload)}`;

export const slidesCommentTargets = (m: SlidesMessages, state: SlidesState): readonly CommentTargetOption[] =>
  state.slides.map((slide, index) => ({
    value: targetRef({ type: 'slide', id: slide.id }),
    label: slideLabel(slide, index),
    group: m.slideGroup,
  }));

/** The slide on screen: a note written while looking at it is about it. */
export const slidesCurrentTarget = (
  m: SlidesMessages,
  state: SlidesState,
  nav: Navigation,
): CommentTargetOption | null => {
  const index = findSlideIndex(state, nav['slide']);
  const slide = state.slides[index];
  if (slide === undefined) return null;
  return { value: targetRef({ type: 'slide', id: slide.id }), label: slideLabel(slide, index), group: m.slideGroup };
};

/** Always lands on a slide that exists (else the first); presentation stays only when there is one to show. */
export const resolveSlidesNavigation = (state: SlidesState, nav: Navigation): Navigation => {
  const slide = state.slides[findSlideIndex(state, nav['slide'])] ?? state.slides[0];
  const next: Record<string, string> = { ...nav };
  if (slide) next['slide'] = slide.id;
  else delete next['slide'];
  if (slide === undefined || !slidesPresenting(nav)) delete next[PRESENT_KEY];
  return next;
};

export type SlidePosition = {
  readonly slide: Slide;
  /** Zero-based. */
  readonly index: number;
  readonly total: number;
  readonly previous: Slide | undefined;
  readonly next: Slide | undefined;
};

/** Where the navigated slide sits in the deck, or `null` for an empty deck. */
export const slidePosition = (state: SlidesState, nav: Navigation): SlidePosition | null => {
  const found = findSlideIndex(state, nav['slide']);
  const index = found === -1 ? 0 : found;
  const slide = state.slides[index];
  if (slide === undefined) return null;
  return {
    slide,
    index,
    total: state.slides.length,
    previous: state.slides[index - 1],
    next: state.slides[index + 1],
  };
};

export type SlidesOutlineRow = {
  readonly id: string;
  readonly title: string;
  readonly layout: Slide['layout'];
  readonly commentCount: number;
};

/** What the deck draws: the outline, the slide on screen and the notes the reader has not sent. */
export type SlidesPageView = {
  readonly presenting: boolean;
  /** The slide the hash names, if any; the outline marks it rather than the one shown. */
  readonly current: string | undefined;
  readonly outline: readonly SlidesOutlineRow[];
  /** `null` for an empty deck. */
  readonly position: SlidePosition | null;
  readonly comments: readonly SlideComment[];
  /** The other slides' ids: their preview slots stay in the DOM. */
  readonly parkedIds: readonly string[];
  /** Unsent comment text by slide id. */
  readonly draftComments: ReadonlyMap<string, string>;
  /** Unsent notes by slide id, over the slide's own. */
  readonly draftNotes: ReadonlyMap<string, string>;
  readonly canFullscreen: boolean;
  readonly submitKey: string;
};

export type SlideComment = {
  readonly id: string;
  readonly body: string;
};

export const presentSlidesPage = (
  state: SlidesState,
  nav: Navigation,
  comments: readonly DraftAction[],
  commentCount: (target: string | ActionTarget) => number,
  ui: {
    readonly draftComments: ReadonlyMap<string, string>;
    readonly draftNotes: ReadonlyMap<string, string>;
    readonly canFullscreen: boolean;
    readonly submitKey: string;
  },
): SlidesPageView => {
  const position = slidePosition(state, nav);
  return {
    presenting: slidesPresenting(nav),
    current: nav['slide'],
    outline: state.slides.map((slide) => ({
      id: slide.id,
      title: slide.title,
      layout: slide.layout,
      commentCount: commentCount({ type: 'slide', id: slide.id }),
    })),
    position,
    comments: position === null ? [] : slideComments(comments, position.slide.id),
    parkedIds:
      position === null ? [] : state.slides.filter((slide) => slide.id !== position.slide.id).map((slide) => slide.id),
    draftComments: ui.draftComments,
    draftNotes: ui.draftNotes,
    canFullscreen: ui.canFullscreen,
    submitKey: ui.submitKey,
  };
};

/** The comments written on one slide, oldest first; one without a body is skipped. */
export const slideComments = (comments: readonly DraftAction[], slideId: string): readonly SlideComment[] =>
  comments
    .filter(
      (action) => action.type === COMMENT_ACTION && action.target.type === 'slide' && action.target.id === slideId,
    )
    .map((action) => ({ id: action.id, body: commentBody(action) }))
    .filter((comment) => comment.body !== '');
