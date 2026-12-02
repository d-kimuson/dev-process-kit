import { matchesQuery } from '../../lib/search';
import { blockerOptions, dependentOptions } from './dependencies';
import { findStep, type UserStory, type UsmState } from './model';
import { storyKey } from './story-key';

export type DependencySide = 'blocker' | 'dependent';

/** One story a dependency picker offers, with where it sits so like-named stories tell apart. */
export type DependencyChoice = {
  readonly story: UserStory;
  readonly place: readonly string[];
};

export const dependencyChoices = (
  state: UsmState,
  storyId: string,
  side: DependencySide,
  query: string,
): readonly DependencyChoice[] => {
  const options = side === 'blocker' ? blockerOptions(state, storyId) : dependentOptions(state, storyId);
  return options.flatMap((story) => {
    const located = findStep(state, `${story.activityId}.${story.stepId}`);
    const place = located ? [located.activity.name, located.step.name] : [];
    return matchesQuery([storyKey(story), story.name, ...place].join(' '), query) ? [{ story, place }] : [];
  });
};
