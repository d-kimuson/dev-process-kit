// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import type { DpkViewPlain } from '../views/plain/element';
import type { DpkViewPrototype } from '../views/prototype/element';

import { coreMessages } from './messages';
import '../index';

const messages = coreMessages('en');

const settle = async (element: DpkViewPlain | DpkViewPrototype): Promise<void> => {
  await element.api.ready;
  for (let index = 0; index < 3; index += 1) {
    await element.updateComplete;
    await Promise.resolve();
  }
};

const mountPlain = (): DpkViewPlain => {
  document.body.replaceChildren();
  const element = document.createElement('dpk-view-plain');
  element.setAttribute('storage', 'memory');
  const script = document.createElement('script');
  script.type = 'application/json';
  script.textContent = JSON.stringify({ title: 'Cancel orders' });
  const main = document.createElement('section');
  main.slot = 'main';
  const paragraph = document.createElement('p');
  paragraph.textContent = 'Body';
  main.append(paragraph);
  element.append(script, main);
  document.body.append(element);
  return element as DpkViewPlain;
};

const menuOf = (element: DpkViewPlain | DpkViewPrototype): HTMLElement => {
  const menu = element.shadowRoot?.querySelector<HTMLElement>('.dpk-floating-menu');
  if (!menu) throw new Error('no floating menu');
  return menu;
};

const toggleOf = (element: DpkViewPlain | DpkViewPrototype): HTMLButtonElement => {
  const button = menuOf(element).querySelector<HTMLButtonElement>('.dpk-element-comment-toggle');
  if (!button) throw new Error('no element comment toggle');
  return button;
};

const checkToggleOf = (element: DpkViewPlain | DpkViewPrototype): HTMLButtonElement => {
  const button = menuOf(element).querySelector<HTMLButtonElement>('.dpk-check-toggle');
  if (!button) throw new Error('no check mode toggle');
  return button;
};

