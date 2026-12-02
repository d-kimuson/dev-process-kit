/**
 * What a drawing shortens, and the full text its shortened label stands for.
 *
 * A diagram narrows a label two ways. CSS clips it in the browser — `text-overflow:
 * ellipsis` on one line, or a `-webkit-line-clamp` box that cuts after n lines —
 * and the element still holds the whole string. Or the board cuts the string
 * itself before it draws it (a chip beside a link too narrow for its label, a
 * BPMN label wrapped to two lines): nothing left in the DOM says what the text
 * was, so the board declares it on the element with `data-dpk-full-text`.
 *
 * Both kinds answer the same question here, so one tooltip can serve every
 * board: is this element's label shorter than its text, and what is the text?
 */

/** The attribute a board sets to the full text of a label it shortened before drawing it. */
export const FULL_TEXT_ATTRIBUTE = 'data-dpk-full-text';

/**
 * Where a title waits while the kit's card is up in its place. The browser's
 * own tooltip is suppressed by emptying the attribute, and a second watcher on
 * the same drawing still has to read what the drawing said — so the text is
 * kept here until the card goes and the title is put back.
 */
export const HELD_TITLE_ATTRIBUTE = 'data-dpk-held-title';

/** Bound on the walk from a pointer target up to the scope that owns it. */
const MAX_CHAIN = 64;

export type ShortenedLabel = { readonly element: Element; readonly text: string };

/** Collapsed, trimmed: what one run of drawn text reads as. */
export const cleanLabelText = (text: string): string => text.replace(/\s+/g, ' ').trim();

const nonEmpty = (text: string): string | null => (text === '' ? null : text);

/** The explanation an element carries, whether the browser is showing it or the kit is holding it back. */
export const titleTextOf = (element: Element): string => {
  const live = cleanLabelText(element.getAttribute('title') ?? '');
  if (live !== '') return live;
  return cleanLabelText(element.getAttribute(HELD_TITLE_ATTRIBUTE) ?? '');
};

/** The node a step above `node`, crossing out of a shadow root through its host. */
export const parentAlongComposition = (node: Node): Node | null => {
  const parent: Node | null = node.parentNode;
  if (parent !== null) return parent;
  return node instanceof ShadowRoot ? node.host : null;
};

/**
 * `target` and every node above it, up to `scope` (inclusive). A listener
 * outside a shadow root reads the event's path this way instead of following
 * `target` upward: the browser retargets `target` (and `relatedTarget`) to the
 * host as the event crosses the boundary, so a board would only ever see
 * itself, while `event.composedPath()` keeps the elements inside.
 */
export const compositionChain = (target: EventTarget | null, scope: Node): readonly Node[] => {
  const chain: Node[] = [];
  let node: Node | null = target instanceof Node ? target : null;
  for (let step = 0; node !== null && step < MAX_CHAIN; step += 1) {
    chain.push(node);
    if (node === scope) break;
    node = parentAlongComposition(node);
  }
  return chain;
};

const clips = (overflow: string): boolean => overflow === 'hidden' || overflow === 'clip';

/** One axis' overflow: the axis property, or the shorthand when the computed style gives no axis. */
const overflowOf = (style: CSSStyleDeclaration, axis: 'overflowX' | 'overflowY'): string =>
  style[axis] || style.overflow;

/** Whether the box keeps its text to n lines, the other half of a shortened label (`-webkit-line-clamp`). */
const clampsLines = (style: CSSStyleDeclaration): boolean => {
  const clamp = style.getPropertyValue('-webkit-line-clamp').trim();
  return clamp !== '' && clamp !== 'none';
};

/**
 * Whether the browser draws less of this element's text than the element
 * holds. Two shapes count, and both are how a drawing shortens a label: a run
 * kept to one line by `text-overflow: ellipsis`, and a box that keeps fewer
 * lines than its text has (`-webkit-line-clamp`). A box that merely clips — a
 * frame around other elements, a box with a decoration outside it — is not a
 * shortened label, however much of its content the clip hides.
 */
