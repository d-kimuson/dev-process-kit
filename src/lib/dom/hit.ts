import { descendAt, frameDocument, isFrame } from './frames';

/**
 * The innermost element under a point of the viewport, reaching into what the
 * top document's hit test stops at: an open shadow root's own content and a
 * same-origin frame's page. A closed shadow root, a cross-origin frame and a
 * frame that has not loaded stay the element the browser names.
 */
export const deepestElementAt = (x: number, y: number, doc: Document = document): Element | null => {
  if (typeof doc.elementFromPoint !== 'function') return null;
  const top = doc.elementFromPoint(x, y);
  return top === null ? null : deepestWithin(top, x, y);
};

const deepestWithin = (element: Element, x: number, y: number): Element => {
  const shadow = element.shadowRoot;
  if (shadow !== null && typeof shadow.elementFromPoint === 'function') {
    const inner = shadow.elementFromPoint(x, y);
    if (inner !== null && inner !== element) return deepestWithin(inner, x, y);
  }
  if (isFrame(element) && frameDocument(element) !== null) {
    const inner = descendAt(element, x, y);
    if (inner !== element) return deepestWithin(inner, x, y);
  }
  return element;
};
