import type { ActionTarget } from '../types';

import { isPickable, nearestCommentTarget } from '../element-comment/pick';
import { pageAround } from '../page/host';
import { resolvePageTarget } from '../page/page-target';

/** What the reader had selected when the menu opened: its words, and the target that contains them. */
export type ContextMenuSelection = {
  readonly quote: string;
  /** The nearest kit comment target containing the selection; `null` when there is none. */
  readonly target: ActionTarget | null;
};

const LIMIT = 500;

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * The target as the page that holds it names it: a target inside a page of an
 * app is stored with its page (`section:summary@design-doc`), the same way the
 * review panel's own targets are.
 */
const scopedTarget = (element: Element): ActionTarget | null => {
  const target = nearestCommentTarget(element);
  const page = pageAround(element);
  if (target === null || page === null || page.name === null || page.host === null) return target;
  return resolvePageTarget(target, page.name, page.host.pageNames());
};

const elementOf = (node: Node): Element | null => {
  if (node instanceof Element) return node;
  return node.parentElement;
};

/**
 * The selection the right-click landed in, if any: the reader selected text on
 * the page and the pointer is inside the selected lines. Text being edited in
 * an input, a textarea or a `contenteditable` region keeps the browser's own
 * menu, so it never becomes a quote.
 */
export const selectionAt = (x: number, y: number): ContextMenuSelection | null => {
  if (typeof window.getSelection !== 'function') return null;
  const selection = window.getSelection();
  if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const origin = elementOf(selection.anchorNode ?? range.startContainer);
  if (origin === null || !isPickable(origin)) return null;
  // The range's own text, not the selection's: a selection inside a shadow
  // root is empty as the document's selection, while its range still reads.
  const quote = collapse(range.toString());
  if (quote === '') return null;
  if (!insideSelection(range, x, y)) return null;
  return { quote: quote.length > LIMIT ? `${quote.slice(0, LIMIT)}…` : quote, target: scopedTarget(origin) };
};

/** Whether the point falls on one of the selection's line boxes (or the box around them all). */
const insideSelection = (range: Range, x: number, y: number): boolean => {
  const hit = (rect: DOMRect): boolean => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  if ([...range.getClientRects()].some(hit)) return true;
  return hit(range.getBoundingClientRect());
};
