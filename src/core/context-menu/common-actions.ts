/**
 * The context menu's one group that needs no per-component or per-template
 * code at all: it reads the target already resolved from the DOM
 * (`data-dpk-target` / `data-dpk-comment`, see `./provider.ts`) against
 * surface the template already exposes — `ViewDefinition.hasTarget`
 * and `ViewElement`'s own public `requestComment` — so "copy text",
 * "give feedback" and so on map to behaviour that already exists, rather
 * than inventing new review semantics.
 */
import type { ViewDefinition, ActionTarget } from '../types';
import type { ContextMenuMessages } from './messages';
import type { ContextMenuSelection } from './selection';
import type { ContextMenuGroup, ContextMenuItem } from './types';

import { copyText } from '../../lib/dom/clipboard';
import { pageScopedTarget } from '../page/host';
import { targetRef } from '../target';

/** What `buildCommonContextMenuGroup` needs from the host element — `ViewElement`'s public surface. */
export type CommonActionsHost = {
  readonly definition: ViewDefinition<unknown>;
  readonly requestComment: (target: string | ActionTarget, options?: { readonly quote?: string }) => void;
};

export type CommonActionsParams = {
  readonly host: CommonActionsHost;
  readonly state: unknown;
  /** The resolved target under the pointer, from `resolveContextMenuTarget`. */
  readonly target: ActionTarget | null;
  /** The element that carries that target (for its `textContent`), if any. */
  readonly targetElement: Element | null;
  /** The nearest element along the path with a callable `resetView()`, if any. */
  readonly resetViewElement: (Element & { resetView(): void }) | null;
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
  const { host, state, target, targetElement, resetViewElement, messages } = params;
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

  if (resetViewElement !== null) {
    entries.push({
      kind: 'item',
      id: 'reset-view',
      label: messages.resetView,
      run: () => resetViewElement.resetView(),
    });
  }

  if (entries.length === 0) return null;
  return { id: 'common', entries };
};
