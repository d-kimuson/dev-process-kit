/**
 * Test-only DOM builders. Tests describe the markup they need as a string, so
 * they parse it into nodes instead of assigning it to a live element's
 * `innerHTML` — the same shape, without the page ever writing a string it did
 * not author.
 */

/** The nodes of an HTML string, ready to append to the page or a shadow root. */
export const nodesOf = (markup: string): DocumentFragment => {
  const parsed = new DOMParser().parseFromString(`<body>${markup}</body>`, 'text/html');
  const fragment = document.createDocumentFragment();
  fragment.append(...Array.from(parsed.body.childNodes));
  return fragment;
};

/** Appends the markup to `parent` and returns it. */
export const appendMarkup = <T extends ParentNode>(parent: T, markup: string): T => {
  parent.append(nodesOf(markup));
  return parent;
};
