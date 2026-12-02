// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';

import { appendMarkup } from '../../testing/markup';
import { PICK_ATTRIBUTE, isPickable, nearestCommentTarget, pickRegionIn, pickRegionOf, pickableTargetOf } from './pick';

const host = (markup: string, shadow?: string): HTMLElement => {
  const element = appendMarkup(document.createElement('div'), markup);
  if (shadow !== undefined) appendMarkup(element.attachShadow({ mode: 'open' }), shadow);
  document.body.append(element);
  return element;
};

describe('pickRegionOf', () => {
  it('reads the nearest mark on the composed ancestry, so a page column inside content stays chrome', () => {
    // Slotted content reaches its slot through `assignedSlot`, which happy-dom does not
    // implement: the walk is pinned here on nodes inside the trees, and the slotted
    // case is checked in a real browser (see the QA notes on the change).
    const shell = host(
      '',
      `<div class="main" ${PICK_ATTRIBUTE}="content">
         <div class="column" ${PICK_ATTRIBUTE}="chrome"><span id="tab">Tab</span></div>
         <div class="pages"><div id="page">Page</div></div>
       </div>`,
    );
    const tab = shell.shadowRoot!.querySelector('#tab')!;
    const page = shell.shadowRoot!.querySelector('#page')!;
    expect(pickRegionOf(tab)).toBe('chrome');
    expect(pickRegionOf(page)).toBe('content');
    expect(isPickable(tab)).toBe(false);
    expect(isPickable(page)).toBe(true);
  });

  it('marks nothing outside the page content: the kit chrome is not pickable', () => {
    const outside = host('<button id="menu">Menu</button>', `<div class="rail"><slot></slot></div>`);
    expect(pickRegionOf(outside.querySelector('#menu')!)).toBeNull();
    expect(isPickable(outside.querySelector('#menu')!)).toBe(false);
  });
});

describe('nearestCommentTarget', () => {
  it('finds the nearest marked target, preferring a target over a comment button', () => {
    const element = host(
      '<div data-dpk-target="section:terms"><p data-dpk-comment="element:doc/note"><b>Words</b></p></div>',
      `<div ${PICK_ATTRIBUTE}="content"><slot></slot></div>`,
    );
    expect(nearestCommentTarget(element.querySelector('b')!)).toEqual({ type: 'element', id: 'doc/note' });
    expect(nearestCommentTarget(element.querySelector('p')!)).toEqual({ type: 'element', id: 'doc/note' });
  });

  it('stops at the kit chrome, so a target inside it is not offered for a pick', () => {
    const shell = host(
      '<div data-dpk-target="section:terms"><b>Words</b></div>',
      `<div ${PICK_ATTRIBUTE}="content"><slot></slot></div>
       <div class="panel" ${PICK_ATTRIBUTE}="chrome" data-dpk-target="panel:review"></div>`,
    );
    expect(nearestCommentTarget(shell.querySelector('b')!)).toEqual({ type: 'section', id: 'terms' });
    expect(nearestCommentTarget(shell.shadowRoot!.querySelector('.panel')!)).toBeNull();
  });
});

describe('the region of a pointer event', () => {
  const pathOf = (element: Element): EventTarget[] => {
    const path: EventTarget[] = [];
    let node: Node | null = element;
    while (node !== null) {
      path.push(node);
      node = node.parentNode;
    }
    return path;
  };

  it('takes the nearest mark along the event path, so chrome drawn over the page area is not picked', () => {
    // The app draws its page's review panel inside the page area; the panel's own
    // chrome mark is nearer than the content the area belongs to.
    const shell = host(
      '',
      `<div class="pages" ${PICK_ATTRIBUTE}="content">
         <div class="panel" ${PICK_ATTRIBUTE}="chrome"><button id="jump">Jump</button></div>
         <p id="body">Body</p>
       </div>`,
    );
    const jump = shell.shadowRoot!.querySelector('#jump')!;
    const body = shell.shadowRoot!.querySelector('#body')!;
    expect(pickRegionIn(pathOf(jump))).toBe('chrome');
    expect(pickRegionIn(pathOf(body))).toBe('content');
    expect(pickRegionIn([])).toBeNull();
  });

  it('names the element the reader is on, not the host the event is retargeted to', () => {
    const shell = host('', `<div ${PICK_ATTRIBUTE}="content"><button id="save">Save</button></div>`);
    const save = shell.shadowRoot!.querySelector('#save')!;
    let picked: Element | null = null;
    const capture = (event: Event): void => {
      picked = pickableTargetOf(event);
    };
    window.addEventListener('click', capture, { capture: true, once: true });
    save.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    expect(picked).toBe(save);
  });

  it('is null over the chrome, and over anything the kit does not mark as content', () => {
    const shell = host('<button id="menu">Menu</button>', `<div class="rail"><slot></slot></div>`);
    const menu = shell.querySelector('#menu')!;
    let picked: Element | null = menu;
    const capture = (event: Event): void => {
      picked = pickableTargetOf(event);
    };
    window.addEventListener('click', capture, { capture: true, once: true });
    menu.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    expect(picked).toBeNull();
  });
});
