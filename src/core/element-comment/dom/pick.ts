import type { ActionTarget } from '../../types';

import { composedParent } from '../../../lib/dom/deep';
import { parseTargetRef } from '../../target';

/**
 * Marks what the element comment mode may pick: the page's content
 * (`content`), and the kit's own chrome (`chrome`), which a click must pass
 * through untouched. The nearest mark decides, so a page column inside the
 * content region (the app's list of pages) stays chrome, and so does a page's
 * own review panel, which the app draws over its page area.
 */
export const PICK_ATTRIBUTE = 'data-dpk-pick';

export type PickRegion = 'content' | 'chrome';

/** One element's own mark, before its ancestors are read. */
const markOf = (element: Element): PickRegion | null => {
  const mark = element.getAttribute(PICK_ATTRIBUTE);
  return mark === 'content' || mark === 'chrome' ? mark : null;
};

/** The region `element` belongs to, from the nearest mark on its composed ancestry. */
export const pickRegionOf = (element: Element): PickRegion | null => {
  let node: Node | null = element;
  while (node !== null) {
    if (node instanceof Element) {
      const mark = markOf(node);
      if (mark !== null) return mark;
    }
    node = composedParent(node);
  }
  return null;
};

/**
 * The region a pointer event lands in, from the nearest mark along the event's
 * own composed path — the nodes the browser really sent the event through.
 * `document.elementFromPoint` retargets everything inside a shadow root to the
 * host the listener sits under, which is not enough to tell a page's content
 * from the chrome the app draws over it; the event's path names both.
 */
export const pickRegionIn = (path: readonly EventTarget[]): PickRegion | null => {
  for (const node of path) {
    if (!(node instanceof Element)) continue;
    const mark = markOf(node);
    if (mark !== null) return mark;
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

/**
 * The element a pointer event is over, or `null` when that is the kit's own
 * chrome: the event's path names the element under the pointer and every
 * ancestor it passes through, so one region rule serves a hover and a click.
 */
export const pickableTargetOf = (event: Event): Element | null => {
  const path = event.composedPath();
  if (pickRegionIn(path) !== 'content') return null;
  return path.find((node): node is Element => node instanceof Element) ?? null;
};
