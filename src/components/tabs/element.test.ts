import { afterEach, describe, expect, it, vi } from 'vitest';

import { DpkTabs, defineTabs } from './index';

defineTabs();

const settle = async (element: DpkTabs): Promise<void> => {
  for (let index = 0; index < 3; index++) await element.updateComplete;
};

const mount = async (): Promise<DpkTabs> => {
  const element = document.createElement('dpk-tabs');
  if (!(element instanceof DpkTabs)) throw new Error('did not upgrade');
  element.innerHTML = `
    <div data-name="before" data-label="変更前"><span data-dpk-target="section:before"></span></div>
    <div data-name="after" data-label="変更後"><span data-dpk-target="section:after"></span></div>`;
  document.body.append(element);
  await settle(element);
  return element;
};

const targetIn = (element: DpkTabs, name: string): HTMLElement => {
  const target = element.querySelector<HTMLElement>(`[data-name="${name}"] [data-dpk-target]`);
  if (target === null) throw new Error(`no target in ${name}`);
  return target;
};

/** What the reveal does for a target it found: ask whatever hides it to show it. */
const askToShow = (target: Element): boolean => {
  const event = new CustomEvent('dpk-reveal-target', {
    bubbles: true,
    composed: true,
    cancelable: true,
    detail: { ref: target.getAttribute('data-dpk-target') ?? '' },
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('dpk-tabs', () => {
  it('opens the panel a revealed target sits in', async () => {
    const element = await mount();
    const changes = vi.fn();
    element.addEventListener('dpk-tab-change', changes);
    const selectedTab = (): string | null =>
      element.renderRoot.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim() ?? null;
    expect(selectedTab()).toBe('変更前');

    expect(askToShow(targetIn(element, 'after'))).toBe(true);
    await settle(element);
    expect(element.selected).toBe('after');
    expect(changes).toHaveBeenCalledTimes(1);
    expect(selectedTab()).toBe('変更後');
  });

  it('leaves the panel it shows alone, and the pick after a reveal is the reader', async () => {
    const element = await mount();
    expect(askToShow(targetIn(element, 'before'))).toBe(false);
    expect(element.selected).toBeNull();

    element.renderRoot.querySelectorAll<HTMLElement>('[role="tab"]')[1]?.click();
    await settle(element);
    expect(element.selected).toBe('after');
    expect(askToShow(targetIn(element, 'after'))).toBe(false);
  });

  it('stops listening once it leaves the page', async () => {
    const element = await mount();
    const target = targetIn(element, 'after');
    element.remove();
    expect(askToShow(target)).toBe(false);
  });
});
