// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import type { DpkPlain } from './index';

import { shownCommentPanelOf } from '../core/layouts/review/element.testing';
import '../index';

const base = { title: '設計メモ', sections: [{ id: 'decision', title: '決めたこと' }] };

const mount = (attributes = 'storage="memory"', extra = ''): DpkPlain => {
  window.location.hash = '';
  document.body.innerHTML = `
    <dpk-plain ${attributes}>
      <script type="application/json">${JSON.stringify(base)}</script>
      <header class="own-header">自前のヘッダー</header>
      <article id="decision"><h2>決めたこと</h2><button data-dpk-comment="section:decision">コメント</button></article>
      ${extra}
    </dpk-plain>`;
  const element = document.querySelector('dpk-plain');
  if (!(element instanceof HTMLElement)) throw new Error('element did not upgrade');
  return element as DpkPlain;
};

const settle = async (element: DpkPlain): Promise<void> => {
  await element.api.ready;
  for (let i = 0; i < 3; i += 1) {
    await element.updateComplete;
    await Promise.resolve();
  }
};

afterEach(() => {
  document.body.replaceChildren();
  window.location.hash = '';
  localStorage.clear();
});

describe('<dpk-plain>', () => {
  it("slots the author's own children into the main column, with no title bar, sidebar or footer", async () => {
    const element = mount('storage="memory"', '<nav slot="sidebar">toc</nav><p slot="header">head</p>');
    await settle(element);
    const root = element.shadowRoot;
    const slot = root?.querySelector<HTMLSlotElement>('.dpk-main-body > slot:not([name])');
    const assigned = slot?.assignedElements().map((child) => child.localName);
    expect(assigned).toContain('header');
    expect(assigned).toContain('article');
    expect(root?.querySelector('.dpk-title-bar')).toBeNull();
    expect(root?.querySelector('h1')).toBeNull();
    expect(root?.querySelector('.dpk-sidebar')).toBeNull();
    expect(root?.querySelector('.dpk-footer')).toBeNull();
    expect(root?.querySelector('slot[name="header"]')).toBeNull();
  });

  it('puts the settings gear and the theme in the floating menu', async () => {
    const element = mount();
    await settle(element);
    const menu = element.shadowRoot?.querySelector('.dpk-floating-menu');
    expect(menu?.querySelector('.dpk-review-toggles')).not.toBeNull();
    expect(menu?.querySelector('.dpk-undo')).not.toBeNull();
    expect(menu?.querySelector('.dpk-check-toggle')).not.toBeNull();
    expect(menu?.querySelector('.dpk-settings-trigger')).not.toBeNull();
    expect(menu?.querySelector('.dpk-theme-toggle')).not.toBeNull();
  });

  it('takes comments on the page and its sections from author markup into the review', async () => {
    const element = mount();
    await settle(element);
    element.querySelector<HTMLButtonElement>('[data-dpk-comment]')?.click();
    await settle(element);
    expect(element.notesOpen).toBe(true);
    expect((await shownCommentPanelOf(element)).querySelector('.composer')).not.toBeNull();
    expect(element.api.comment('section:decision', 'ここを確認したい').ok).toBe(true);
    expect(element.api.comment({ type: 'page', id: 'plain' }, '全体').ok).toBe(true);
    expect(element.api.exportBrief()).toContain('ここを確認したい');
  });

  it('keeps the draft across a reload', async () => {
    const first = mount('storage-key="dpk-plain-test"');
    await settle(first);
    first.api.comment('section:decision', '残る');
    const second = mount('storage-key="dpk-plain-test"');
    await settle(second);
    expect(second.api.comments.map((comment) => comment.payload)).toEqual([{ body: '残る' }]);
  });
});
