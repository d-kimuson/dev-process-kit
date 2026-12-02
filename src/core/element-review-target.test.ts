import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DpkViewPlain } from '../views/plain/element';

import { shownCommentPanelOf } from './layouts/review/element.testing';
import '../index';

/**
 * The review's own cards are the other way to move to a comment's target, and
 * they take the same path a change's "Show" does — including a target a
 * component keeps behind a tab.
 */
const base = {
  title: 'Order flow',
  sections: [
    { id: 'background', title: '背景' },
    { id: 'decision', title: '決めたこと' },
  ],
};

const mount = (content: string): DpkViewPlain => {
  window.location.hash = '';
  document.body.innerHTML = `
    <dpk-view-plain storage="memory">
      <script type="application/json">${JSON.stringify(base)}</script>
      <section slot="main"><h2>背景</h2></section>
      ${content}
    </dpk-view-plain>`;
  const element = document.querySelector('dpk-view-plain');
  if (!(element instanceof HTMLElement) || !('api' in element)) throw new Error('element did not upgrade');
  return element as DpkViewPlain;
};

const settle = async (element: DpkViewPlain): Promise<void> => {
  await element.api.ready;
  for (let index = 0; index < 3; index += 1) {
    await element.updateComplete;
    await Promise.resolve();
  }
};

afterEach(() => {
  document.body.replaceChildren();
  window.location.hash = '';
  vi.restoreAllMocks();
});

describe('a comment card moves to its target', () => {
  it('opens the tab that hides the target, then scrolls to it and glows', async () => {
    const element = mount(`
      <dpk-tabs>
        <div data-name="first" data-label="First"><p>nothing to see</p></div>
        <div data-name="second" data-label="Second">
          <section data-dpk-target="section:decision"><h2>決めたこと</h2></section>
        </div>
      </dpk-tabs>`);
    await settle(element);
    expect(element.api.comment('section:decision', 'ここを直す').ok).toBe(true);
    await settle(element);
    element.notesOpen = true;
    const panel = await shownCommentPanelOf(element);
    const label = panel.querySelector<HTMLButtonElement>('.item-target--link');
    if (!(label instanceof HTMLButtonElement)) throw new Error('the target is not a button');
    expect(label.textContent?.trim()).toBe('決めたこと');

    const tabs = element.querySelector('dpk-tabs');
    if (!(tabs instanceof HTMLElement) || !('selected' in tabs)) throw new Error('no tabs');
    expect(tabs.getAttribute('selected')).toBeNull();
    const target = element.querySelector('[data-dpk-target="section:decision"]');
    if (!(target instanceof HTMLElement)) throw new Error('no target');
    const animate = vi.fn();
    target.animate = animate;
    // Drawn only once the tab that holds it is open.
    vi.spyOn(target, 'getClientRects').mockImplementation(() =>
      tabs.getAttribute('selected') === 'second'
        ? ([new DOMRect(0, 0, 40, 20)] as unknown as DOMRectList)
        : ([] as unknown as DOMRectList),
    );

    label.click();
    await vi.waitFor(() => expect(tabs.getAttribute('selected')).toBe('second'));
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
  });

  it('moves to a target that is on screen already, without asking anything to open', async () => {
    const element = mount('<section slot="main" data-dpk-target="section:decision"><h2>決めたこと</h2></section>');
    await settle(element);
    expect(element.api.comment('section:decision', 'ここを直す').ok).toBe(true);
    await settle(element);
    element.notesOpen = true;
    const panel = await shownCommentPanelOf(element);
    const target = element.querySelector<HTMLElement>('[data-dpk-target="section:decision"]');
    if (target === null) throw new Error('no target');
    const animate = vi.fn();
    target.animate = animate;
    vi.spyOn(target, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 40, 20)] as unknown as DOMRectList);

    panel.querySelector<HTMLButtonElement>('.item-target--link')?.click();
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
  });
});
