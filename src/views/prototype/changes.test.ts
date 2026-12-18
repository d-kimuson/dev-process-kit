// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import type { DpkViewPrototype } from './element';

import '../../index';
import { parsePrototypeBase } from './model';

const note = (id: string, selector: string) => ({ id, selector, body: 'Wording to check' });

const base = {
  title: 'Shop',
  apps: [
    {
      id: 'shop',
      name: 'Shop',
      screens: [
        {
          id: 'contact',
          title: 'Contact',
          previews: [{ id: 'contact', viewport: 'mobile' }],
          changes: ['[name="order"]', '.send'],
        },
        {
          id: 'search',
          title: 'Search',
          previews: [{ id: 'search', viewport: 'mobile', notes: [note('n1', '[name="q"]'), note('n2', '.hint')] }],
        },
        { id: 'top', title: 'Top', previews: [{ id: 'top' }] },
      ],
    },
  ],
  activities: [
    {
      id: 'buy',
      name: 'Buy',
      stories: [
        {
          id: 'ask',
          name: 'Ask',
          steps: [
            { id: 'contact', name: 'Write', panes: [{ screen: 'contact' }] },
            { id: 'compare', name: 'Compare', panes: [{ screen: 'search' }, { screen: 'contact' }] },
            { id: 'top', name: 'Open', panes: [{ screen: 'top' }] },
          ],
        },
        { id: 'browse', name: 'Browse', steps: [{ id: 'home', name: 'Home', panes: [{ screen: 'top' }] }] },
      ],
    },
    {
      id: 'visit',
      name: 'Visit',
      stories: [{ id: 'land', name: 'Land', steps: [{ id: 'land', name: 'Land', panes: [{ screen: 'top' }] }] }],
    },
  ],
};

const settle = async (el: DpkViewPrototype): Promise<void> => {
  await el.updateComplete;
  await new Promise((resolve) => setTimeout(resolve, 0));
  await el.updateComplete;
};

const CONTACT = '<input name="order" /><button type="button" class="send">Send</button>';

/** The contact screen's rendition as light DOM, or as a framed page: the iframe itself, or inside a wrapper. */
const contactPreviews = {
  light: `<div slot="preview" data-preview-id="contact">${CONTACT}</div>`,
  direct: '<iframe slot="preview" data-preview-id="contact"></iframe>',
  nested: '<div slot="preview" data-preview-id="contact"><p class="send">Outside</p><iframe></iframe></div>',
} as const;

const mount = async (
  hash: string,
  data: object = base,
  contact: keyof typeof contactPreviews = 'light',
): Promise<DpkViewPrototype> => {
  window.location.hash = hash;
  document.body.innerHTML = `
    <dpk-view-prototype storage="memory">
      <script type="application/json">${JSON.stringify(data)}</script>
      ${contactPreviews[contact]}
      <div slot="preview" data-preview-id="search"><input name="q" /><p class="hint">Hint</p></div>
      <div slot="preview" data-preview-id="top">Top</div>
    </dpk-view-prototype>`;
  const frame = document.querySelector('iframe');
  if (frame !== null) frame.contentDocument!.body.innerHTML = CONTACT;
  const el = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
  await el.api.ready;
  await settle(el);
  return el;
};

const go = async (el: DpkViewPrototype, hash: string): Promise<void> => {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await settle(el);
};

const toggle = (el: DpkViewPrototype, scope = '.stage-tools'): HTMLButtonElement | null =>
  el.shadowRoot!.querySelector(`${scope} .changes-toggle`);
const boxes = (el: DpkViewPrototype): Element[] => [...el.shadowRoot!.querySelectorAll('.changes-box')];

/** The badges of a sidebar row or select: whether it leads to a change, and the count of kept notes. */
const marksOf = (row: Element | null | undefined) => ({
  changed: (row?.querySelector('.mark-changed') ?? null) !== null,
  notes: row?.querySelector('.mark-notes')?.textContent?.trim() ?? '',
});

