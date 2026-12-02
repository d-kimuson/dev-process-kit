import { findStory, type UserStory, type UsmState } from './model';

const KEY_PREFIX = 'STORY-';

export const storyKey = (story: Pick<UserStory, 'number'>): string => `${KEY_PREFIX}${story.number}`;

/** One after the highest on any of `states`; given the base too, a number the draft deleted is not handed out again. */
export const nextStoryNumber = (...states: readonly UsmState[]): number =>
  Math.max(0, ...states.flatMap((state) => state.stories.map((story) => story.number))) + 1;

/** The story `ref` names, by id or by key (`STORY-12`, any case); an id wins over a key. */
export const findStoryByRef = (state: UsmState, ref: string | undefined): UserStory | undefined => {
  if (ref === undefined) return undefined;
  const byId = findStory(state, ref);
  if (byId) return byId;
  const match = new RegExp(`^${KEY_PREFIX}([1-9]\\d*)$`, 'i').exec(ref.trim());
  if (!match) return undefined;
  const number = Number(match[1]);
  return state.stories.find((story) => story.number === number);
};
