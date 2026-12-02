import type { ViewDefinition, ActionTarget } from '../types';
import type { ContextMenuMessages } from './messages';
import type { ContextMenuGroup, ContextMenuItem } from './types';

import { copyText } from '../../lib/dom/clipboard';
import { targetRef } from '../target';

export type CommonActionsHost = {
  readonly definition: ViewDefinition<unknown>;
  readonly requestComment: (target: string | ActionTarget) => void;
};

export type CommonActionsParams = {
  readonly host: CommonActionsHost;
  readonly state: unknown;
  readonly target: ActionTarget | null;
  readonly targetElement: Element | null;
  readonly resetViewElement: (Element & { resetView(): void }) | null;
  readonly messages: ContextMenuMessages;
};

/** `null` when there is nothing this group can offer (nothing marked, no reset-able view under the pointer). */
export const buildCommonContextMenuGroup = (params: CommonActionsParams): ContextMenuGroup | null => {
  const { host, state, target, targetElement, resetViewElement, messages } = params;
  const entries: ContextMenuItem[] = [];

  const text = targetElement?.textContent?.trim() ?? '';
  if (target !== null && text !== '') {
    entries.push({
      kind: 'item',
      id: 'copy-text',
      label: messages.copyText,
      run: () => void copyText(text),
    });
  }

  if (target !== null && host.definition.hasTarget(state, target)) {
    entries.push({
      kind: 'item',
      id: 'feedback',
      label: messages.feedback,
      run: () => host.requestComment(targetRef(target)),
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