const clipsItsText = (element: HTMLElement): boolean => {
  const style = getComputedStyle(element);
  const sideways =
    clips(overflowOf(style, 'overflowX')) &&
    style.textOverflow === 'ellipsis' &&
    element.scrollWidth > element.clientWidth + 1;
  const downwards = clampsLines(style) && element.scrollHeight > element.clientHeight + 1;
  return sideways || downwards;
};

/**
 * The full text `element`'s label stands for, or `null` when it draws its text
 * in full. An element the board declared with {@link FULL_TEXT_ATTRIBUTE} is a
 * shortened label by that declaration; anything else is measured.
 */
export const declaredTextOf = (element: Element): string | null => {
  const declared = element.getAttribute(FULL_TEXT_ATTRIBUTE);
  return declared === null ? null : nonEmpty(cleanLabelText(declared));
};

export const shortenedTextOf = (element: Element): string | null => {
  const declared = declaredTextOf(element);
  if (declared !== null) return declared;
  if (!(element instanceof HTMLElement)) return null;
  // A box with no room to draw a line of text (the screen-reader-only pattern)
  // is hidden on purpose rather than shortened, and nothing can point at it.
  if (element.clientWidth <= 2 || element.clientHeight <= 2) return null;
  if (!clipsItsText(element)) return null;
  return nonEmpty(cleanLabelText(element.textContent ?? ''));
};

/**
 * The nearest element in an event's path, below `scope`, whose label is
 * shortened — what the reader is pointing at or has focused, in the terms the
 * tooltip needs. `path` is `event.composedPath()`: the elements the reader
 * actually reached, inside whichever shadow roots they are drawn in.
 *
 * A label a board declared wins over a measured one above or below it: the
 * declared text is the whole label, while the box that clips may be a single
 * line of it, and the reader who points at that line means the label.
 */
export const shortenedLabelAt = (path: readonly EventTarget[], scope: Node): ShortenedLabel | null => {
  let measured: ShortenedLabel | null = null;
  for (const node of path) {
    if (node === scope) break;
    if (!(node instanceof Element)) continue;
    const declared = declaredTextOf(node);
    if (declared !== null) return { element: node, text: declared };
    if (measured !== null) continue;
    const text = shortenedTextOf(node);
    if (text !== null) measured = { element: node, text };
  }
  return measured;
};

/** Bound on the descendants a focused element is searched through for a shortened label. */
const MAX_DESCENDANTS = 240;

/**
 * The shortened label a focused element stands for: its own when the element
 * holds the label, else the first one it draws inside itself — the card of a
 * node is focusable while the name it shortens is a span within it.
 */
export const shortenedLabelWithin = (element: Element): ShortenedLabel | null => {
  const own = shortenedTextOf(element);
  if (own !== null) return { element, text: own };
  const descendants = [...element.querySelectorAll('*')].slice(0, MAX_DESCENDANTS);
  const declared = descendants.find((descendant) => declaredTextOf(descendant) !== null);
  if (declared !== undefined) return { element: declared, text: declaredTextOf(declared) ?? '' };
  for (const descendant of descendants) {
    const text = shortenedTextOf(descendant);
    if (text !== null) return { element: descendant, text };
  }
  return null;
};

/**
 * The nearest element in an event's path, below `scope`, that carries a
 * `title`: the explanation the drawing already attached to what the reader
 * points at. A title is shown even when nothing about the element is shortened
 * — that is what the kit put it there for, and what the browser's own tooltip
 * would have said, in the kit's own card instead.
 */
export const titledInPath = (path: readonly EventTarget[], scope: Node): Element | null => {
  for (const node of path) {
    if (node === scope) break;
    if (node instanceof Element && titleTextOf(node) !== '') return node;
  }
  return null;
};

/**
 * The nearest element at or above `source` that carries a `title`, below
 * `scope`: the explanation the drawing already attached to what the reader
 * points at (a description, a hint), which the tooltip shows under the label
 * instead of leaving it to the browser's own tooltip.
 */
export const titledAncestorOf = (source: Element, scope: Node): Element | null => {
  for (const node of compositionChain(source, scope)) {
    if (node === scope) break;
    if (node instanceof Element && titleTextOf(node) !== '') return node;
  }
  return null;
};
