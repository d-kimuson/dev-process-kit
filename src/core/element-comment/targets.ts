import type { CoreMessages } from '../messages';
import type { ViewDefinition } from '../types';

import { COMMENT_ACTION } from '../action';
import { layerDefinition } from '../definition-layer';
import { NODE_TARGET_TYPE, nodeTargetLabel } from './target';

/**
 * Extends a template with the one comment target the core adds to every page:
 * an element of the content, named by its locator. The template knows nothing
 * about it — the element lives in the author's markup, not in the template's
 * meaning model — so a node target is always applicable and is described by
 * the locator itself. Old drafts without one are untouched.
 */
export const withNodeTargets = <S>(definition: ViewDefinition<S>, messages: CoreMessages): ViewDefinition<S> =>
  layerDefinition(definition, {
    hasTarget: (state, target) => (target.type === NODE_TARGET_TYPE ? true : definition.hasTarget(state, target)),
    describe: (action, state, base) => {
      const description = definition.describe(action, state, base);
      if (action.type !== COMMENT_ACTION || action.target.type !== NODE_TARGET_TYPE) return description;
      return { ...description, targetLabel: nodeTargetLabel(action.target, messages) };
    },
  });
