/**
 * The anchor a click follows as navigation.
 *
 * A content draws its navigation as `<a href=${hashFor(patch)}>`: the href is a
 * whole navigation (`#tab=list`), which moves the reader only where the URL is
 * read back. This module finds such a link in a click, so a root that keeps the
 * URL out of it (`hash="off"`) can move instead.
 */

/** A click the reader meant as navigation: the left button, no modifier, not handled yet. */
const isPlainClick = (event: MouseEvent): boolean =>
  !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/** `#tab=list` is a navigation; `#heading` is an anchor in this page, and `other.html` leaves it. */
const isNavigationHref = (link: HTMLAnchorElement): boolean => {
  if (link.hasAttribute('target') || link.hasAttribute('download')) return false;
  const href = link.getAttribute('href') ?? '';
  return href.startsWith('#') && href.includes('=');
};

/**
 * The navigation link the click is on, or `null` when it is not one. The
 * innermost anchor decides: the reader clicked that link, whatever holds it.
 */
export const navigationLinkOf = (event: Event): HTMLAnchorElement | null => {
  if (!(event instanceof MouseEvent) || !isPlainClick(event)) return null;
  for (const node of event.composedPath()) {
    if (node instanceof HTMLAnchorElement) return isNavigationHref(node) ? node : null;
  }
  return null;
};
