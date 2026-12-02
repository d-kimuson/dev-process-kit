import { boxInDocument, type Box } from './frames';

/** Where a mark's coordinates start: the viewport, or a scrolling canvas's content box. */
export type OverlayOrigin = { readonly left: number; readonly top: number };

const boxOf = (element: Element | null): Box | null => (element === null ? null : boxInDocument(element, document));

/**
 * Draws `box` over `element` in `origin`'s coordinates, keeping the element's
 * own size; hidden while there is no element (or it is out of reach).
 */
export const placeBoxOver = (box: HTMLElement, element: Element | null, origin: OverlayOrigin): void => {
  const rect = boxOf(element);
  if (rect === null) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.style.left = `${rect.left - origin.left}px`;
  box.style.top = `${rect.top - origin.top}px`;
  box.style.width = `${rect.width}px`;
  box.style.height = `${rect.height}px`;
};

/**
 * Puts a small mark on a corner of `element` (`left` for a badge, `right` for
 * a pin), in `origin`'s coordinates. A mark whose element is gone, or drawn
 * with no size at all, stays hidden.
 */
export const placeMarkOver = (
  mark: HTMLElement,
  element: Element | null,
  origin: OverlayOrigin,
  corner: 'left' | 'right',
): void => {
  const rect = boxOf(element);
  if (rect === null || (rect.width === 0 && rect.height === 0)) {
    mark.hidden = true;
    return;
  }
  mark.hidden = false;
  mark.style.left = `${(corner === 'left' ? rect.left : rect.left + rect.width) - origin.left}px`;
  mark.style.top = `${rect.top - origin.top}px`;
};
