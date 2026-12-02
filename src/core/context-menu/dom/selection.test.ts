// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { appendMarkup } from '../../testing/markup';
import { selectionAt } from './selection';

const page = (markup: string): void => {
  document.body.replaceChildren();
  appendMarkup(document.body, markup);
};

const select = (node: Node, start: number, end: number): void => {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  const selection = window.getSelection();
  if (selection === null) throw new Error('no selection');
  selection.removeAllRanges();
  selection.addRange(range);
};

/** The selected line, as the browser would measure it. */
const lineAt = (left: number, top: number, width: number, height: number): void => {
  const rect = new DOMRect(left, top, width, height);
  vi.spyOn(Range.prototype, 'getClientRects').mockReturnValue([rect] as unknown as DOMRectList);
  vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue(rect);
};

afterEach(() => {
  window.getSelection()?.removeAllRanges();
});

describe('selectionAt', () => {
  it('reads the selected words and the comment target that contains them', () => {
    page(`<div data-dpk-pick="content"><section data-dpk-target="section:terms">
      <p id="words">Pay now, not later</p></section></div>`);
    const text = document.querySelector('#words')!.firstChild!;
    select(text, 0, 7);
    lineAt(100, 100, 80, 20);
    expect(selectionAt(120, 110)).toEqual({ quote: 'Pay now', target: { type: 'section', id: 'terms' } });
  });

  it('answers the page (no target) when no marked element contains the selection', () => {
    page('<div data-dpk-pick="content"><p id="words">Pay now</p></div>');
    select(document.querySelector('#words')!.firstChild!, 0, 3);
    lineAt(10, 10, 40, 16);
    expect(selectionAt(20, 12)).toEqual({ quote: 'Pay', target: null });
  });

  it('ignores a collapsed selection, a point outside it, and a selection in the kit chrome', () => {
    page('<div data-dpk-pick="content"><p id="words">Pay now</p></div>');
    const text = document.querySelector('#words')!.firstChild!;
    lineAt(10, 10, 40, 16);
    expect(selectionAt(20, 12)).toBeNull();
    select(text, 0, 0);
    expect(selectionAt(20, 12)).toBeNull();
    select(text, 0, 7);
    expect(selectionAt(400, 400)).toBeNull();
    page(`<div data-dpk-pick="content"><p>Body</p></div>
      <div data-dpk-pick="chrome"><p id="panel">Review words</p></div>`);
    select(document.querySelector('#panel')!.firstChild!, 0, 6);
    expect(selectionAt(20, 12)).toBeNull();
  });

  it('collapses the whitespace of a multi-line selection, and shortens a long one', () => {
    page('<div data-dpk-pick="content"><p id="words">Pay\n   now</p></div>');
    select(document.querySelector('#words')!.firstChild!, 0, 10);
    lineAt(10, 10, 40, 16);
    expect(selectionAt(20, 12)?.quote).toBe('Pay now');

    page(`<div data-dpk-pick="content"><p id="long">${'word '.repeat(200)}</p></div>`);
    select(document.querySelector('#long')!.firstChild!, 0, 1000);
    expect(selectionAt(20, 12)?.quote.endsWith('…')).toBe(true);
  });
});
