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

export const composedAncestors = (element: Element, stop: Element): Element[] => {
  const ancestors: Element[] = [];
  let node: Node | null = element;
  while (node) {
    const next: Node | null = node instanceof Element && node.assignedSlot ? node.assignedSlot : node.parentNode;
    node = next instanceof ShadowRoot ? next.host : next;
    if (!(node instanceof Element) || node === stop) break;
    ancestors.push(node);
  }
  return ancestors;
};