/** The shell's element comment overlay, and whether the mode is on in it. */
const overlayOf = (element: DpkViewPlain | DpkViewPrototype): { readonly active: boolean } | null => {
  const overlay = element.shadowRoot?.querySelector('dpk-internal-element-comment-overlay');
  if (overlay === undefined || overlay === null) return null;
  return overlay as unknown as { readonly active: boolean };
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('element comment mode in the rail', () => {
  it('is a toggle of its own beside check mode, named in the reader’s language', async () => {
    const element = mountPlain();
    await settle(element);
    expect(toggleOf(element).getAttribute('aria-pressed')).toBe('false');
    expect(toggleOf(element).getAttribute('aria-label')).toBe(messages.elementCommentOff);
    expect(toggleOf(element).getAttribute('data-tooltip')).toBe(messages.elementCommentOff);
    expect(toggleOf(element).previousElementSibling).toBe(checkToggleOf(element));

    toggleOf(element).click();
    await settle(element);
    expect(toggleOf(element).getAttribute('aria-pressed')).toBe('true');
    expect(toggleOf(element).getAttribute('aria-label')).toBe(messages.elementCommentOn);
    expect(overlayOf(element)?.active).toBe(true);

    toggleOf(element).click();
    await settle(element);
    expect(toggleOf(element).getAttribute('aria-pressed')).toBe('false');
    expect(overlayOf(element)?.active).toBe(false);
  });

  it('keeps one of check mode and element comment mode on at a time', async () => {
    const element = mountPlain();
    await settle(element);
    toggleOf(element).click();
    await settle(element);
    expect(toggleOf(element).getAttribute('aria-pressed')).toBe('true');

    // Turning check mode on turns element comment mode off (nothing is checked, so no dialog).
    checkToggleOf(element).click();
    await settle(element);
    expect(checkToggleOf(element).getAttribute('aria-pressed')).toBe('true');
    expect(toggleOf(element).getAttribute('aria-pressed')).toBe('false');

    // And the other way round.
    toggleOf(element).click();
    await settle(element);
    expect(toggleOf(element).getAttribute('aria-pressed')).toBe('true');
    expect(checkToggleOf(element).getAttribute('aria-pressed')).toBe('false');
  });

  it('posts a review comment on the element the reader picked, carrying its words and tag into the brief', async () => {
    const element = mountPlain();
    await settle(element);
    const overlay = overlayOf(element) as unknown as {
      onComment: (target: string, body: string, element: Element) => boolean;
      comments: readonly unknown[];
    };
    expect(overlay).not.toBeNull();
    const picked = element.querySelector('[slot="main"] p');
    if (picked === null) throw new Error('no content to pick');
    expect(overlay.onComment('node:section > p "Body"', 'Say what happens on cancel', picked)).toBe(true);
    await settle(element);
    expect(element.api.comments.map((action) => [action.target, action.payload])).toEqual([
      [
        { type: 'node', id: 'section > p "Body"' },
        { body: 'Say what happens on cancel', quote: 'Body', element: { tag: 'p' } },
      ],
    ]);
    const brief = element.api.exportBrief();
    expect(brief).toContain('**page › "Body"** — `node:section > p "Body"`');
    expect(brief).toContain('   - element: p');
    expect(brief).toContain('   - quote: “Body”');
  });

  it('carries an element that says nothing by its tag alone', async () => {
    const element = mountPlain();
    await settle(element);
    const overlay = overlayOf(element) as unknown as {
      onComment: (target: string, body: string, element: Element) => boolean;
    };
    const main = element.querySelector('[slot="main"]');
    if (main === null) throw new Error('no content to pick');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    main.append(icon);
    expect(overlay.onComment('node:section > svg', 'This icon reads as delete', icon)).toBe(true);
    await settle(element);
    expect(element.api.comments[0]?.payload).toEqual({
      body: 'This icon reads as delete',
      element: { tag: 'svg' },
    });
    expect(element.api.exportBrief()).toContain('   - element: svg');
  });

  it('drives a prototype page’s own UI comment mode from the same toggle', async () => {
    document.body.replaceChildren();
    const element = document.createElement('dpk-view-prototype');
    element.setAttribute('storage', 'memory');
    const script = document.createElement('script');
    script.type = 'application/json';
    script.textContent = JSON.stringify({
      title: 'Demo',
      apps: [
        {
          id: 'web',
          name: 'Web',
          screens: [{ id: 'landing', title: 'LP', previews: [{ id: 'landing-mobile', viewport: 'mobile' }] }],
        },
      ],
      activities: [
        {
          id: 'onboarding',
          name: 'Onboarding',
          stories: [
            {
              id: 'account',
              name: 'Account',
              steps: [{ id: 'landing', name: 'Landing', panes: [{ screen: 'landing' }] }],
            },
          ],
        },
      ],
    });
    const preview = document.createElement('div');
    preview.slot = 'preview';
    preview.dataset['previewId'] = 'landing-mobile';
    preview.textContent = 'hello';
    element.append(script, preview);
    document.body.append(element);
    await settle(element as unknown as DpkViewPrototype);

    const view = element as unknown as DpkViewPrototype;
    const own = view.shadowRoot?.querySelector<HTMLButtonElement>('.ui-comment-toggle');
    expect(own?.getAttribute('aria-pressed')).toBe('false');

    // The rail's toggle is a second way into the prototype's own mode, not a mode of its own.
    toggleOf(view).click();
    await settle(view);
    expect(toggleOf(view).getAttribute('aria-pressed')).toBe('true');
    expect(own?.getAttribute('aria-pressed')).toBe('true');
    expect(view.shadowRoot?.querySelector('.ui-catcher')).not.toBeNull();
    expect(overlayOf(view)?.active).toBe(false);

    // Escape ends that mode, and the rail's toggle follows.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle(view);
    expect(toggleOf(view).getAttribute('aria-pressed')).toBe('false');
    expect(own?.getAttribute('aria-pressed')).toBe('false');
    expect(view.shadowRoot?.querySelector('.ui-catcher')).toBeNull();
  });
});
