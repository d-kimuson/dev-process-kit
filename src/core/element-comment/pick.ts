import type { ActionTarget } from '../types';

import { composedParent } from '../../lib/dom/deep';
import { deepestElementAt } from '../../lib/dom/hit';
import { parseTargetRef } from '../target';

/**
 * Marks what the element comment mode may pick: the page's content
 * (`content`), and the kit's own chrome (`chrome`), which a click must pass
 * through untouched. The nearest mark decides, so a page column inside the
 * content region (the app's list of pages) stays chrome.
 */
export const PICK_ATTRIBUTE = 'data-dpk-pick';

export type PickRegion = 'content' | 'chrome';

/** The region `element` belongs to, from the nearest mark on its composed ancestry. */
export const pickRegionOf = (element: Element): PickRegion | null => {
  let node: Node | null = element;
  while (node !== null) {
    if (node instanceof Element) {
      const mark = node.getAttribute(PICK_ATTRIBUTE);
      if (mark === 'content' || mark === 'chrome') return mark;
    }
    node = composedParent(node);
  }
  return null;
};

export const isPickable = (element: Element): boolean => pickRegionOf(element) === 'content';

/**
 * The nearest kit comment target along the element's composed ancestry: the
 * target the element's own "Review comment" would use, which a comment on the
 * element then takes instead of a locator of its own.
 */
export const nearestCommentTarget = (element: Element): ActionTarget | null => {
  let node: Node | null = element;
  while (node !== null) {
    if (node instanceof Element) {
      // The kit's own chrome is never a comment target, even when it carries one.
      if (pickRegionOf(node) === 'chrome') return null;
      for (const attribute of ['data-dpk-target', 'data-dpk-comment']) {
        const ref = node.getAttribute(attribute)?.trim() ?? '';
        if (ref === '') continue;
        try {
          return parseTargetRef(ref);
        } catch {
          continue;
        }
      }
    }
    node = composedParent(node);
  }
  return null;
};

/** The pickable element under a point of the viewport, or `null` over the kit's own chrome. */
export const pickableAt = (x: number, y: number): Element | null => {
  const hit = deepestElementAt(x, y);
  return hit !== null && isPickable(hit) ? hit : null;
};
