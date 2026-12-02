// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import type { DpkViewPlain } from '../views/plain/element';

import '../index';

type Updating = HTMLElement & { updateComplete: Promise<boolean> };

const mount = (sections: string): DpkViewPlain => {
  document.body.innerHTML = `
    <dpk-view-plain storage="memory" lang="en">
      <script type="application/json">${JSON.stringify({ title: 'Cancel orders' })}</script>
      <section slot="main"><p>Body</p></section>
      ${sections}
    </dpk-view-plain>`;
  const element = document.querySelector('dpk-view-plain');
  if (!(element instanceof HTMLElement)) throw new Error('element did not upgrade');
  return element as DpkViewPlain;
};

const launchers = (element: DpkViewPlain): Updating => {
  const found = element.shadowRoot?.querySelector<Updating>('.dpk-floating-menu dpk-internal-layout-panel-launchers');
  if (!found) throw new Error('no launchers');
  return found;
};

const frame = (element: DpkViewPlain): Updating => {
  const found = element.shadowRoot?.querySelector<Updating>('dpk-internal-layout-panel');
  if (!found) throw new Error('no panel frame');
  return found;
};

const settle = async (element: DpkViewPlain): Promise<void> => {
  await element.api.ready;
  for (let i = 0; i < 3; i += 1) {
    await element.updateComplete;
    await launchers(element).updateComplete;
    await frame(element).updateComplete;
    await Promise.resolve();
  }
};

const more = (element: DpkViewPlain): HTMLButtonElement => {
  const found = launchers(element).shadowRoot?.querySelector<HTMLButtonElement>('.more');
  if (!found) throw new Error('no panel button');
  return found;
};

const items = (element: DpkViewPlain): HTMLButtonElement[] =>
  Array.from(launchers(element).shadowRoot?.querySelectorAll<HTMLButtonElement>('.item[data-section]') ?? []);

const item = (element: DpkViewPlain, label: string): HTMLButtonElement => {
  const found = items(element).find((candidate) => candidate.textContent?.trim().startsWith(label));
  if (!found) throw new Error(`no item ${label}`);
  return found;
};

const text = (node: Element): string => node.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const SECTIONS = `
  <dpk-panel-section slot="panel" name="issues" label="Issues" badge="2">points</dpk-panel-section>
  <dpk-panel-section slot="panel" name="drafts" label="Drafts" hidden>drafts</dpk-panel-section>
  <section slot="supplement" data-name="ERD">erd</section>`;

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

describe("the floating menu's section launchers", () => {
  it('start with the panel closed and list every shown section behind one button, with its badge', async () => {
    const element = mount(SECTIONS);
    await settle(element);
    expect(element.panelOpen).toBe(false);
    expect(launchers(element).hasAttribute('compact')).toBe(true);
    expect(launchers(element).shadowRoot?.querySelectorAll('.launcher[data-section]')).toHaveLength(0);
    expect(more(element).getAttribute('aria-expanded')).toBe('false');
    expect(items(element).map(text)).toEqual(['Issues 2', 'ERD']);
    expect(items(element).map((candidate) => candidate.getAttribute('aria-checked'))).toEqual(['false', 'false']);
  });

  it('open the panel on the section picked, and close it when that section is picked again', async () => {
    const element = mount(SECTIONS);
    await settle(element);
    more(element).click();
    await settle(element);
    expect(more(element).getAttribute('aria-expanded')).toBe('true');
    item(element, 'ERD').click();
    await settle(element);
    expect(element.panelOpen).toBe(true);
    expect(element.panelSection).toBe('section-3');
    expect(item(element, 'ERD').getAttribute('aria-checked')).toBe('true');

    item(element, 'Issues').click();
    await settle(element);
    expect(element.panelOpen).toBe(true);
    expect(element.panelSection).toBe('issues');
    expect(items(element).map((candidate) => candidate.getAttribute('aria-checked'))).toEqual(['true', 'false']);

    item(element, 'Issues').click();
    await settle(element);
    expect(element.panelOpen).toBe(false);
    expect(item(element, 'Issues').getAttribute('aria-checked')).toBe('false');
  });

  it('give the focus back to the panel button when Escape closes the panel', async () => {
    const element = mount(SECTIONS);
    await settle(element);
    item(element, 'Issues').click();
    await settle(element);
    const tab = frame(element).shadowRoot?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    expect(tab?.dataset['section']).toBe('issues');
    tab?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    await settle(element);
    expect(element.panelOpen).toBe(false);
    expect(launchers(element).shadowRoot?.activeElement).toBe(more(element));
  });

  it('follow a badge the author changes', async () => {
    const element = mount(SECTIONS);
    await settle(element);
    element.querySelector('[name="issues"]')?.setAttribute('badge', '5');
    await settle(element);
    expect(text(item(element, 'Issues'))).toBe('Issues 5');
  });

  it('take no room on a page without sections', async () => {
    const element = mount('');
    await settle(element);
    expect(items(element)).toEqual([]);
    expect(launchers(element).hasAttribute('data-empty')).toBe(true);
  });
});
