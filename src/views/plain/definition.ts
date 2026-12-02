import type { Locale } from '../../core/i18n';
import type { ActionTarget, ViewDefinition } from '../../core/types';

import { plainMessages } from './messages';
import { emptyPlainBase, findSection, parsePlainBase, type PlainState } from './model';
import {
  describePlainAction,
  plainCommentTargets,
  plainTitle,
  resolvePlainNavigation,
  serializePlainAction,
} from './present';

export const plainHasTarget = (state: PlainState, target: ActionTarget): boolean => {
  switch (target.type) {
    case 'section':
      return findSection(state, target.id) !== undefined;
    case 'page':
      return true;
    default:
      return false;
  }
};

/** No actions: the page is the author's markup, so a reader only leaves comments. */
export const plainDefinitionFor = (locale: Locale): ViewDefinition<PlainState> => {
  const m = plainMessages(locale);
  return {
    kind: 'view',
    name: 'plain',
    label: 'Plain',
    // No markup of its own: an added page would have nothing to show.
    addable: false,
    parseBase: parsePlainBase,
    emptyBase: emptyPlainBase,
    actions: {},
    apply: () => null,
    hasTarget: plainHasTarget,
    describe: (action, state) => describePlainAction(m, action, state),
    serialize: serializePlainAction,
    resolveNavigation: resolvePlainNavigation,
    commentTargets: (state) => plainCommentTargets(m, state),
    title: plainTitle,
  };
};
