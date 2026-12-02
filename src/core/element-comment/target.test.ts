// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { pickedElement } from './target';

const elementOf = (markup: string): Element => {
  const parsed = new DOMParser().parseFromString(markup, 'text/html');
  const found = parsed.body.firstElementChild;
  if (found === null) throw new Error('no element in the markup');
  return document.adoptNode(found);
};

describe('pickedElement', () => {
  it('keeps the words the element reads as and its tag', () => {
    expect(pickedElement(elementOf('<p>\n  Pay   now\n</p>'))).toEqual({ tag: 'p', quote: 'Pay now' });
    expect(pickedElement(elementOf('<button aria-label="Close"><svg></svg></button>'))).toEqual({
      tag: 'button',
      quote: 'Close',
    });
  });

  it('reads an image’s alt, and names an element that says nothing by its tag alone', () => {
    expect(pickedElement(elementOf('<img alt="Logo" src="x.png">'))).toEqual({ tag: 'img', quote: 'Logo' });
    expect(pickedElement(elementOf('<svg><path></path></svg>'))).toEqual({ tag: 'svg' });
  });

  it('shortens long words the same way the composer’s label does', () => {
    const picked = pickedElement(elementOf(`<li>${'long '.repeat(20)}</li>`));
    expect(Array.from(picked.quote ?? '')).toHaveLength(41);
    expect(picked.quote?.endsWith('…')).toBe(true);
  });
});
