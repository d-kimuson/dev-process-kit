// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ActionTarget, DraftAction } from '../../core/types';

import { locateNode } from '../../core/element-comment/locator';
import { ELEMENT_COMMENT_EXIT_EVENT } from '../../core/element-comment/surface';
import { nodeTargetId } from '../../core/element-comment/target';
import { DpkInternalElementCommentOverlay, defineElementCommentOverlay } from './index';

defineElementCommentOverlay();

const settle = async (element: DpkInternalElementCommentOverlay): Promise<void> => {
  for (let index = 0; index < 3; index += 1) await element.updateComplete;
};

const page = (markup: string): void => {
  document.body.replaceChildren();
  const content = document.createElement('div');
  content.setAttribute('data-dpk-pick', 'content');
  const parsed = new DOMParser().parseFromString(`<body>${markup}</body>`, 'text/html');
  content.append(...Array.from(parsed.body.childNodes));
  document.body.append(content);
  const chrome = document.createElement('div');
  chrome.setAttribute('data-dpk-pick', 'chrome');
  chrome.textContent = 'Review panel';
  document.body.append(chrome);
};

const comment = (target: ActionTarget, body: string): DraftAction => ({
  id: `c-${target.id}`,
  type: 'comment',
  target,
  payload: { body },
  createdAt: '2026-01-01T00:00:00.000Z',
});

const mount = async (comments: readonly DraftAction[] = []): Promise<DpkInternalElementCommentOverlay> => {
  const element = document.createElement('dpk-internal-element-comment-overlay');
  if (!(element instanceof DpkInternalElementCommentOverlay)) throw new Error('did not upgrade');
  element.active = true;
  element.comments = comments;
  element.locale = 'en';
  element.labelOf = (target) =>
    target.type === 'node' ? `page › ${target.id.split(' "')[1]?.replace('"', '')}` : 'Doc · Risks';
  element.onComment = vi.fn(() => true);
  document.body.append(element);
  await settle(element);
  return element;
};

/** happy-dom measures nothing, so a picked element is given the box it would be drawn in. */
const measure = (element: Element, box = { left: 10, top: 10, width: 80, height: 24 }): void => {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(box.left, box.top, box.width, box.height));
};

/**
 * Points the hit test at one element, as the browser would: at that spot and
 * nowhere else, so a click inside the composer (which the browser draws over
 * the page) reaches it instead of picking again.
 */
const hover = (element: Element, x = 10, y = 10): void => {
  measure(element);
  vi.spyOn(document, 'elementFromPoint').mockImplementation((px, py) => (px === x && py === y ? element : null));
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }));
};

