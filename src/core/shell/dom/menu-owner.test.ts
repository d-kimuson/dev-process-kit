import { describe, expect, it } from 'vitest';

import { floatingMenuOwnerOf, type FloatingMenuOwner } from './menu-owner';

/** A shell that draws the menu in its shadow root, one shadow root above where the search starts. */
const shell = (): FloatingMenuOwner => {
  const element: FloatingMenuOwner = Object.assign(document.createElement('div'), {
    requestUpdate: () => undefined,
  });
  const menu = document.createElement('div');
  menu.className = 'dpk-floating-menu';
  element.attachShadow({ mode: 'open' }).append(menu);
  return element;
};

describe('floatingMenuOwnerOf', () => {
  it('finds the element that draws the menu above the one asked about, across shadow roots', () => {
    const owner = shell();
    const page = document.createElement('section');
    const inner = document.createElement('span');
    page.attachShadow({ mode: 'open' }).append(inner);
    owner.append(page);
    document.body.append(owner);

    expect(floatingMenuOwnerOf(inner)).toBe(owner);
    expect(floatingMenuOwnerOf(page)).toBe(owner);
    // The shell's own content is above nothing else: it is the menu's owner itself.
    expect(floatingMenuOwnerOf(owner)).toBe(owner);

    owner.remove();
  });

  it('answers null on a screen that draws no menu', () => {
    const page = document.createElement('section');
    const inner = document.createElement('span');
    page.attachShadow({ mode: 'open' }).append(inner);
    document.body.append(page);

    expect(floatingMenuOwnerOf(inner)).toBeNull();

    page.remove();
  });

  it('passes over an element that has a shadow root but no menu in it', () => {
    const owner = shell();
    const middle = document.createElement('section');
    middle.attachShadow({ mode: 'open' }).append(document.createElement('span'));
    const inner = document.createElement('span');
    middle.shadowRoot?.append(inner);
    owner.append(middle);
    document.body.append(owner);

    expect(floatingMenuOwnerOf(inner)).toBe(owner);

    owner.remove();
  });
});