describe('prototype changes: base data', () => {
  it('reads the elements a screen changed, and gives a screen none by default', () => {
    const [contact, search] = parsePrototypeBase(base).apps[0]!.screens;
    expect(contact!.changes).toEqual(['[name="order"]', '.send']);
    expect(search!.changes).toBeUndefined();
  });

  it('refuses an empty selector', () => {
    const broken = structuredClone(base);
    (broken.apps[0]!.screens[0] as { changes: string[] }).changes = [''];
    expect(() => parsePrototypeBase(broken)).toThrow();
  });
});

describe('prototype changes: element', () => {
  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  it('marks the steps that show a changed screen or kept notes', async () => {
    const el = await mount('#step=top');
    const rows = [...el.shadowRoot!.querySelectorAll('.step-row')];
    expect(rows.map((row) => marksOf(row))).toEqual([
      { changed: true, notes: '' },
      { changed: true, notes: '2' },
      { changed: false, notes: '' },
    ]);
  });

  it('marks the stories and activities that lead to them, on the select and in its options', async () => {
    const el = await mount('#step=top');
    const [activity, story] = [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.dpk-rich-select')];
    expect(marksOf(activity)).toEqual({ changed: true, notes: '2' });
    expect(marksOf(story)).toEqual({ changed: true, notes: '2' });
    story!.click();
    await settle(el);
    const option = (value: string) => el.shadowRoot!.querySelector(`[role="option"][data-value="${value}"]`);
    expect(marksOf(option('ask'))).toEqual({ changed: true, notes: '2' });
    expect(option('browse')?.querySelector('.nav-marks')).toBeNull();
  });

  it('marks the app’s changed screens', async () => {
    const el = await mount('#view=app&screen=top');
    const row = (id: string) => el.shadowRoot!.querySelector(`a[href*="screen=${id}"]`);
    expect(marksOf(row('contact'))).toEqual({ changed: true, notes: '' });
    // The app view shows no notes.
    expect(row('search')?.querySelector('.nav-marks')).toBeNull();
    expect(row('top')?.querySelector('.nav-marks')).toBeNull();
  });

  it('outlines the changed elements from the start, on every stage, until turned off', async () => {
    const el = await mount('#step=contact');
    expect(toggle(el)?.getAttribute('aria-pressed')).toBe('true');
    expect(boxes(el)).toHaveLength(2);
    await go(el, '#step=top');
    expect(toggle(el)?.getAttribute('aria-pressed')).toBe('true');
    expect(boxes(el)).toEqual([]);
    await go(el, '#step=compare');
    expect(boxes(el)).toHaveLength(2);
    toggle(el)!.click();
    await settle(el);
    expect(toggle(el)?.getAttribute('aria-pressed')).toBe('false');
    expect(boxes(el)).toEqual([]);
    await go(el, '#step=contact');
    expect(boxes(el)).toEqual([]);
  });

  it('outlines the changed elements of a framed page, whether the iframe is the preview or inside it', async () => {
    const direct = await mount('#step=contact', base, 'direct');
    expect(boxes(direct)).toHaveLength(2);
    // The wrapper's own markup is looked in too: its `.send` and the framed page's two elements.
    const nested = await mount('#step=contact', base, 'nested');
    expect(boxes(nested)).toHaveLength(3);
  });

  it('outlines nothing for a selector that matches nothing, in light DOM or a framed page', async () => {
    const missing = structuredClone(base);
    (missing.apps[0]!.screens[0] as { changes: string[] }).changes = ['.gone', 'not a [selector'];
    for (const contact of ['light', 'direct', 'nested'] as const) {
      const el = await mount('#step=contact', missing, contact);
      expect(toggle(el)?.getAttribute('aria-pressed')).toBe('true');
      expect(boxes(el)).toEqual([]);
    }
  });

  it('offers the toggle among a demo’s controls', async () => {
    const el = await mount('#view=app&screen=contact');
    (el.shadowRoot!.querySelector('.stage-demo') as HTMLButtonElement).click();
    await settle(el);
    expect(toggle(el, '.demo-controls')).not.toBeNull();
  });

  it('offers no toggle when no screen says what changed', async () => {
    const plain = structuredClone(base);
    delete (plain.apps[0]!.screens[0] as { changes?: string[] }).changes;
    const el = await mount('#step=contact', plain);
    expect(toggle(el)).toBeNull();
  });
});
