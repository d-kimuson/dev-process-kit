import type { ViewDefinition, ActionTarget } from '../../types';
import type { ContextMenuMessages } from '../messages';
import type { ContextMenuAction, ContextMenuGroup, ContextMenuItem } from '../types';
import type { ContextMenuSelection } from './selection';

import { copyText } from '../../../lib/dom/clipboard';
import { pageScopedTarget } from '../../page/dom/host';
import { targetRef } from '../../target';

export type CommonActionsHost = {
  readonly definition: ViewDefinition<unknown>;
  readonly requestComment: (target: string | ActionTarget, options?: { readonly quote?: string }) => void;
};

export type CommonActionsParams = {
  readonly host: CommonActionsHost;
  readonly state: unknown;
  readonly target: ActionTarget | null;
  readonly targetElement: Element | null;
  readonly resetView: ContextMenuAction | null;
  /** The rename the element under the pointer offers, or `null`. */
  readonly renamePage: ContextMenuAction | null;
  /** The words the reader selected under the pointer, and the target that contains them. */
  readonly selection?: ContextMenuSelection | null;
  /**
   * Whether a component or template under the pointer already offers its own
   * "Review comment" for this target (the kit's `review-comment` group): that
   * one carries the selection too, so this group does not repeat it.
   */
  readonly reviewCommentOffered?: boolean;
  readonly messages: ContextMenuMessages;
};

/** `null` when there is nothing this group can offer (nothing marked, no reset-able view under the pointer). */
export const buildCommonContextMenuGroup = (params: CommonActionsParams): ContextMenuGroup | null => {
  const { host, state, target, targetElement, resetView, renamePage, messages } = params;
  const selection = params.selection ?? null;
  const entries: ContextMenuItem[] = [];

  // The words the reader marked: a comment on them, on the nearest target that
  // contains them (the page when there is none). A component or template that
  // offers its own "Review comment" for that target carries the same quote, so
  // the menu keeps one entry rather than two with the same label.
  if (selection !== null && params.reviewCommentOffered !== true) {
    const ref =
      selection.target === null ? targetRef({ type: 'page', id: host.definition.name }) : targetRef(selection.target);
    entries.push({
      kind: 'item',
      id: 'review-comment-selection',
      label: messages.reviewComment,
      run: () => host.requestComment(ref, { quote: selection.quote }),
    });
  }

  // A target inside a page of an app is stored, and asked about, with its page
  // (`section:goals@design-doc`): the app answers for its pages' targets by that
  // qualifier alone.
  const scoped = target === null ? null : pageScopedTarget(target, targetElement);
  const ref = scoped === null ? null : targetRef(scoped);

  const text = targetElement?.textContent?.trim() ?? '';
  if (target !== null && text !== '') {
    entries.push({
      kind: 'item',
      id: 'copy-text',
      label: messages.copyText,
      run: () => void copyText(text),
    });
  }

  // One item per action: a component under the pointer that already offers its
  // own "Review comment" for this target carries the quote too, so this group
  // does not repeat it (the same reason the selection entry above defers).
  if (
    scoped !== null &&
    ref !== null &&
    params.reviewCommentOffered !== true &&
    host.definition.hasTarget(state, scoped)
  ) {
    entries.push({
      kind: 'item',
      id: 'feedback',
      label: messages.feedback,
      run: () => {
        if (selection === null) host.requestComment(ref);
        else host.requestComment(ref, { quote: selection.quote });
      },
    });
  }

  // The element under the pointer turns into its editable form: the reader
  // renames the page on its own row, then the row is a link again.
  if (renamePage !== null) {
    entries.push({
      kind: 'item',
      id: 'rename',
      label: messages.renamePage,
      run: () => renamePage.run(),
    });
  }

  if (resetView !== null) {
    entries.push({
      kind: 'item',
      id: 'reset-view',
      label: messages.resetView,
      run: () => resetView.run(),
    });
  }
  if (entries.length === 0) return null;
  return { id: 'common', entries };
};
