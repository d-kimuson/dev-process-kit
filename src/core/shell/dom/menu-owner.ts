/**
 * Which element draws the screen's floating menu. The menu belongs to the shell
 * — the `<dpk-app>`, or the view or page that is the whole screen — while the
 * side panel that has to keep clear of it is drawn further in, sometimes inside
 * a page of an app. This module is how the inner element finds the shell: it
 * walks out through the shadow roots, the same way a board finds its page.
 */
import { composedParent } from '../../../lib/dom/deep';

/** The kit's own menu: one fixed element per screen, in the shell's shadow root. */
const MENU_SELECTOR = '.dpk-floating-menu';

export type FloatingMenuOwner = HTMLElement & { requestUpdate(): void };

const isMenuOwner = (node: Node): node is FloatingMenuOwner => {
  if (!(node instanceof HTMLElement) || !('requestUpdate' in node) || typeof node.requestUpdate !== 'function') {
    return false;
  }
  return (node.shadowRoot?.querySelector(MENU_SELECTOR) ?? null) !== null;
};

/** The element that draws the menu this one sits under, or `null` where the screen has none. */
export const floatingMenuOwnerOf = (element: Element): FloatingMenuOwner | null => {
  for (let node: Node | null = element; node !== null; node = composedParent(node)) {
    if (isMenuOwner(node)) return node;
  }
  return null;
};
