import type { ViewRenderContext } from '../../core/shell/contracts';
import type { StageControls } from './render/stage';

import { createEntityId } from '../../core/target';
import { prototypeAction } from './actions';
import { allStepIds, type PrototypeState } from './model';
import { prototypeRenditionSelection, type StageFrames } from './present';
import { viewPatch, type PrototypeView } from './view-mode';

/** What the sidebar asks for: go somewhere, or edit the step it shows. */
export type PrototypeNavIntents = {
  readonly viewHref: (view: PrototypeView) => string;
  readonly appScreenHref: (screenId: string) => string;
  readonly stepHref: (activityId: string, storyId: string, stepId: string) => string;
  readonly appHref: (screenId: string) => string;
  readonly selectActivity: (activityId: string) => void;
  readonly selectStory: (activityId: string, storyId: string) => void;
  readonly selectApp: (screenId: string) => void;
  readonly addStep: (storyId: string, name: string) => void;
  readonly deleteStep: (ref: string) => void;
  readonly renameStep: (ref: string, name: string) => void;
  readonly describeStep: (ref: string, description: string) => void;
};

export type PrototypeIntents = {
  readonly nav: PrototypeNavIntents;
  readonly stage: PrototypeStageIntents;
  readonly controls: StageControls;
};

/** What the stage asks for: the address of another rendition of what it shows. */
export type PrototypeStageIntents = {
  readonly renditionHref: (frames: StageFrames, previewId: string) => string;
};

export const prototypeNavIntents = (context: ViewRenderContext<PrototypeState>): PrototypeNavIntents => ({
  viewHref: (view) => context.hashFor(viewPatch(view)),
  appScreenHref: (screenId) => context.hashFor({ view: 'app', screen: screenId, preview: null }),
  stepHref: (activityId, storyId, stepId) => context.hashFor({ activity: activityId, story: storyId, step: stepId }),
  appHref: (screenId) => context.hashFor({ ...viewPatch('app'), screen: screenId }),
  selectActivity: (activityId) => context.navigate({ activity: activityId, story: null, step: null }),
  selectStory: (activityId, storyId) => context.navigate({ activity: activityId, story: storyId, step: null }),
  selectApp: (screenId) => context.navigate({ screen: screenId, preview: null }),
  addStep: (storyId, name) => {
    const id = createEntityId('new-step', allStepIds(context.state));
    const outcome = context.dispatch(prototypeAction.addStep(storyId, id, name));
    if (outcome.ok) context.navigate({ story: storyId, step: id });
  },
  deleteStep: (ref) => {
    context.dispatch(prototypeAction.deleteStep(ref));
  },
  renameStep: (ref, name) => {
    context.dispatch(prototypeAction.setStepName(ref, name));
  },
  describeStep: (ref, description) => {
    context.dispatch(prototypeAction.setStepDescription(ref, description));
  },
});

export const prototypeStageIntents = (context: ViewRenderContext<PrototypeState>): PrototypeStageIntents => ({
  renditionHref: (frames, previewId) => context.hashFor({ preview: prototypeRenditionSelection(frames, previewId) }),
});
