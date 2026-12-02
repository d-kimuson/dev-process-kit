import { frameDocument, hostFrame } from '../../../lib/dom/frames';
import { findWithin, isDocumentNode, locateElement, type LocatorRoot } from '../../../lib/dom/locator';
import { nodeTargetId, type NodeTarget } from '../target';

/** Where a selector chain crosses into another tree: a shadow root, or a same-origin frame's page. */
const TREE_SEPARATOR = ' >>> ';

const isShadowRoot = (node: Node): node is ShadowRoot =>
  node.nodeType === Node.DOCUMENT_FRAGMENT_NODE && 'host' in node;

/** The document or shadow root `node` sits in. */
const treeRootOf = (node: Element): LocatorRoot => {
  const root = node.getRootNode();
  if (isShadowRoot(root)) return root;
  return isDocumentNode(root) ? root : node.ownerDocument;
};

/** The nearest element the chain climbs to: the picked element itself, or an ancestor with an id. */
const nearestId = (element: Element, root: LocatorRoot): Element | null => {
  let node: Element | null = element;
  while (node !== null && node !== root) {
    const id = node.getAttribute('id');
    if (id !== null && id.trim() !== '') return node;
    node = node.parentNode === root ? null : node.parentElement;
  }
  return null;
};

/** How a chain leaves a tree: through the shadow host, or through the frame element showing the page. */
const stepOut = (root: LocatorRoot): Element | null => {
  if (isShadowRoot(root)) return root.host;
  return isDocumentNode(root) ? hostFrame(root) : null;
};

const escapeId = (id: string): string =>
  typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id;

/**
 * Names an element by what an agent can find in the HTML: an id when the
 * element (or the nearest ancestor) has one, else a structural path, joined
 * across the shadow roots and frames the element sits in, with what the
 * element said.
 */
export const locateNode = (element: Element): NodeTarget => {
  // One selector per tree the element sits in, outermost last.
  const chains: string[] = [];
  let node: Element | null = element;
  let root = treeRootOf(element);
  let text = locateElement(element, root).text;
  for (;;) {
    if (node === null) break;
    const anchor = nearestId(node, root);
    if (anchor !== null) {
      const id = `#${escapeId(anchor.getAttribute('id') ?? '')}`;
      // The chain below an id is a descendant search from it, not a child chain: the
      // shortest unique chain may start below the id's own children.
      chains.unshift(anchor === node ? id : `${id} ${locateElement(node, anchor).selector}`);
      break;
    }
    const location = locateElement(node, root);
    text = text ?? location.text;
    chains.unshift(location.selector);
    const out = stepOut(root);
    if (out === null) break;
    node = out;
    root = treeRootOf(out);
  }
  return { selector: chains.join(TREE_SEPARATOR), ...(text === undefined ? {} : { text }) };
};

/** The id a node target names, ready to store in a draft action. */
export const nodeTargetOf = (element: Element): { readonly type: string; readonly id: string } => ({
  type: 'node',
  id: nodeTargetId(locateNode(element)),
});

/** An id names one element in the page, wherever in an open shadow tree or frame it sits. */
const findById = (root: ParentNode, id: string): Element | null => {
  for (const element of root.querySelectorAll('[id]')) {
    if (element.getAttribute('id') === id) return element;
  }
  for (const element of root.querySelectorAll('*')) {
    const found = element.shadowRoot === null ? null : findById(element.shadowRoot, id);
    if (found !== null) return found;
    const doc = frameDocument(element);
    const inner = doc === null ? null : findById(doc.body ?? doc.documentElement, id);
    if (inner !== null) return inner;
  }
  return null;
};

/** Where a chain continues once it has named an element: its shadow root, or the page a frame shows. */
const scopeBelow = (element: Element): LocatorRoot | null => {
  if (element.shadowRoot !== null) return element.shadowRoot;
  const doc = frameDocument(element);
  return doc === null ? null : (doc.body ?? doc.documentElement);
};

/** A step that is nothing but an id: an id is searched for through the shadow trees, a selector is not. */
const ID_STEP = /^#([^\s>]+)$/;

const firstStep = (root: ParentNode, step: string): Element | null => {
  const id = ID_STEP.exec(step);
  return id?.[1] === undefined ? findWithin(root, step) : findById(root, id[1]);
};

/**
 * The element a node target names today, or `null` once the page no longer has
 * it: the agent's rewrite may have moved it, and the chain is the only way back.
 */
export const findNode = (root: ParentNode, selector: string): Element | null => {
  const [head = '', ...rest] = selector.split(TREE_SEPARATOR);
  let found = firstStep(root, head.trim());
  for (const step of rest) {
    if (found === null) return null;
    const scope = scopeBelow(found);
    if (scope === null) return null;
    found = findWithin(scope, step.trim());
  }
  return found;
};

/** The element a node target id names today, text suffix and all. */
export const findNodeTarget = (root: ParentNode, id: string): Element | null => {
  const quoted = / "([^"]*)"$/.exec(id);
  return findNode(root, quoted === null ? id : id.slice(0, quoted.index));
};
