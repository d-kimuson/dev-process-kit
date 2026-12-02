import { isDocumentNode } from './locator';

/**
 * Queries that cross open shadow roots, for finding an element a component
 * rendered somewhere below a host without knowing how it is nested.
 */

/** Every element matching `selector` in `root` and in each open shadow root below it, in tree order. */
export const queryAllDeep = (root: ParentNode, selector: string): Element[] => {
  const found: Element[] = [];
  const visit = (scope: ParentNode): void => {
    for (const element of scope.querySelectorAll('*')) {
      if (element.matches(selector)) found.push(element);
      if (element.shadowRoot) visit(element.shadowRoot);
    }
  };
  visit(root);
  // A host's own light DOM comes before what its shadow root renders.
  if (root instanceof Element && root.shadowRoot) visit(root.shadowRoot);
  return found;
};

/** `element`'s ancestors through shadow hosts, nearest first, stopping before `stop`. */
export const composedAncestors = (element: Element, stop: Element): Element[] => {
  const ancestors: Element[] = [];
  let node: Node | null = element;
  while (node) {
    const next: Node | null = composedParent(node);
    node = next;
    if (!(node instanceof Element) || node === stop) break;
    ancestors.push(node);
  }
  return ancestors;
};

/**
 * The node that holds `node` in the rendered page: the slot it was assigned
 * to, the host of the shadow root it sits in, or the frame element a document
 * was loaded into. `null` at the top document.
 */
export const composedParent = (node: Node): Node | null => {
  // A slotted node is drawn inside its slot, though its parent is still the host.
  const slot = node instanceof Element ? node.assignedSlot : null;
  if (slot) return slot;
  const parent = node.parentNode;
  if (parent === null) return null;
  if (parent.nodeType === Node.DOCUMENT_FRAGMENT_NODE && 'host' in parent) {
    const host: unknown = parent.host;
    return host instanceof Node ? host : null;
  }
  if (isDocumentNode(parent)) {
    try {
      // A frame's own document is of another realm, so the frame is checked as a node, not by type.
      const frame = parent.defaultView?.frameElement ?? null;
      return frame instanceof Node ? frame : null;
    } catch {
      return null;
    }
  }
  return parent;
};
