// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';

import { appendMarkup } from '../../testing/markup';
import { nodeTargetId, parseNodeTargetId } from '../target';
import { findNode, findNodeTarget, locateNode } from './locator';

const page = (markup: string): void => {
  document.body.replaceChildren();
  appendMarkup(document.body, markup);
};

const shadow = (host: Element, markup: string): ShadowRoot => appendMarkup(host.attachShadow({ mode: 'open' }), markup);

describe('locateNode', () => {
  it('names an element of the page by the shortest chain that finds it, with what it says', () => {
    page('<main><button class="save">Save</button><button>Cancel</button></main>');
    const save = document.querySelector('button')!;
    const target = locateNode(save);
    expect(target).toEqual({ selector: 'button.save:nth-of-type(1)', text: 'Save' });
    expect(findNode(document, target.selector)).toBe(save);
  });

  it('climbs from an id when one is above the element, and finds it again through shadow roots', () => {
    page('<section id="checkout"><div class="row"><span>Total</span></div></section>');
    const span = document.querySelector('span')!;
    expect(locateNode(span).selector).toBe('#checkout span');
    expect(findNodeTarget(document, nodeTargetId(locateNode(span)))).toBe(span);
  });

  it('crosses a shadow root, and finds the element inside it again', () => {
    page('<div id="card"></div>');
    const card = document.querySelector('#card')!;
    shadow(card, '<p class="lead">Pay now</p><p class="note">Later</p>');
    const lead = card.shadowRoot!.querySelector('.lead')!;
    const target = locateNode(lead);
    expect(target.selector).toBe('#card >>> p.lead');
    expect(target.text).toBe('Pay now');
    expect(findNodeTarget(document, nodeTargetId(target))).toBe(lead);
  });

  it('keeps a quote out of the selector, so a text with quotes still round-trips', () => {
    page('<p>He said "hi"</p>');
    const paragraph = document.querySelector('p')!;
    const id = nodeTargetId(locateNode(paragraph));
    expect(parseNodeTargetId(id)).toEqual({ selector: 'p', text: "He said 'hi'" });
    expect(findNodeTarget(document, id)).toBe(paragraph);
  });

  it('finds nothing once the page no longer has the element', () => {
    page('<main><p>One</p></main>');
    const paragraph = document.querySelector('p')!;
    const id = nodeTargetId(locateNode(paragraph));
    paragraph.remove();
    expect(findNodeTarget(document, id)).toBeNull();
    expect(findNodeTarget(document, 'node:not a selector [')).toBeNull();
  });
});