const clickAt = (x = 10, y = 10): MouseEvent => {
  const event = new MouseEvent('click', { clientX: x, clientY: y, bubbles: true, cancelable: true });
  window.dispatchEvent(event);
  return event;
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('element comment overlay', () => {
  it('draws the layer and a numbered pin on every comment the page can show, only while it is on', async () => {
    page('<main><button>Save</button></main>');
    const save = document.querySelector('button')!;
    const element = await mount([comment({ type: 'node', id: nodeTargetId(locateNode(save)) }, 'too loud')]);
    const layer = element.renderRoot.querySelector('.dpk-pick-layer');
    expect(layer).not.toBeNull();
    expect(layer?.querySelectorAll('.dpk-pick-pin')).toHaveLength(1);
    expect(element.renderRoot.querySelector('.dpk-pick-pin')?.textContent).toBe('1');
    expect(element.renderRoot.querySelector('.dpk-pick-pin')?.getAttribute('title')).toBe('Comment 1: too loud');

    element.active = false;
    await settle(element);
    expect(element.renderRoot.querySelector('.dpk-pick-layer')).toBeNull();
  });

  it('highlights the element under the pointer and names it', async () => {
    page('<main><button>Save</button></main>');
    const save = document.querySelector('button')!;
    const element = await mount();
    hover(save);
    await settle(element);
    const box = element.renderRoot.querySelector<HTMLElement>('.dpk-pick-hover');
    const label = element.renderRoot.querySelector<HTMLElement>('.dpk-pick-label');
    expect(box?.hidden).toBe(false);
    expect(label?.hidden).toBe(false);
    expect(label?.textContent).toBe('page › Save');
  });

  it('shows the words the picked element reads as above the text box, and its tag when it has none', async () => {
    page('<main><p>Pay now</p><img alt="Logo" src="x.png"><svg><path></path></svg></main>');
    const element = await mount();
    const quoteOf = () => element.renderRoot.querySelector('.comment-pop .comment-quote')?.textContent;

    const paragraph = document.querySelector('p')!;
    hover(paragraph);
    clickAt();
    await settle(element);
    expect(quoteOf()).toBe('Pay now');

    const image = document.querySelector('img')!;
    hover(image);
    clickAt();
    await settle(element);
    expect(quoteOf()).toBe('Logo');

    // An icon of its own says nothing, so the composer shows no quote rather than its markup.
    const icon = document.querySelector('path')!;
    hover(icon);
    clickAt();
    await settle(element);
    expect(quoteOf()).toBeUndefined();
    expect(element.renderRoot.querySelector('.comment-pop .comment-target')?.textContent).not.toBe('');
  });

  it('takes a click as a pick: the page control does not run, and the composer opens on the element', async () => {
    page('<main><button>Save</button></main>');
    const save = document.querySelector<HTMLButtonElement>('button')!;
    const run = vi.fn();
    save.addEventListener('click', run);
    const element = await mount();
    hover(save);
    const event = clickAt();
    await settle(element);
    expect(event.defaultPrevented).toBe(true);
    expect(run).not.toHaveBeenCalled();
    const composer = element.renderRoot.querySelector('.comment-pop');
    expect(composer?.querySelector('.comment-target')?.textContent).toBe('page › Save');

    const textarea = composer?.querySelector<HTMLTextAreaElement>('textarea');
    if (!textarea) throw new Error('no composer');
    textarea.value = 'This reads as an action';
    textarea.dispatchEvent(new Event('input'));
    await settle(element);
    element.renderRoot.querySelector<HTMLButtonElement>('.comment-pop .dpk-btn--accent')!.click();
    await settle(element);
    const [target, body] = vi.mocked(element.onComment!).mock.calls[0]!;
    expect(target.startsWith('node:')).toBe(true);
    expect(target).toContain('"Save"');
    expect(body).toBe('This reads as an action');
    // Still picking, with the pin the posted comment now gets.
    expect(element.renderRoot.querySelector('.comment-pop')).toBeNull();
  });

  it('takes the nearest kit comment target instead of a locator of its own', async () => {
    page('<section data-dpk-target="section:risks"><p>Timeouts</p></section>');
    const paragraph = document.querySelector('p')!;
    const element = await mount();
    hover(paragraph);
    clickAt();
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-pop .comment-target')?.textContent).toBe('Doc · Risks');
    const textarea = element.renderRoot.querySelector<HTMLTextAreaElement>('.comment-pop textarea')!;
    textarea.value = 'Who owns the retry budget?';
    textarea.dispatchEvent(new Event('input'));
    await settle(element);
    element.renderRoot.querySelector<HTMLButtonElement>('.comment-pop .dpk-btn--accent')!.click();
    await settle(element);
    expect(element.onComment).toHaveBeenCalledWith('section:risks', 'Who owns the retry budget?', paragraph);
  });

  it('leaves the kit’s own chrome alone: a click there is not a pick', async () => {
    page('<main><p>Body</p></main>');
    const chrome = document.querySelectorAll('[data-dpk-pick="chrome"]')[0]!;
    const element = await mount();
    hover(chrome);
    const event = clickAt();
    await settle(element);
    expect(event.defaultPrevented).toBe(false);
    expect(element.renderRoot.querySelector('.comment-pop')).toBeNull();
    expect(element.renderRoot.querySelector<HTMLElement>('.dpk-pick-hover')?.hidden).toBe(true);
  });

  it('asks the shell to end the mode on Escape', async () => {
    page('<main><p>Body</p></main>');
    const element = await mount();
    const exit = vi.fn();
    element.addEventListener(ELEMENT_COMMENT_EXIT_EVENT, exit);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(exit).toHaveBeenCalledOnce();
  });

  it('hides a pin whose element the page no longer has', async () => {
    page('<main><button>Save</button></main>');
    const save = document.querySelector('button')!;
    const element = await mount([comment({ type: 'node', id: nodeTargetId(locateNode(save)) }, 'gone')]);
    save.remove();
    await settle(element);
    element.active = false;
    await settle(element);
    element.active = true;
    await settle(element);
    expect(element.renderRoot.querySelector<HTMLElement>('.dpk-pick-pin')?.hidden).toBe(true);
  });
  it('pins a comment stored inside a page, whose locator carries the page', async () => {
    page('<main><button>Save</button></main>');
    const save = document.querySelector('button')!;
    measure(save);
    // An app stores a page's targets with its name appended, locator and quoted words included.
    const element = await mount([comment({ type: 'node', id: `${nodeTargetId(locateNode(save))}@shop` }, 'kept')]);
    const pin = element.renderRoot.querySelector<HTMLElement>('.dpk-pick-pin');
    expect(pin?.hidden).toBe(false);
    expect(pin?.textContent).toBe('1');
    expect(pin?.style.left).toBe('90px');
  });
});
