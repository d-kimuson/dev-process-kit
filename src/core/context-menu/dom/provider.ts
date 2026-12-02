import type { ActionTarget } from '../../types';
import type {
  ContextMenuAction,
  ContextMenuActions,
  ContextMenuActionProvider,
  ContextMenuGroup,
  ContextMenuProvider,
  ContextMenuRequest,
} from '../types';

import { TARGET_ATTRIBUTE } from '../../shell/reveal';
import { parseTargetRef } from '../../target';

const isProvider = (value: unknown): value is ContextMenuProvider =>
  typeof value === 'object' &&
  value !== null &&
  'getContextMenuItems' in value &&
  typeof (value as { getContextMenuItems: unknown }).getContextMenuItems === 'function';

const isActionProvider = (value: unknown): value is ContextMenuActionProvider =>
  typeof value === 'object' &&
  value !== null &&
  'contextMenuActions' in value &&
  typeof (value as { contextMenuActions: unknown }).contextMenuActions === 'object' &&
  (value as { contextMenuActions: unknown }).contextMenuActions !== null;

/** Innermost first: `composedPath()` already returns nodes in that order, so a component's own items read above its board's, which read above the page's. */
export const collectContextMenuGroups = (
  path: readonly EventTarget[],
  request: ContextMenuRequest,
): readonly ContextMenuGroup[] => {
  const groups: ContextMenuGroup[] = [];
  for (const node of path) {
    if (!isProvider(node)) continue;
    const found = node.getContextMenuItems(request);
    if (found !== null) groups.push(...found);
  }
  return groups;
};

/**
 * What the click actually landed on: the first `Element` on the composed path.
 * `path[0]` is the event target, which is not necessarily an element (a click
 * on bare text reaches no `Element`), so the first element is taken instead.
 */
export const contextMenuOrigin = (path: readonly EventTarget[]): Element | null => {
  for (const node of path) {
    if (node instanceof Element) return node;
  }
  return null;
};

/** A marked element wins over a `data-dpk-comment` button for the same target. */
export const resolveContextMenuTarget = (path: readonly EventTarget[]): ActionTarget | null => {
  for (const node of path) {
    if (!(node instanceof Element)) continue;
    const marked = node.getAttribute(TARGET_ATTRIBUTE);
    if (marked !== null && marked.trim() !== '') {
      try {
        return parseTargetRef(marked);
      } catch {
        continue;
      }
    }
    const commented = node.getAttribute('data-dpk-comment');
    if (commented !== null && commented.trim() !== '') {
      try {
        return parseTargetRef(commented);
      } catch {
        continue;
      }
    }
  }
  return null;
};

/** An element that offers no action it can run now says so through `enabled: false`; the lookup then passes it over. */
export const findContextMenuAction = <K extends keyof ContextMenuActions>(
  path: readonly EventTarget[],
  name: K,
): ContextMenuAction | null => {
  for (const node of path) {
    if (!isActionProvider(node)) continue;
    const action = node.contextMenuActions[name];
    if (action === undefined || !action.enabled) continue;
    return action;
  }
  return null;
};

export const findMarkedElement = (path: readonly EventTarget[]): Element | null => {
  for (const node of path) {
    if (node instanceof Element && (node.hasAttribute(TARGET_ATTRIBUTE) || node.hasAttribute('data-dpk-comment'))) {
      return node;
    }
  }
  return null;
};
