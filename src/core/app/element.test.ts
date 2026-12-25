// @vitest-environment jsdom
import { html } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ElementActionResult } from '../element-actions';
import type { PageElement } from '../page/element';
import type { DraftAction } from '../types';

import { DpkInlineEdit } from '../../components/inline-edit';
import { queryAllDeep } from '../../lib/dom/deep';
import { deepActiveElement } from '../../lib/dom/focus';
import { DpkViewPlain } from '../../views/plain';
import { DpkViewUsm } from '../../views/usm';
import { contextMenuStyles } from '../context-menu/styles';
import { shownCommentPanelOf, shownLogOf } from '../layouts/review/element.testing';
import { shownSettingsOf } from '../layouts/settings/element.testing';
import { coreMessages } from '../messages';
import { floatingMenuStyles } from '../shell/floating-menu-view';
import { chromeStyles } from '../shell/styles';
import { showChange } from '../testing/change-notices';
import { AppElement, type PageContent } from './element';
import { SWITCHER_ID } from './render/switcher';
import '../../index';

const BASE = '<script type="application/json">{"title":"Screens","activities":[]}</script>';

class AddsUnloadedBoard extends AppElement {
  protected override pageContents(): readonly PageContent[] {
    return [{ kind: 'board', name: 'unloaded-board', label: 'Unloaded board', icon: () => html`<span></span>` }];
  }
}

if (!customElements.get('dpk-app-unloaded-board')) {
  customElements.define('dpk-app-unloaded-board', AddsUnloadedBoard);
}

const mountMarkup = async (markup: string): Promise<AppElement> => {
  const page = document.createElement('dpk-app');
  if (!(page instanceof AppElement)) throw new Error('not upgraded');
  page.storage = 'memory';
  // A fragment parsed in the app's context, not a document: a document beginning
  // with a `<script>` puts it in `head`, and the app would miss its own base data.
  const fragment = document.createRange().createContextualFragment(markup);
  page.append(...Array.from(fragment.childNodes));
  document.body.append(page);
  await page.api.ready;
  await page.updateComplete;
  return page;
};

type Board = HTMLElement & {
  readonly api: {
    readonly actions: readonly { type: string; target: unknown }[];
    readonly ready: Promise<void>;
    readonly state: unknown;
    readonly navigation: Readonly<Record<string, string>>;
    comment(target: string, body: string): unknown;
    navigate(patch: Readonly<Record<string, string | null | undefined>>): void;
  };
};

const isBoard = (element: Element | null): element is Board => element instanceof HTMLElement && 'api' in element;

class TestTopicProvider extends HTMLElement {
  #actions: readonly DraftAction[] = [];
  #results: readonly ElementActionResult[] = [];

  get elementActions(): readonly DraftAction[] {
    return this.#actions;
  }

  set elementActions(actions: readonly DraftAction[]) {
    this.#actions = actions;
    this.#results = actions.map((action) => {
      const label = (action.payload as Record<string, unknown>)['label'];
      return { id: action.id, title: `Topic ${typeof label === 'string' ? label : ''}`, tone: 'create' };
    });
    this.dispatchEvent(new CustomEvent('dpk-comment-targets-change', { bubbles: true, composed: true }));
  }

  get elementActionResults(): readonly ElementActionResult[] {
    return this.#results;
  }

  get commentTargets() {
    return [{ value: 'element:topics/card/root', label: 'Root topic' }];
  }
}

if (!customElements.get('dpk-test-topic-provider')) {
  customElements.define('dpk-test-topic-provider', TestTopicProvider);
}

const answerRemoval = async (page: AppElement, answer: 'confirm' | 'cancel'): Promise<void> => {
  await page.updateComplete;
  const button = page.renderRoot.querySelector<HTMLElement>(`dialog.dpk-confirm-dialog button[value="${answer}"]`);
  if (!button) throw new Error('no dialog asking about the removal');
  button.click();
  await page.updateComplete;
};

/** The right-click menu of one row of the page sidebar, as the reader opens it. */
const openRowMenu = async (page: AppElement, id: string): Promise<void> => {
  const row = page.renderRoot.querySelector(`.dpk-page-tab-item[data-page="${id}"]`);
  if (row === null) throw new Error(`no row for ${id}`);
  row.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, clientX: 8, clientY: 8 }),
  );
  await page.updateComplete;
};

const menuItems = (page: AppElement): readonly string[] =>
  Array.from(
    page.renderRoot.querySelectorAll<HTMLElement>('#dpk-context-menu button[role="menuitem"]'),
    (item) => item.textContent?.trim() ?? '',
  );

const chooseMenuItem = async (page: AppElement, label: string): Promise<void> => {
  const item = Array.from(
    page.renderRoot.querySelectorAll<HTMLElement>('#dpk-context-menu button[role="menuitem"]'),
  ).find((candidate) => candidate.textContent?.trim() === label);
  if (item === undefined) throw new Error(`no "${label}" in the row menu`);
  item.click();
  // The row's input is opened once it has rendered, so it takes one more update.
  await page.updateComplete;
  await page.updateComplete;
};

/** The name's input on one row, while that row is the one being renamed. */
const rowField = (page: AppElement, id: string): HTMLTextAreaElement => {
  const edit = page.renderRoot.querySelector(`.dpk-page-tab-item[data-page="${id}"] dpk-inline-edit`);
  const field = edit?.shadowRoot?.querySelector<HTMLTextAreaElement>('.field');
  if (!field) throw new Error(`no name field on the row of ${id}`);
  return field;
};

const mount = async () => {
  const page = document.createElement('dpk-app');
  if (!(page instanceof AppElement)) throw new Error('not upgraded');
  page.storage = 'memory';
  page.innerHTML = `<script type="application/json">{"title":"Checkout"}</script>
    <dpk-page name="before" label="Before"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>
    <dpk-page name="after" label="After"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`;
  document.body.append(page);
  await page.api.ready;
  await page.updateComplete;
  const pageOf = (id: string): HTMLElement => {
    const element = page.querySelector(`dpk-page[name="${id}"]`);
    if (!(element instanceof HTMLElement)) throw new Error(`no page ${id}`);
    return element;
  };
  const board = (id: string): Board => {
    const element = pageOf(id).firstElementChild;
    if (!isBoard(element)) throw new Error(`no content for page ${id}`);
    return element;
  };
  const shadow = (selector: string): HTMLElement => {
    const element = page.renderRoot.querySelector(selector);
    if (!(element instanceof HTMLElement)) throw new Error(`no ${selector}`);
    return element;
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.updateComplete;
    await Promise.all(
      Array.from(page.querySelectorAll<HTMLElement & { ready: Promise<void> }>('dpk-page')).map((child) => child.ready),
    );
    await page.updateComplete;
  };
  return { page, pageOf, before: board('before'), after: board('after'), board, shadow, settle };
};

/**
 * Two plain pages with nothing of their own to navigate.
 */
const mountTwoPages = async () => {
  const page = document.createElement('dpk-app');
  if (!(page instanceof AppElement)) throw new Error('not upgraded');
  page.storage = 'memory';
  page.innerHTML = `<script type="application/json">{"title":"Doc"}</script>
    <dpk-page name="first" label="First"><dpk-view-plain><script type="application/json">{"title":"First"}</script></dpk-view-plain></dpk-page>
    <dpk-page name="second" label="Second"><dpk-view-plain><script type="application/json">{"title":"Second"}</script></dpk-view-plain></dpk-page>`;
  document.body.append(page);
  await page.api.ready;
  await page.updateComplete;
  const contentOf = (id: string): HTMLElement => {
    const element = page.querySelector(`dpk-page[name="${id}"] > *`);
    if (!(element instanceof HTMLElement)) throw new Error(`no content for page ${id}`);
    return element;
  };
  const seen = (element: HTMLElement): unknown[] => {
    const events: unknown[] = [];
    element.addEventListener('dpk-navigate', (event) => events.push((event as CustomEvent).detail));
    return events;
  };
  return { page, first: contentOf('first'), second: contentOf('second'), seen };
};

afterEach(() => {
  document.body.replaceChildren();
  window.location.hash = '';
});

describe('<dpk-page>', () => {
  it('keeps one draft for every board and gives each board its own part', async () => {
    const { page, before, after } = await mount();
    expect(before.api.comment('page:prototype', 'too many steps')).toMatchObject({ ok: true });
    expect(after.api.comment('page:prototype@before', 'compare with this')).toMatchObject({ ok: true });
    await page.updateComplete;
    expect(page.api.actions.map((action) => action.target)).toEqual([
      { type: 'page', id: 'prototype@before' },
      { type: 'page', id: 'prototype@before' },
    ]);
    expect(before.api.actions.map((action) => action.target)).toEqual([
      { type: 'page', id: 'prototype' },
      { type: 'page', id: 'prototype' },
    ]);
    expect(after.api.actions).toEqual([]);
  });

  it('leaves an unnamed comment on the page it shows, and on the whole document when attached to it', async () => {
    const { page } = await mount();
    page.notesOpen = true;
    await page.updateComplete;
    // The review shows in the side panel of the page shown.
    const shown = page.querySelector('dpk-page[name="before"]');
    if (shown === null) throw new Error('no page');
    const panel = await shownCommentPanelOf(shown);
    const area = panel.querySelector('textarea');
    if (!area) throw new Error('missing composer');
    const submit = async (text: string): Promise<void> => {
      area.value = text;
      area.dispatchEvent(new Event('input', { bubbles: true }));
      await page.updateComplete;
      area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }));
      await page.updateComplete;
    };

    await submit('about this page');
    expect(page.api.actions.map((action) => action.target)).toEqual([{ type: 'page', id: 'prototype@before' }]);

    const box = panel.querySelector('input[type="checkbox"]');
    if (!(box instanceof HTMLInputElement)) throw new Error('missing attach checkbox');
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    await page.updateComplete;
    await submit('about the whole thing');
    expect(page.api.actions.map((action) => action.target)).toEqual([
      { type: 'page', id: 'prototype@before' },
      { type: 'app', id: 'app' },
    ]);
    expect(page.api.stale).toEqual([]);
  });

  it('shows only the board the hash names', async () => {
    const { page, pageOf } = await mount();
    expect(page.api.navigation).toMatchObject({ page: 'before' });
    expect([pageOf('before').hidden, pageOf('after').hidden]).toEqual([false, true]);
    page.api.navigate({ page: 'after' });
    await page.updateComplete;
    expect([pageOf('before').hidden, pageOf('after').hidden]).toEqual([true, false]);
  });

  it('moves a comment card to a target its page marks, though the draft qualifiers it with @page', async () => {
    const page = await mountMarkup(`
      <script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="first" label="First">
        <dpk-view-plain><script type="application/json">{"title":"First","sections":[]}</script></dpk-view-plain>
      </dpk-page>
      <dpk-page name="second" label="Second">
        <dpk-view-plain><script type="application/json">{"title":"Second","sections":[{"id":"goal","title":"Goal"}]}</script>
          <section slot="main" data-dpk-target="section:goal"><h2>Goal</h2></section>
        </dpk-view-plain>
      </dpk-page>`);
    const target = page.querySelector('dpk-page[name="second"] [data-dpk-target="section:goal"]');
    if (!(target instanceof HTMLElement)) throw new Error('no target');
    expect(page.api.comment('section:goal@second', 'say it once').ok).toBe(true);
    const animate = vi.fn();
    target.animate = animate;
    vi.spyOn(target, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 40, 20)] as unknown as DOMRectList);

    page.notesOpen = true;
    await page.updateComplete;
    const shown = page.querySelector('dpk-page[name="first"]');
    if (shown === null) throw new Error('no page shown');
    const panel = await shownCommentPanelOf(shown);
    const label = panel.querySelector<HTMLButtonElement>('.item-target--link');
    if (!(label instanceof HTMLButtonElement)) throw new Error('the target is not a button');

    label.click();
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    expect(page.api.navigation).toMatchObject({ page: 'second' });
  });

  it('names a page’s target with its page, so the menu can offer a review comment on it', async () => {
    const app = await mountMarkup(`
      <script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="doc" label="Doc">
        <dpk-view-plain><script type="application/json">{"title":"Doc","sections":[{"id":"goal","title":"Goal"}]}</script>
          <section slot="main" id="goal" data-dpk-target="section:goal"><h2>Goal</h2><p>Body</p></section>
        </dpk-view-plain>
      </dpk-page>`);
    const goal = app.querySelector('#goal');
    if (!(goal instanceof HTMLElement)) throw new Error('no target');
    const menu = (): readonly HTMLButtonElement[] => [
      ...(app.shadowRoot?.querySelectorAll<HTMLButtonElement>('#dpk-context-menu button[role="menuitem"]') ?? []),
    ];
    const request = new MouseEvent('contextmenu', {
      bubbles: true,
      composed: true,
      cancelable: true,
      clientX: 20,
      clientY: 20,
    });
    goal.dispatchEvent(request);
    await app.updateComplete;
    const labels = menu().map((button) => button.textContent?.trim() ?? '');
    // The app answers for a page's targets only when they name their page.
    expect(labels).toContain('Review comment');

    menu()
      .find((button) => button.textContent?.trim() === 'Review comment')
      ?.click();
    await app.updateComplete;
    expect(app.notesOpen).toBe(true);
    const shown = app.querySelector('dpk-page[name="doc"]');
    if (shown === null) throw new Error('no page shown');
    const panel = await shownCommentPanelOf(shown);
    expect(panel.querySelector('.composer .chip, .dpk-composer .chip')?.textContent?.trim() ?? '').not.toBe('');
  });

  it('finds a page’s marked element from a page-qualified change target, and points at it', async () => {
    const app = await mountMarkup(`
      <script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="doc" label="Doc">
        <dpk-view-plain><script type="application/json">{"title":"Doc","sections":[{"id":"goal","title":"Goal"}]}</script>
          <section slot="main" id="goal" data-dpk-target="section:goal"><h2>Goal</h2></section>
        </dpk-view-plain>
      </dpk-page>`);
    const log = document.createElement('script');
    log.type = 'application/json';
    log.setAttribute('data-dpk-changes', '');
    log.textContent = JSON.stringify({
      revision: 'r2',
      changes: [{ id: 'goal', title: 'Goal rewritten', target: 'section:goal@doc' }],
    });
    app.append(log);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await app.updateComplete;
    const goal = app.querySelector('#goal');
    if (!(goal instanceof HTMLElement)) throw new Error('no target');
    const animate = vi.fn();
    goal.animate = animate;
    vi.spyOn(goal, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 40, 20)] as unknown as DOMRectList);

    app.shadowRoot?.querySelector<HTMLButtonElement>('.dpk-toast[data-key="goal"] .dpk-notice-show')?.click();
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
  });

  it('leaves the review panel to itself while the element comment mode is on', async () => {
    const app = await mountMarkup(`
      <script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="doc" label="Doc">
        <dpk-view-plain><script type="application/json">{"title":"Doc","sections":[{"id":"goal","title":"Goal"}]}</script>
          <section slot="main" id="goal" data-dpk-target="section:goal"><p>Goal</p></section>
        </dpk-view-plain>
      </dpk-page>`);
    expect(app.api.comment('section:goal@doc', 'say it once').ok).toBe(true);
    const log = document.createElement('script');
    log.type = 'application/json';
    log.setAttribute('data-dpk-changes', '');
    log.textContent = JSON.stringify({
      revision: 'r2',
      changes: [{ id: 'goal', title: 'Goal rewritten', target: 'section:goal@doc' }],
    });
    app.append(log);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await app.updateComplete;
    const goal = app.querySelector('#goal');
    if (!(goal instanceof HTMLElement)) throw new Error('no target');
    const animate = vi.fn();
    goal.animate = animate;
    vi.spyOn(goal, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 40, 20)] as unknown as DOMRectList);

    app.notesOpen = true;
    await app.updateComplete;
    app.shadowRoot?.querySelector<HTMLButtonElement>('.dpk-element-comment-toggle')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await app.updateComplete;
    const overlay = app.shadowRoot?.querySelector<HTMLElement>('dpk-internal-element-comment-overlay');
    expect(overlay).not.toBeNull();

    const page = app.querySelector('dpk-page[name="doc"]');
    if (!(page instanceof HTMLElement)) throw new Error('no page');
    const panel = await shownCommentPanelOf(page);
    const label = panel.querySelector<HTMLButtonElement>('.item-target--link');
    if (!(label instanceof HTMLButtonElement)) throw new Error('the target is not a button');
    // The click is on the kit's chrome, which is drawn inside the page's area: it must
    // reach the card, not become a pick of the page underneath it.
    const click = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true });
    label.dispatchEvent(click);
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    expect(click.defaultPrevented).toBe(false);
    expect(overlay?.shadowRoot?.querySelector('.comment-pop')).toBeNull();
  });

  it('keeps an element comment of a page across a reload: its pin, its name and the move to it', async () => {
    const markup = `
      <script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="first" label="First">
        <dpk-view-plain><script type="application/json">{"title":"First","sections":[]}</script></dpk-view-plain>
      </dpk-page>
      <dpk-page name="second" label="Second">
        <dpk-view-plain><script type="application/json">{"title":"Second","sections":[]}</script>
          <section slot="main" id="second-main"><p>Body</p></section>
        </dpk-view-plain>
      </dpk-page>`;
    const mountApp = async (): Promise<AppElement> => {
      const app = document.createElement('dpk-app');
      if (!(app instanceof AppElement)) throw new Error('not upgraded');
      app.setAttribute('storage-key', 'element-comment-reload');
      const parsed = new DOMParser().parseFromString(markup, 'text/html');
      app.append(...Array.from(parsed.body.childNodes, (node) => node.cloneNode(true)));
      document.body.append(app);
      await app.api.ready;
      await app.updateComplete;
      app.api.navigate({ page: 'second' });
      await app.updateComplete;
      return app;
    };

    try {
      const first = await mountApp();
      // An element picked inside a page is stored with that page appended.
      expect(first.api.comment('node:#second-main > p "Body"@second', 'say what it does').ok).toBe(true);
      expect(first.api.actions.map((action) => action.target)).toEqual([
        { type: 'node', id: '#second-main > p "Body"@second' },
      ]);

      document.body.replaceChildren();
      const reloaded = await mountApp();
      expect(reloaded.api.comments).toHaveLength(1);
      const second = reloaded.querySelector('dpk-page[name="second"]');
      if (!(second instanceof HTMLElement)) throw new Error('no page');
      const paragraph = second.querySelector('#second-main > p');
      if (!(paragraph instanceof HTMLElement)) throw new Error('no element to pin');
      const animate = vi.fn();
      paragraph.animate = animate;
      vi.spyOn(paragraph, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 40, 20)] as unknown as DOMRectList);
      vi.spyOn(paragraph, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 40, 20));

      // The pin comes back on the element it was left on (the app owns the mode for its pages).
      reloaded.shadowRoot?.querySelector<HTMLButtonElement>('.dpk-element-comment-toggle')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await reloaded.updateComplete;
      const overlay = reloaded.shadowRoot?.querySelector<HTMLElement>('dpk-internal-element-comment-overlay');
      const pin = overlay?.shadowRoot?.querySelector<HTMLElement>('.dpk-pick-pin');
      expect(pin?.hidden).toBe(false);
      expect(pin?.textContent).toBe('1');

      // The card names the element, and moves to it.
      reloaded.notesOpen = true;
      await reloaded.updateComplete;
      const panel = await shownCommentPanelOf(second);
      expect(panel.querySelector('.item-target')?.textContent?.trim()).toBe('page › "Body"');
      const label = panel.querySelector<HTMLButtonElement>('.item-target--link');
      if (!(label instanceof HTMLButtonElement)) throw new Error('the target is not a button');
      label.click();
      await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    } finally {
      localStorage.clear();
    }
  });

  it('fires dpk-navigate on the board whose own navigation changed (#17)', async () => {
    const { page, first, second, seen } = await mountTwoPages();
    const firstEvents = seen(first);
    const secondEvents = seen(second);

    page.api.navigate({ 'first.note': 'paid' });
    expect(firstEvents).toEqual([{ navigation: { note: 'paid' } }]);
    expect(secondEvents).toEqual([]);
  });

  it('relays a board-initiated navigation back to the board (#17)', async () => {
    const { first, seen } = await mountTwoPages();
    const events = seen(first);

    (first as Board).api.navigate({ note: 'paid' });
    expect(events).toEqual([{ navigation: { note: 'paid' } }]);
  });

  it('relays a patch that moves this page while another one is shown (#17)', async () => {
    const { page, first, second, seen } = await mountTwoPages();
    const firstEvents = seen(first);
    const secondEvents = seen(second);

    page.api.navigate({ page: 'second', 'first.note': 'paid' });
    expect(firstEvents).toEqual([{ navigation: { note: 'paid' } }]);
    expect(secondEvents).toEqual([]);
  });

  it('relays a hash change to the page content it moves (#17)', async () => {
    const { first, second, seen } = await mountTwoPages();
    const firstEvents = seen(first);
    const secondEvents = seen(second);

    window.history.replaceState(null, '', '#page=first&first.note=refund');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(firstEvents).toEqual([{ navigation: { note: 'refund' } }]);
    expect(secondEvents).toEqual([]);
  });

  it('drops the work on a board that is taken away', async () => {
    const { page, pageOf, after } = await mount();
    after.api.comment('page:prototype', 'gone soon');
    pageOf('after').remove();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.updateComplete;
    expect(page.api.stale).toEqual([]);
    expect(page.api.comments).toEqual([]);
  });
  /** The sidebar's "+", which opens the popover of what a page can be added from. */
  const addButton = (page: AppElement): HTMLElement => {
    const element = page.renderRoot.querySelector('.dpk-page-add');
    if (!(element instanceof HTMLElement)) throw new Error('no "+" in the page sidebar');
    return element;
  };
  const pageTabs = (page: AppElement): HTMLElement[] =>
    Array.from(page.renderRoot.querySelectorAll<HTMLElement>('.dpk-page-tab'));
  /** Each page's name, as its tab carries it whether the sidebar is folded or expanded. */
  const tabLabels = (page: AppElement): string[] => pageTabs(page).map((tab) => tab.getAttribute('title') ?? '');
  const popover = (page: AppElement): Element | null => page.renderRoot.querySelector(`#${SWITCHER_ID}`);
  const removeButton = (page: AppElement, label: string): HTMLElement => {
    const element = Array.from(page.renderRoot.querySelectorAll<HTMLElement>('.dpk-page-tab-remove')).find(
      (candidate) => candidate.getAttribute('aria-label') === label,
    );
    if (!element) throw new Error(`no remove button for ${label}`);
    return element;
  };
  /** The page shown now, as its selected tab in the sidebar names it. */
  const shownPage = (page: AppElement): string => {
    const selected = pageTabs(page).filter((tab) => tab.getAttribute('aria-selected') === 'true');
    if (selected.length !== 1) throw new Error(`${selected.length} selected tabs`);
    return selected[0]?.getAttribute('title') ?? '';
  };

  it('adds a board from the "+" of the page sidebar as a change of the draft', async () => {
    const { page, pageOf, board, settle } = await mount();
    addButton(page).click();
    await page.updateComplete;
    page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
    await settle();
    expect(page.api.actions.map((action) => [action.type, action.target])).toEqual([
      ['ADD_PAGE', { type: 'app', id: 'app' }],
    ]);
    expect(page.api.navigation).toMatchObject({ page: 'usm' });
    const added = board('usm');
    expect(added.localName).toBe('dpk-view-usm');
    expect(pageOf('usm').hidden).toBe(false);
    // The draft named the page after the content it added, so the tab and the removal ask use that name.
    expect(shownPage(page)).toBe('User Story Mapping');
  });

  it('hands the focus back to the “+” when the add popover closes from inside', async () => {
    const { page, settle } = await mount();
    const add = addButton(page);
    add.click();
    await page.updateComplete;
    const rows = Array.from(
      page.renderRoot.querySelectorAll<HTMLElement>(`#${SWITCHER_ID} button.dpk-page-switcher-option`),
    );
    expect(deepActiveElement()).toBe(rows[0]);
    // Escape closes it, and the keyboard reader stays on the button they opened.
    rows[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await page.updateComplete;
    expect(popover(page)).toBeNull();
    expect(deepActiveElement()).toBe(add);
    // Picking a row does the same, and adds the page the row names.
    add.click();
    await page.updateComplete;
    page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
    await settle();
    expect(deepActiveElement()).toBe(add);
    expect(page.api.state.layout.map((entry) => entry.content)).toContain('usm');
    // A press outside is the reader moving on: it takes the focus where they went.
    add.click();
    await page.updateComplete;
    const elsewhere = page.querySelector<HTMLElement>('dpk-page');
    elsewhere?.focus();
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await page.updateComplete;
    expect(popover(page)).toBeNull();
    expect(deepActiveElement()).not.toBe(add);
  });

  it('moves between the add popover’s rows with the arrow keys, wrapping at either end', async () => {
    const { page } = await mount();
    addButton(page).click();
    await page.updateComplete;
    const rows = Array.from(
      page.renderRoot.querySelectorAll<HTMLElement>(`#${SWITCHER_ID} button.dpk-page-switcher-option`),
    );
    expect(rows.length).toBeGreaterThan(1);
    const focused = (): number => rows.indexOf(deepActiveElement() ?? document.body);
    // The popover opens on its first row.
    expect(focused()).toBe(0);
    const press = (key: string): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      (deepActiveElement() ?? document.body).dispatchEvent(event);
      return event;
    };
    press('ArrowDown');
    expect(focused()).toBe(1);
    press('ArrowUp');
    expect(focused()).toBe(0);
    // The ends wrap, as they do in the right-click menu, and the key is ours.
    expect(press('ArrowUp').defaultPrevented).toBe(true);
    expect(focused()).toBe(rows.length - 1);
    press('ArrowDown');
    expect(focused()).toBe(0);
    // A key the popover leaves alone still reaches the browser.
    expect(press('Tab').defaultPrevented).toBe(false);
  });

  it('offers the boards that stand on their own, and adds the picked board as a page', async () => {
    const { page, board, settle } = await mount();
    addButton(page).click();
    await page.updateComplete;
    for (const name of ['whiteboard', 'example-mapping', 'event-storming', 'kanban']) {
      expect(page.renderRoot.querySelector(`[data-key="content:board:${name}"]`)).not.toBeNull();
    }
    // A diagram that needs authored nodes is not an empty page anyone can start from.
    expect(page.renderRoot.querySelector('[data-key="content:board:er-diagram"]')).toBeNull();
    page.renderRoot.querySelector<HTMLElement>('[data-key="content:board:whiteboard"]')?.click();
    await settle();
    expect(page.api.actions.map((action) => [action.type, action.target])).toEqual([
      ['ADD_PAGE', { type: 'app', id: 'app' }],
    ]);
    expect(board('whiteboard').localName).toBe('dpk-board-whiteboard');
    expect(page.api.navigation).toMatchObject({ page: 'whiteboard' });
  });

  it('adds each hand-authorable board as a page of the app', async () => {
    const { page, board, settle } = await mount();
    for (const name of ['whiteboard', 'example-mapping', 'event-storming', 'kanban']) {
      addButton(page).click();
      await page.updateComplete;
      page.renderRoot.querySelector<HTMLElement>(`[data-key="content:board:${name}"]`)?.click();
      await settle();
      expect(board(name).localName).toBe(`dpk-board-${name}`);
    }
    expect(page.api.state.layout.map((entry) => entry.id)).toEqual([
      'before',
      'after',
      'whiteboard',
      'example-mapping',
      'event-storming',
      'kanban',
    ]);
  });

  it('offers a board whose entry is not loaded, so the pick can load it', async () => {
    const page = document.createElement('dpk-app-unloaded-board');
    if (!(page instanceof AppElement)) throw new Error('not upgraded');
    page.storage = 'memory';
    const script = document.createElement('script');
    script.type = 'application/json';
    script.textContent = '{"title":"Doc"}';
    page.append(script);
    document.body.append(page);
    await page.api.ready;
    await page.updateComplete;
    addButton(page).click();
    await page.updateComplete;
    // Its entry is a sibling of the running one, so the menu offers it.
    expect(page.renderRoot.querySelector('[data-key="content:board:unloaded-board"]')).not.toBeNull();
  });

  it('keeps the add popover open when focus leaves a row for nowhere and comes back inside (#86)', async () => {
    const { page } = await mount();
    addButton(page).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.updateComplete;
    // A row removed under the focus makes the browser fire `focusout` with no `relatedTarget`;
    // the focus the app then moves back into the popover must cancel the close it scheduled.
    const menu = popover(page);
    const row = page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]');
    menu?.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null, bubbles: true }));
    row?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 250));
    await page.updateComplete;
    expect(popover(page)).not.toBeNull();
    expect(page.renderRoot.querySelector('[data-key="content:view:usm"]')).not.toBeNull();
  });

  it('does not close the add popover when the pointer leaves it while focus stays inside (#86)', async () => {
    const { page } = await mount();
    addButton(page).click();
    // `#focusFirstSwitcherRowAfterUpdate` moves focus onto the popover's first row once it
    // renders. A `pointerleave` while that focus is still inside must not read as the pointer
    // truly leaving the menu. Flushing a macrotask here lets both the pending render and the
    // focus-after-update microtask settle before this is simulated.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.updateComplete;
    const focused = page.renderRoot.querySelector('[data-key="content:view:usm"]');
    expect((page.renderRoot as ShadowRoot).activeElement).toBe(focused);
    const menu = page.renderRoot.querySelector(`#${SWITCHER_ID}`);
    menu?.dispatchEvent(new Event('pointerleave'));
    await new Promise((resolve) => setTimeout(resolve, 250));
    await page.updateComplete;
    expect(popover(page)).not.toBeNull();
    expect(page.renderRoot.querySelector('[data-key="content:view:usm"]')).not.toBeNull();
  });

  it('starts a page the draft added from its empty base, without a base data error', async () => {
    const { page, board, settle } = await mount();
    addButton(page).click();
    await page.updateComplete;
    page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
    await settle();
    // Its content has no base JSON yet and must not report the absence it was
    // designed to start without.
    const usm = board('usm');
    expect(usm.shadowRoot?.querySelector('.dpk-banner')).toBeNull();
    expect(usm.api.state).toMatchObject({ activities: [] });
  });

  it('starts an app written without base JSON as untitled, without a base data error', async () => {
    const page = await mountMarkup(
      `<dpk-page name="ok" label="OK"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`,
    );
    expect(page.shadowRoot?.querySelector('.dpk-banner')).toBeNull();
    expect(page.api.state.title).toBe('Untitled document');
  });

  it('starts even when a page holds no view or board, and says why there', async () => {
    const page = await mountMarkup(`<script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="empty" label="Empty"></dpk-page>
      <dpk-page name="ok" label="OK"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`);
    const empty = page.querySelector<PageElement>('dpk-page[name="empty"]');
    if (empty === null) throw new Error('no page');
    expect(page.api.state.layout.map((entry) => entry.id)).toEqual(['empty', 'ok']);
    expect(empty.shadowRoot?.querySelector('.dpk-page-notice')?.textContent).toContain(coreMessages('en').pageEmpty);
  });

  it('starts even when a page names a tag nothing defines, and recovers when it arrives', async () => {
    const tag = 'dpk-view-late-plain';
    const page = await mountMarkup(`<script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="late" label="Late"><dpk-view-late-plain><script type="application/json">{"title":"Late","sections":[]}</script></dpk-view-late-plain></dpk-page>
      <dpk-page name="ok" label="OK"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`);
    const late = page.querySelector<PageElement>('dpk-page[name="late"]');
    if (late === null) throw new Error('no page');
    expect(late.shadowRoot?.querySelector('.dpk-page-notice')?.textContent).toContain(
      coreMessages('en').pageUnavailableHint(tag),
    );
    // The page takes its place, but its content has no base until its entry loads:
    // its state is left out rather than stood in for, so no definition reads a
    // blank object as one of its own.
    expect(page.api.state.layout.map((entry) => entry.id)).toEqual(['late', 'ok']);
    expect(page.api.state.pages['late']).toBeUndefined();
    customElements.define(tag, class extends DpkViewPlain {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.updateComplete;
    expect(late.contentState).toEqual({ status: 'ready' });
    expect(late.shadowRoot?.querySelector('.dpk-page-notice')).toBeNull();
    expect(page.api.state.pages['late']).toEqual({ title: 'Late', sections: [] });
  });

  it('keeps the page shown and its navigation when a page’s content arrives after the app starts', async () => {
    const tag = 'dpk-view-late-usm';
    const page = await mountMarkup(`<script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="scope" label="Scope"><dpk-view-late-usm><script type="application/json">{"title":"Map","activities":[{"id":"cancel","name":"Cancel","steps":[]}]}</script></dpk-view-late-usm></dpk-page>`);
    // Nothing has read the page yet, so it has no state at all: a story map's
    // navigation must not be handed a blank one while its content is on its way.
    expect(page.api.state.pages['scope']).toBeUndefined();
    expect(() => page.api.navigation).not.toThrow();
    expect(page.api.navigation).toMatchObject({ page: 'scope' });
    // The definition lands before the page has read its base: navigation is
    // resolved by that definition from here on, and the page shown stays the same.
    customElements.define(tag, class extends DpkViewUsm {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(() => page.api.navigation).not.toThrow();
    expect(page.api.navigation).toMatchObject({ page: 'scope' });
    expect(() => page.api.snapshot()).not.toThrow();
    await page.updateComplete;
    expect(page.api.state.pages['scope']).toMatchObject({ activities: [{ id: 'cancel' }] });
    expect(() => page.api.snapshot()).not.toThrow();
  });

  it('opens the settings with the language and theme when a page has no settings of its own', async () => {
    const page = await mountMarkup(`<script type="application/json">{"title":"Doc"}</script>
      <dpk-page name="board" label="Board"><dpk-board-example-mapping></dpk-board-example-mapping></dpk-page>`);
    page.openSettings();
    await page.updateComplete;
    const board = page.querySelector('dpk-page[name="board"]');
    if (board === null) throw new Error('no page');
    // One category, General.
    const settings = await shownSettingsOf(board);
    expect(settings.querySelectorAll('.nav-item')).toHaveLength(1);
    expect(settings.querySelectorAll('.dpk-settings-row')).toHaveLength(3);
    expect(settings.querySelector('.dpk-settings-row .dpk-lang-select')).not.toBeNull();
    const dark = settings.querySelector('[data-theme-choice="dark"]');
    if (!(dark instanceof HTMLElement)) throw new Error('no dark choice');
    dark.click();
    await page.updateComplete;
    expect(page.dataset['theme']).toBe('dark');
    await shownSettingsOf(board);
    expect(dark.getAttribute('aria-checked')).toBe('true');
  });

  it('takes an added board back with everything the draft says about it', async () => {
    const { page, board, settle } = await mount();
    addButton(page).click();
    await page.updateComplete;
    page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
    await settle();
    board('usm').api.comment('page:usm', 'scope first');
    await page.updateComplete;
    removeButton(page, 'Remove page "User Story Mapping"').click();
    await answerRemoval(page, 'confirm');
    await settle();
    expect(page.api.actions).toEqual([]);
    expect(page.querySelector('dpk-page[name="usm"]')).toBeNull();
    expect(page.api.navigation).toMatchObject({ page: 'before' });
  });

  it('removes a board of the page as a change of the draft', async () => {
    const { page, pageOf, settle } = await mount();
    removeButton(page, 'Remove page "After"').click();
    await page.updateComplete;
    expect(page.renderRoot.querySelector('dialog.dpk-confirm-dialog')?.textContent).toContain('Remove page "After"?');
    expect(page.api.actions).toEqual([]);
    await answerRemoval(page, 'confirm');
    await settle();
    expect(page.api.actions.map((action) => [action.type, action.payload])).toEqual([
      ['REMOVE_PAGE', { page: 'after' }],
    ]);
    expect(pageOf('after').hidden).toBe(true);
    // The addable templates still offer a "+", even down to one board.
    expect(tabLabels(page)).toEqual(['Before']);
    expect(addButton(page)).not.toBeNull();
  });

  it('keeps the page when the reader cancels the removal', async () => {
    const { page, settle } = await mount();
    removeButton(page, 'Remove page "After"').click();
    await answerRemoval(page, 'cancel');
    await settle();
    expect(page.api.actions).toEqual([]);
    expect(page.api.state.layout.map((entry) => entry.id)).toEqual(['before', 'after']);
  });

  it('marks the page it shows on its tab in the sidebar, while the title at the top of the sidebar names the document', async () => {
    const { page } = await mount();
    expect(shownPage(page)).toBe('Before');
    expect(page.renderRoot.querySelector('.dpk-page-nav-head h1.dpk-page-nav-title')?.textContent).toBe('Checkout');
    page.api.navigate({ page: 'after' });
    await page.updateComplete;
    expect(shownPage(page)).toBe('After');
  });

  it('reads as the template alone with one board: the sidebar still shows its tab, with no "×" or count', async () => {
    const page = document.createElement('dpk-app');
    if (!(page instanceof AppElement)) throw new Error('not upgraded');
    page.storage = 'memory';
    page.innerHTML = `<script type="application/json">{"title":"Checkout"}</script>
      <dpk-page name="only" label="Only"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`;
    document.body.append(page);
    await page.api.ready;
    await page.updateComplete;
    expect(tabLabels(page)).toEqual(['Only']);
    // One page is nothing to remove, and nothing to pick between.
    expect(page.renderRoot.querySelector('.dpk-page-tab-remove')).toBeNull();
    expect(page.renderRoot.querySelector('.dpk-page-tab-count')).toBeNull();
    addButton(page).click();
    await page.updateComplete;
    page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.updateComplete;
    expect(page.api.navigation).toMatchObject({ page: 'usm' });
  });

  it("draws no title bar and the screen's one floating menu, the sidebar naming the document and holding the bell, the gear and the theme, its page content keeping only its own bar", async () => {
    const page = document.createElement('dpk-app');
    if (!(page instanceof AppElement)) throw new Error('not upgraded');
    page.storage = 'memory';
    page.innerHTML = `<script type="application/json">{"title":"Checkout"}</script>
      <script type="application/json" data-dpk-changes>{"revision":"v1","changes":[{"title":"Changed"}]}</script>
      <dpk-page name="only" label="Only"><dpk-view-plain>
        <script type="application/json">{"title":"Only"}</script>
        <p slot="header" id="own-controls">own</p>
      </dpk-view-plain></dpk-page>`;
    document.body.append(page);
    await page.api.ready;
    await page.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.updateComplete;
    // The app draws one floating menu and no title bar; the page content inside it draws neither.
    expect(page.renderRoot.querySelector('.dpk-header')).toBeNull();
    expect(page.renderRoot.querySelector<HTMLElement>('.dpk-title-bar')?.hidden).toBe(true);
    expect(page.renderRoot.querySelectorAll('.dpk-floating-menu')).toHaveLength(1);
    expect(page.renderRoot.querySelector('.dpk-page-nav')).not.toBeNull();
    // The document's one title stands at the top of the sidebar.
    expect([...page.renderRoot.querySelectorAll('h1')].map((h1) => [h1.className, h1.textContent])).toEqual([
      ['dpk-page-nav-title', 'Checkout'],
    ]);
    expect(page.renderRoot.querySelector('.dpk-page-nav-head .dpk-page-nav-title')).not.toBeNull();
    // The sidebar holds the bell, the gear and the theme at its foot; the floating menu keeps none of them.
    const controls = page.renderRoot.querySelector('.dpk-page-nav .dpk-page-nav-controls');
    expect(controls?.querySelector('.dpk-bell')).not.toBeNull();
    expect(controls?.querySelector('.dpk-settings-trigger')).not.toBeNull();
    expect(controls?.querySelector('.dpk-theme-toggle')).not.toBeNull();
    const menu = page.renderRoot.querySelector('.dpk-floating-menu');
    expect(menu?.querySelector('.dpk-bell')).toBeNull();
    expect(menu?.querySelector('.dpk-settings-trigger')).toBeNull();
    expect(menu?.querySelector('.dpk-theme-toggle')).toBeNull();
    expect(page.renderRoot.querySelectorAll('.dpk-settings-trigger')).toHaveLength(1);
    expect(page.renderRoot.querySelectorAll('.dpk-theme-toggle')).toHaveLength(1);
    expect(page.renderRoot.querySelector('.dpk-lang-toggle')).toBeNull();

    const content = page.querySelector('dpk-page[name="only"] dpk-view-plain');
    const shadow = (content as HTMLElement).shadowRoot;
    expect(shadow?.querySelector('.dpk-title-bar')).toBeNull();
    expect(shadow?.querySelector('.dpk-floating-menu')).toBeNull();
    const bar = shadow?.querySelector('.dpk-board-bar');
    expect(bar?.hasAttribute('hidden')).toBe(false);
    expect(bar?.querySelector('h1')).toBeNull();
    expect(bar?.querySelector<HTMLSlotElement>('slot[name="header"]')?.assignedElements()).toEqual([
      content?.querySelector('#own-controls'),
    ]);
  });

  it('carries a direct child with slot="header" (not a page) into the title bar', async () => {
    const page = document.createElement('dpk-app');
    if (!(page instanceof AppElement)) throw new Error('not upgraded');
    page.storage = 'memory';
    page.innerHTML = `<script type="application/json">{"title":"Checkout"}</script>
      <a slot="header" id="repo-link" href="https://example.com">repo</a>
      <dpk-page name="only" label="Only"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`;
    document.body.append(page);
    await page.api.ready;
    await page.updateComplete;
    const link = page.querySelector('#repo-link');
    expect(link).not.toBeNull();
    const slot = page.renderRoot.querySelector<HTMLSlotElement>('.dpk-title-bar .dpk-header-slot slot[name="header"]');
    expect(slot).not.toBeNull();
    expect(slot?.assignedElements()).toEqual([link]);
    // Placed in the pages column beside the sidebar, not above the sidebar.
    expect(page.renderRoot.querySelector('.dpk-app-column > .dpk-title-bar')).not.toBeNull();
    // Not read as a board: the page's only board is still the template, and the
    // link is never offered in the sidebar or counted in its layout.
    expect(page.api.state.layout.map((entry) => entry.id)).toEqual(['only']);
  });

  it('names a page after the document or its ordinal until its author names it, and never offers an excluded template', async () => {
    const page = document.createElement('dpk-app');
    if (!(page instanceof AppElement)) throw new Error('not upgraded');
    page.storage = 'memory';
    page.innerHTML = `<script type="application/json">{"title":"Checkout"}</script>
      <dpk-page name="only"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`;
    document.body.append(page);
    await page.api.ready;
    await page.updateComplete;
    expect(tabLabels(page)).toEqual(['Checkout']);
    expect(popover(page)).toBeNull();
    addButton(page).click();
    await page.updateComplete;
    expect(popover(page)).not.toBeNull();
    expect(addButton(page).getAttribute('aria-expanded')).toBe('true');
    expect(page.renderRoot.querySelector('[data-key="content:view:task-board"]')).toBeNull();
    page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await page.updateComplete;
    expect(page.api.navigation).toMatchObject({ page: 'usm' });
    expect(popover(page)).toBeNull();
    // A page the draft added is named; the author named it when they picked its content.
    expect(tabLabels(page)).toEqual(['Checkout', 'User Story Mapping']);
    expect(shownPage(page)).toBe('User Story Mapping');
  });

  describe('names the pages of the sidebar', () => {
    /** The document's title, the label a page was given, or the ordinal a nameless one falls back to. */
    it('keeps a label that happens to be the content’s own name', async () => {
      const page = await mountMarkup(`<script type="application/json">{"title":"Checkout"}</script>
        <dpk-page name="only" label="Plain"><dpk-view-plain><script type="application/json">{"title":"Plain"}</script></dpk-view-plain></dpk-page>`);
      expect(tabLabels(page)).toEqual(['Plain']);
    });

    it('falls back to the document title for a first page whose author named none', async () => {
      const page = await mountMarkup(`<script type="application/json">{"title":"Checkout"}</script>
        <dpk-page name="only"><dpk-view-plain><script type="application/json">{"title":"Plain"}</script></dpk-view-plain></dpk-page>`);
      expect(tabLabels(page)).toEqual(['Checkout']);
    });

    it.each([
      ['both, the same string', 'label="Process"', 'heading="Process"', 'Process'],
      ['only the label', 'label="Process"', '', 'Process'],
      ['only the heading', '', 'heading="Process"', 'Process'],
    ])('names a board page after %s', async (_, pageAttributes, boardAttributes, expected) => {
      const page = await mountMarkup(`<script type="application/json">{"title":"Doc"}</script>
        <dpk-page name="first" label="First"><dpk-view-plain><script type="application/json">{"title":"First"}</script></dpk-view-plain></dpk-page>
        <dpk-page name="board" ${pageAttributes}><dpk-board-example-mapping ${boardAttributes}></dpk-board-example-mapping></dpk-page>`);
      expect(tabLabels(page)).toEqual(['First', expected]);
    });

    it('falls back to the ordinal for a page past the first whose author named none', async () => {
      const page = await mountMarkup(`<script type="application/json">{"title":"Doc"}</script>
        <dpk-page name="first" label="First"><dpk-view-plain><script type="application/json">{"title":"First"}</script></dpk-view-plain></dpk-page>
        <dpk-page name="board"><dpk-board-example-mapping></dpk-board-example-mapping></dpk-page>`);
      expect(tabLabels(page)).toEqual(['First', 'Page 2']);
    });
  });

  describe('rename the page in place from its row', () => {
    /** The row's name is edited only on request: the expanded sidebar lists the pages as links until then. */
    const expandSidebar = async (page: AppElement): Promise<void> => {
      const toggle = page.renderRoot.querySelector<HTMLElement>('.dpk-page-nav-toggle');
      if (!toggle) throw new Error('no sidebar toggle');
      if (toggle.getAttribute('aria-expanded') === 'false') toggle.click();
      await page.updateComplete;
    };

    it('lists the pages as links until the reader asks to rename one', async () => {
      const { page, shadow } = await mount();
      await expandSidebar(page);
      expect(page.renderRoot.querySelector('#dpk-page-list dpk-inline-edit')).toBeNull();
      shadow('.dpk-page-tab[data-page="after"]').click();
      await page.updateComplete;
      // A row brings the reader to its page; it does not put its name in an input.
      expect(page.api.navigation).toMatchObject({ page: 'after' });
      expect(page.renderRoot.querySelector('#dpk-page-list dpk-inline-edit')).toBeNull();
    });

    it('offers the rename of the row the reader right-clicks', async () => {
      const { page } = await mount();
      await expandSidebar(page);
      await openRowMenu(page, 'after');
      expect(menuItems(page)).toContain('Rename');
      expect(page.renderRoot.querySelector('#dpk-page-list dpk-inline-edit')).toBeNull();
    });

    it('renames the page of the row the menu was opened on, and the row is a link again after it', async () => {
      const { page } = await mount();
      await expandSidebar(page);
      await openRowMenu(page, 'after');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'after');
      expect(input.value).toBe('After');
      // The whole name is taken, so the first keystroke replaces it.
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'After'.length]);
      input.value = 'Later';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
      await page.updateComplete;
      expect(page.api.actions.map((action) => [action.type, action.payload])).toEqual([
        ['RENAME_PAGE', { page: 'after', label: 'Later' }],
      ]);
      expect(
        page.renderRoot.querySelector('.dpk-page-tab-item[data-page="after"] .dpk-page-tab-label')?.textContent?.trim(),
      ).toBe('Later');
      expect(page.renderRoot.querySelector('#dpk-page-list dpk-inline-edit')).toBeNull();
      // The focus stays on the row it renamed, not on the page body.
      expect(deepActiveElement()?.getAttribute('data-page')).toBe('after');
    });

    it('names the tab of a page whose markup named none after the reader renames it', async () => {
      const page = await mountMarkup(`<script type="application/json">{"title":"Doc"}</script>
        <dpk-page name="first" label="First"><dpk-view-plain><script type="application/json">{"title":"First"}</script></dpk-view-plain></dpk-page>
        <dpk-page name="second"><dpk-view-plain><script type="application/json">{"title":"Second"}</script></dpk-view-plain></dpk-page>`);
      expect(tabLabels(page)).toEqual(['First', 'Page 2']);
      await expandSidebar(page);
      await openRowMenu(page, 'second');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'second');
      input.value = 'Later';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
      await page.updateComplete;
      // The page element still carries no `label` of its own: the draft's name is what the tab reads.
      expect(tabLabels(page)).toEqual(['First', 'Later']);
    });

    it('opens the sidebar for a rename asked from the folded one', async () => {
      const { page } = await mount();
      expect(page.renderRoot.querySelector('#dpk-page-list')?.hasAttribute('data-expanded')).toBe(false);
      await openRowMenu(page, 'before');
      await chooseMenuItem(page, 'Rename');
      expect(page.renderRoot.querySelector('#dpk-page-list')?.hasAttribute('data-expanded')).toBe(true);
      expect(rowField(page, 'before').value).toBe('Before');
    });

    it('keeps a board added just before: renaming it must not drop its ADD_PAGE', async () => {
      const { page, pageOf, settle } = await mount();
      addButton(page).click();
      await page.updateComplete;
      page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
      await settle();
      await expandSidebar(page);
      await openRowMenu(page, 'usm');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'usm');
      input.value = 'Roadmap';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
      await settle();
      expect(page.api.actions.map((action) => action.type)).toEqual(['ADD_PAGE', 'RENAME_PAGE']);
      expect(pageOf('usm').hidden).toBe(false);
    });

    it('takes the rename back with the page it renamed', async () => {
      const { page, settle } = await mount();
      addButton(page).click();
      await page.updateComplete;
      page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
      await settle();
      await expandSidebar(page);
      await openRowMenu(page, 'usm');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'usm');
      input.value = 'Roadmap';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
      await settle();
      expect(page.api.actions.map((action) => action.type)).toEqual(['ADD_PAGE', 'RENAME_PAGE']);
      await expandSidebar(page);
      removeButton(page, 'Remove page "Roadmap"').click();
      await answerRemoval(page, 'confirm');
      await settle();
      // Not the rename either: it shares the app-wide target with every other page,
      // so only its payload says it is this page's.
      expect(page.api.actions).toEqual([]);
    });

    it('commits a rename on Enter, recorded in the draft and undoable', async () => {
      const { page } = await mount();
      await expandSidebar(page);
      await openRowMenu(page, 'before');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'before');
      input.value = 'Checkout flow';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
      await page.updateComplete;
      expect(shownPage(page)).toBe('Checkout flow');
      expect(page.api.actions.map((action) => [action.type, action.payload])).toEqual([
        ['RENAME_PAGE', { page: 'before', label: 'Checkout flow' }],
      ]);
      expect(page.controller.undo()).toBe(true);
      await page.updateComplete;
      expect(shownPage(page)).toBe('Before');
    });

    it('commits a rename on blur', async () => {
      const { page } = await mount();
      await expandSidebar(page);
      await openRowMenu(page, 'before');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'before');
      input.value = 'Renamed on blur';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new FocusEvent('blur'));
      await new Promise<void>((resolve) => queueMicrotask(() => resolve()));
      await page.updateComplete;
      expect(shownPage(page)).toBe('Renamed on blur');
      expect(page.api.actions.map((action) => action.type)).toEqual(['RENAME_PAGE']);
      expect(page.renderRoot.querySelector('#dpk-page-list dpk-inline-edit')).toBeNull();
    });

    it('cancels on Escape, leaving the draft untouched and the row a link', async () => {
      const { page } = await mount();
      await expandSidebar(page);
      await openRowMenu(page, 'before');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'before');
      input.value = 'Should not stick';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
      await page.updateComplete;
      expect(shownPage(page)).toBe('Before');
      expect(page.api.actions).toEqual([]);
      expect(page.renderRoot.querySelector('#dpk-page-list dpk-inline-edit')).toBeNull();
      expect(deepActiveElement()?.getAttribute('data-page')).toBe('before');
    });
  });

  describe("the settings show a page's own sections", () => {
    const USM_BASE = `<script type="application/json">${JSON.stringify({
      activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
      statuses: [
        { id: 'idea', name: 'Idea' },
        { id: 'done', name: 'Done', tone: 'green' },
      ],
      stories: [{ id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1', statusId: 'done' }],
    })}</script>`;

    const mountUsm = async () => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      page.innerHTML = `<dpk-page name="map" label="Map"><dpk-view-usm>${USM_BASE}</dpk-view-usm></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      const view = page.querySelector('dpk-view-usm');
      if (!(view instanceof HTMLElement)) throw new Error('no usm');
      const map = page.querySelector('dpk-page[name="map"]');
      if (map === null) throw new Error('no page');
      /** The element the statuses section renders itself into, inside the settings dialog. */
      const sectionHost = async (): Promise<HTMLElement> => {
        await page.updateComplete;
        const found = (await shownSettingsOf(map)).querySelector('dpk-internal-usm-settings-section');
        if (!(found instanceof HTMLElement)) throw new Error('no settings section element');
        return found;
      };
      const section = async (): Promise<HTMLElement> => {
        const found = (await sectionHost()).shadowRoot?.querySelector('[data-testid="usm-statuses"]');
        if (!(found instanceof HTMLElement)) throw new Error('no statuses section');
        return found;
      };
      return { page, map, view: view as HTMLElement & { openSettings(id?: string): void }, section, sectionHost };
    };

    const rows = (section: HTMLElement): (string | null)[] =>
      [...section.querySelectorAll('[data-status]')].map((row) => row.getAttribute('data-status'));

    // The page only takes its part of the state in after the app's render.
    it('redraws the section when a status is added from inside the open settings', async () => {
      const { page, map, view, section } = await mountUsm();
      view.openSettings('statuses');
      await page.updateComplete;
      const shown = await section();
      expect(rows(shown)).toEqual(['idea', 'done']);
      const add = [...shown.querySelectorAll('button')].at(-1);
      if (add === undefined) throw new Error('no add button');
      add.click();
      expect(page.api.actions.map((action) => action.type)).toEqual(['ADD_STATUS']);
      // No reopen: the same dialog, the same category, one more row.
      await page.updateComplete;
      expect(rows(await section())).toHaveLength(3);
      expect(
        (await shownSettingsOf(map)).querySelector('.nav-item[aria-current="true"]')?.getAttribute('data-section'),
      ).toBe('statuses');
    });

    // The section's markup is rendered by the view but drawn in the dialog's
    // shadow root, which has none of the view's styles: it is put in an element
    // that owns its shadow root and its CSS.
    it('puts the section markup in its own element, not in the dialog root', async () => {
      const { page, map, view, sectionHost } = await mountUsm();
      view.openSettings('statuses');
      await page.updateComplete;
      const host = await sectionHost();
      expect((await shownSettingsOf(map)).querySelector('[data-testid="usm-statuses"]')).toBeNull();
      expect(host.shadowRoot?.querySelector('[data-testid="usm-statuses"]')).not.toBeNull();
    });

    it("opens a status's icon menu in the settings dialog", async () => {
      const { page, view, section, sectionHost } = await mountUsm();
      view.openSettings('statuses');
      await page.updateComplete;
      const shown = await section();
      const trigger = shown.querySelector('[data-status="idea"] [data-icon-trigger]');
      if (!(trigger instanceof HTMLElement)) throw new Error('no icon trigger');
      trigger.click();
      await page.updateComplete;
      expect((await sectionHost()).shadowRoot?.querySelector('#icon-menu')).not.toBeNull();
      expect(
        (await section()).querySelector('[data-status="idea"] [data-icon-trigger]')?.getAttribute('aria-expanded'),
      ).toBe('true');
    });

    it('redraws the section when a status is renamed from inside the open settings', async () => {
      const { page, view, section } = await mountUsm();
      view.openSettings('statuses');
      await page.updateComplete;
      const shown = await section();
      const name = shown.querySelector('[data-status="idea"] dpk-inline-edit');
      if (!(name instanceof HTMLElement)) throw new Error('no name editor');
      name.dispatchEvent(
        new CustomEvent('dpk-commit', { detail: { value: 'Exploring' }, bubbles: true, composed: true }),
      );
      await page.updateComplete;
      expect(page.api.actions.map((action) => action.type)).toEqual(['SET_STATUS_NAME']);
      const renamed = (await section()).querySelector('[data-status="idea"] dpk-inline-edit');
      expect((renamed as (HTMLElement & { value: string }) | null)?.value).toBe('Exploring');
    });
  });

  describe('page-nav="none"', () => {
    it('draws no sidebar, "+" or title, and keeps the bell, the gear and the theme in the floating menu', async () => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      page.pageNav = 'none';
      page.innerHTML = `<script type="application/json">{"title":"Catalog"}</script>
        <script type="application/json" data-dpk-changes>{"revision":"v1","changes":[{"title":"Changed"}]}</script>
        <dpk-page name="catalog"><dpk-view-plain><script type="application/json">{"title":"Catalog"}</script></dpk-view-plain></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      expect(page.renderRoot.querySelector('.dpk-page-nav')).toBeNull();
      expect(page.renderRoot.querySelector('.dpk-page-add')).toBeNull();
      expect(page.renderRoot.querySelector('.dpk-page-list-resizer')).toBeNull();
      // With no sidebar the app names the document nowhere: it draws no title bar either.
      expect(page.renderRoot.querySelector('h1')).toBeNull();
      expect(page.renderRoot.querySelector<HTMLElement>('.dpk-title-bar')?.hidden).toBe(true);
      const menu = page.renderRoot.querySelector('.dpk-floating-menu');
      expect(menu?.querySelector('.dpk-bell')).not.toBeNull();
      expect(menu?.querySelector('.dpk-settings-trigger')).not.toBeNull();
      expect(menu?.querySelector('.dpk-theme-toggle')).not.toBeNull();
      expect(page.renderRoot.querySelector('.dpk-page-nav-controls')).toBeNull();
    });
  });

  describe('the folded page sidebar (page-nav absent or "sidebar")', () => {
    const TWO_PAGES = `<script type="application/json">{"title":"Checkout"}</script>
      <dpk-page name="before" label="Before"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>
      <dpk-page name="after" label="After"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`;

    const mountNav = async (pageNav?: string, storageKey?: string): Promise<AppElement> => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      if (storageKey === undefined) page.storage = 'memory';
      else page.setAttribute('storage-key', storageKey);
      page.hash = 'off';
      if (pageNav !== undefined) page.pageNav = pageNav;
      page.innerHTML = TWO_PAGES;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      return page;
    };
    const tabs = (page: AppElement): HTMLElement[] =>
      Array.from(page.renderRoot.querySelectorAll<HTMLElement>('#dpk-page-list [role="tab"]'));
    const selected = (page: AppElement): (string | undefined)[] =>
      tabs(page)
        .filter((tab) => tab.getAttribute('aria-selected') === 'true')
        .map((tab) => tab.dataset['page']);
    const nav = (page: AppElement): HTMLElement | null => page.renderRoot.querySelector<HTMLElement>('.dpk-page-nav');
    const toggle = (page: AppElement): HTMLElement => {
      const element = page.renderRoot.querySelector<HTMLElement>('.dpk-page-nav-toggle');
      if (!element) throw new Error('no sidebar toggle');
      return element;
    };
    const labels = (page: AppElement): (string | undefined)[] =>
      Array.from(
        page.renderRoot.querySelectorAll<HTMLElement>('#dpk-page-list .dpk-page-tab-item .dpk-page-tab-label'),
        (label) => (label instanceof DpkInlineEdit ? label.value : label.textContent?.trim()),
      );

    afterEach(() => localStorage.clear());

    it.each([undefined, 'sidebar', 'header'])('draws the sidebar folded under page-nav=%s', async (pageNav) => {
      const page = await mountNav(pageNav);
      expect(nav(page)).not.toBeNull();
      expect(nav(page)?.hasAttribute('data-expanded')).toBe(false);
      expect(page.renderRoot.querySelector('.dpk-page-nav-frame')?.hasAttribute('data-expanded')).toBe(false);
      expect(toggle(page).getAttribute('aria-expanded')).toBe('false');
      expect(toggle(page).getAttribute('aria-label')).toBe('Expand the page list');
      expect(page.renderRoot.querySelector('.dpk-page-list-resizer')).toBeNull();
      // Folded, each tab still names its page, for the tooltip and assistive technology.
      expect(tabs(page).map((tab) => tab.getAttribute('title'))).toEqual(['Before', 'After']);
      // Folded, no name is edited in place.
      expect(page.renderRoot.querySelector('#dpk-page-list dpk-inline-edit')).toBeNull();
    });

    it('switches on a click', async () => {
      const page = await mountNav('sidebar');
      expect(selected(page)).toEqual(['before']);
      // Folded, the title is hidden from sight but stays the page's h1.
      expect(nav(page)?.querySelector('.dpk-page-nav-head h1.dpk-page-nav-title')?.textContent).toBe('Checkout');
      tabs(page)[1]?.click();
      await page.updateComplete;
      expect(page.api.navigation).toMatchObject({ page: 'after' });
      expect(selected(page)).toEqual(['after']);
    });

    it('moves to a page with the arrow keys, Home and End', async () => {
      const page = await mountNav('sidebar');
      const press = async (key: string): Promise<void> => {
        tabs(page)[0]?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        await page.updateComplete;
      };
      await press('ArrowDown');
      expect(selected(page)).toEqual(['after']);
      await press('Home');
      expect(selected(page)).toEqual(['before']);
      await press('End');
      expect(selected(page)).toEqual(['after']);
      await press('ArrowUp');
      expect(selected(page)).toEqual(['before']);
    });

    it("counts each page's pending changes on its tab", async () => {
      const page = await mountNav('sidebar');
      const count = (name: string): string | undefined =>
        page.renderRoot.querySelector(`[data-page="${name}"] .dpk-page-tab-count`)?.textContent?.trim();
      expect(count('after')).toBeUndefined();
      const content = page.querySelector('dpk-page[name="after"] > dpk-view-prototype');
      if (!isBoard(content)) throw new Error('no page content');
      content.api.comment('page:prototype', 'Tighten this');
      await page.updateComplete;
      expect(count('after')).toBe('1');
      expect(count('before')).toBeUndefined();
    });

    it('keeps the renamed-in-place name of a page short of its count', async () => {
      const page = await mountNav('sidebar');
      const digits = (name: string): string | undefined =>
        page.renderRoot
          .querySelector(`[data-page="${name}"]`)
          ?.closest<HTMLElement>('.dpk-page-tab-item')
          ?.style.getPropertyValue('--dpk-page-tab-count-digits') || undefined;
      expect(digits('after')).toBeUndefined();
      const content = page.querySelector('dpk-page[name="after"] > dpk-view-prototype');
      if (!isBoard(content)) throw new Error('no page content');
      for (let index = 0; index < 10; index += 1) content.api.comment('page:prototype', `Note ${index}`);
      await page.updateComplete;
      expect(digits('after')).toBe('2');
      expect(digits('before')).toBeUndefined();
    });

    it('adds a page from the "+" under the tabs, its popover taking the focus', async () => {
      const page = await mountNav('sidebar');
      const add = page.renderRoot.querySelector<HTMLElement>('#dpk-page-list .dpk-page-add');
      expect(add?.getAttribute('aria-controls')).toBe(SWITCHER_ID);
      add?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.updateComplete;
      const rows = Array.from(
        page.renderRoot.querySelectorAll<HTMLElement>(`#${SWITCHER_ID} .dpk-page-switcher-option`),
      );
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.getAttribute('role') === 'menuitem')).toBe(true);
      expect(rows.every((row) => row.dataset['key']?.startsWith('content:'))).toBe(true);
      expect((page.renderRoot as ShadowRoot).activeElement).toBe(rows[0]);
      page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.updateComplete;
      expect(page.api.actions.map((action) => action.type)).toEqual(['ADD_PAGE']);
      expect(selected(page)).toEqual(['usm']);
      expect(page.renderRoot.querySelector(`#${SWITCHER_ID}`)).toBeNull();
    });

    it('removes a page from the "×" of its tab, once the reader confirms', async () => {
      const page = await mountNav('sidebar');
      const remove = page.renderRoot.querySelector<HTMLElement>('.dpk-page-tab-remove[data-page="after"]');
      expect(remove?.getAttribute('aria-label')).toBe('Remove page "After"');
      remove?.click();
      await answerRemoval(page, 'cancel');
      expect(page.api.actions).toEqual([]);
      expect(labels(page)).toEqual(['Before', 'After']);

      page.renderRoot.querySelector<HTMLElement>('.dpk-page-tab-remove[data-page="after"]')?.click();
      await answerRemoval(page, 'confirm');
      expect(page.api.actions.map((action) => [action.type, action.payload])).toEqual([
        ['REMOVE_PAGE', { page: 'after' }],
      ]);
      expect(labels(page)).toEqual(['Before']);
      expect(page.renderRoot.querySelector('.dpk-page-tab-remove')).toBeNull();
    });

    it('expands with its toggle, renames the page shown in place there, and folds back', async () => {
      const page = await mountNav('sidebar');
      toggle(page).click();
      await page.updateComplete;
      expect(nav(page)?.hasAttribute('data-expanded')).toBe(true);
      expect(toggle(page).getAttribute('aria-expanded')).toBe('true');
      expect(toggle(page).getAttribute('aria-label')).toBe('Collapse the page list');
      expect(page.renderRoot.querySelector('.dpk-page-list-resizer')).not.toBeNull();

      await openRowMenu(page, 'before');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'before');
      input.value = 'Checkout flow';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
      await page.updateComplete;
      expect(page.api.actions.map((action) => [action.type, action.payload])).toEqual([
        ['RENAME_PAGE', { page: 'before', label: 'Checkout flow' }],
      ]);
      expect(labels(page)).toEqual(['Checkout flow', 'After']);

      toggle(page).click();
      await page.updateComplete;
      expect(nav(page)?.hasAttribute('data-expanded')).toBe(false);
      expect(page.renderRoot.querySelector('.dpk-page-list-resizer')).toBeNull();
    });

    it("remembers the reader's fold for the same document", async () => {
      const first = await mountNav('sidebar', 'nav-fold');
      toggle(first).click();
      await first.updateComplete;
      expect(Object.keys(localStorage).filter((key) => key.endsWith('nav-fold:page-nav-expanded'))).toHaveLength(1);
      first.remove();

      const second = await mountNav('sidebar', 'nav-fold');
      expect(toggle(second).getAttribute('aria-expanded')).toBe('true');
      expect(nav(second)?.hasAttribute('data-expanded')).toBe(true);
    });
  });

  describe('page-nav="sidebar-wide"', () => {
    const LONG = 'Refund rules and the exceptions the checkout has to carry';
    const THREE_PAGES = `<dpk-page name="before" label="Before"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>
      <dpk-page name="after" label="After"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>
      <dpk-page name="notes" label="${LONG}"><dpk-view-plain><script type="application/json">{}</script></dpk-view-plain></dpk-page>
      <script type="application/json">{"title":"Checkout"}</script>`;

    const mountWide = async (
      pageNav = 'sidebar-wide',
      storageKey?: string,
      storage?: string,
      markup = THREE_PAGES,
    ): Promise<AppElement> => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      if (storageKey === undefined) page.storage = storage ?? 'memory';
      else {
        page.setAttribute('storage-key', storageKey);
        if (storage !== undefined) page.storage = storage;
      }
      page.hash = 'off';
      page.pageNav = pageNav;
      const parsed = new DOMParser().parseFromString(markup, 'text/html');
      page.append(...Array.from(parsed.body.childNodes, (node) => node.cloneNode(true)));
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      return page;
    };
    const rows = (page: AppElement): HTMLElement[] =>
      Array.from(page.renderRoot.querySelectorAll<HTMLElement>('#dpk-page-list [role="tab"]'));
    const selected = (page: AppElement): (string | undefined)[] =>
      rows(page)
        .filter((row) => row.getAttribute('aria-selected') === 'true')
        .map((row) => row.dataset['page']);
    const labels = (page: AppElement): (string | undefined)[] =>
      Array.from(
        page.renderRoot.querySelectorAll<HTMLElement>('#dpk-page-list .dpk-page-tab-item .dpk-page-tab-label'),
        (label) => (label instanceof DpkInlineEdit ? label.value : label.textContent?.trim()),
      );
    const resizer = (page: AppElement): HTMLElement => {
      const edge = page.renderRoot.querySelector<HTMLElement>('.dpk-page-list-resizer');
      if (edge === null) throw new Error('no resizer');
      return edge;
    };
    const body = (page: AppElement): HTMLElement => {
      const box = page.renderRoot.querySelector<HTMLElement>('.dpk-app-body');
      if (box === null) throw new Error('no body');
      return box;
    };
    const width = (page: AppElement): string => body(page).style.getPropertyValue('--dpk-page-list-width');
    const press = (target: HTMLElement, key: string, shiftKey = false): void => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
    };
    const pointer = (target: HTMLElement, type: string, clientX: number): void => {
      target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX, bubbles: true }));
    };

    afterEach(() => localStorage.clear());

    beforeEach(() => {
      if (!('setPointerCapture' in HTMLElement.prototype)) {
        Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { configurable: true, value: () => {} });
      }
    });

    it('starts the sidebar expanded, one row per page, and switches on a click', async () => {
      const page = await mountWide();
      expect(page.renderRoot.querySelector('.dpk-page-nav-frame')?.hasAttribute('data-expanded')).toBe(true);
      expect(page.renderRoot.querySelector('.dpk-page-nav-toggle')?.getAttribute('aria-expanded')).toBe('true');
      expect(labels(page)).toEqual(['Before', 'After', LONG]);
      expect(selected(page)).toEqual(['before']);
      expect(page.renderRoot.querySelector('.dpk-page-nav-head h1.dpk-page-nav-title')?.textContent).toBe('Checkout');

      rows(page)[1]?.click();
      await page.updateComplete;
      expect(page.api.navigation).toMatchObject({ page: 'after' });
      expect(selected(page)).toEqual(['after']);
    });

    it('moves to a page with the arrow keys, Home and End', async () => {
      const page = await mountWide();
      const step = async (key: string): Promise<void> => {
        rows(page)[0]?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        await page.updateComplete;
      };
      await step('ArrowDown');
      expect(selected(page)).toEqual(['after']);
      await step('End');
      expect(selected(page)).toEqual(['notes']);
      await step('Home');
      expect(selected(page)).toEqual(['before']);
      await step('ArrowUp');
      expect(selected(page)).toEqual(['before']);
    });

    it("counts each page's pending changes on its row", async () => {
      const page = await mountWide();
      const count = (name: string): string | undefined =>
        page.renderRoot.querySelector(`#dpk-page-list [data-page="${name}"] .dpk-page-tab-count`)?.textContent?.trim();
      expect(count('after')).toBeUndefined();
      const content = page.querySelector('dpk-page[name="after"] > dpk-view-prototype');
      if (!isBoard(content)) throw new Error('no page content');
      content.api.comment('page:prototype', 'Tighten this');
      await page.updateComplete;
      expect(count('after')).toBe('1');
      expect(count('before')).toBeUndefined();
    });

    it('adds a page from the "+", which names what it does in the column', async () => {
      const page = await mountWide();
      const add = page.renderRoot.querySelector<HTMLElement>('#dpk-page-list .dpk-page-add');
      expect(add?.querySelector('.dpk-page-tab-label')?.textContent).toBe('Add a page');
      add?.click();
      await page.updateComplete;
      page.renderRoot.querySelector<HTMLElement>('[data-key="content:view:usm"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.updateComplete;
      expect(page.api.actions.map((action) => action.type)).toEqual(['ADD_PAGE']);
      expect(selected(page)).toEqual(['usm']);
      expect(page.renderRoot.querySelector('#dpk-page-switcher-menu')).toBeNull();
    });

    it('removes a page from the "×" of its row, once the reader confirms', async () => {
      const page = await mountWide();
      page.renderRoot.querySelector<HTMLElement>('#dpk-page-list .dpk-page-tab-remove[data-page="after"]')?.click();
      await answerRemoval(page, 'confirm');
      expect(page.api.actions.map((action) => [action.type, action.payload])).toEqual([
        ['REMOVE_PAGE', { page: 'after' }],
      ]);
      expect(labels(page)).toEqual(['Before', LONG]);
    });

    it('renames the page shown in place, on its row', async () => {
      const page = await mountWide();
      await openRowMenu(page, 'before');
      await chooseMenuItem(page, 'Rename');
      const input = rowField(page, 'before');
      input.value = 'Checkout flow';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
      await page.updateComplete;
      expect(page.api.actions.map((action) => [action.type, action.payload])).toEqual([
        ['RENAME_PAGE', { page: 'before', label: 'Checkout flow' }],
      ]);
      expect(labels(page)).toEqual(['Checkout flow', 'After', LONG]);
    });

    it('keeps the whole of a long name in the row title, since the row cuts it to one line', async () => {
      const page = await mountWide();
      expect(rows(page)[2]?.getAttribute('title')).toBe(LONG);
      await openRowMenu(page, 'notes');
      await chooseMenuItem(page, 'Rename');
      const shown = page.renderRoot.querySelector('.dpk-page-tab-item[data-page="notes"] dpk-inline-edit');
      expect(shown?.getAttribute('title')).toBe(LONG);
    });

    it('draws no column under page-nav="none"', async () => {
      const page = await mountWide('none');
      expect(page.renderRoot.querySelector('#dpk-page-list')).toBeNull();
      expect(page.renderRoot.querySelector('.dpk-page-list-resizer')).toBeNull();
    });

    it('leaves the folded sidebar of page-nav="sidebar" without a resizable edge', async () => {
      const page = await mountWide('sidebar');
      expect(page.renderRoot.querySelector('#dpk-page-list')?.hasAttribute('data-expanded')).toBe(false);
      expect(page.renderRoot.querySelector('.dpk-page-list-resizer')).toBeNull();
    });

    it('lists a document of one page as one row, with no "×" to remove it', async () => {
      const page = await mountWide(
        'sidebar-wide',
        undefined,
        undefined,
        `<dpk-page name="only" label="Only"><dpk-view-plain><script type="application/json">{}</script></dpk-view-plain></dpk-page>
         <script type="application/json">{"title":"One page"}</script>`,
      );
      expect(rows(page)).toHaveLength(1);
      expect(page.renderRoot.querySelector('#dpk-page-list .dpk-page-tab-remove')).toBeNull();
    });

    describe('the width of the column', () => {
      it('starts at the default width, with an edge that names what it controls', async () => {
        const page = await mountWide();
        const edge = resizer(page);
        expect(edge.getAttribute('role')).toBe('separator');
        expect(edge.getAttribute('aria-orientation')).toBe('vertical');
        expect(edge.getAttribute('aria-valuemin')).toBe('160');
        expect(edge.getAttribute('aria-valuemax')).toBe('400');
        expect(edge.getAttribute('aria-valuenow')).toBe('220');
        expect(edge.getAttribute('aria-label')).toBe('Resize the page list');
        const column = page.renderRoot.querySelector(`#${edge.getAttribute('aria-controls') ?? ''}`);
        expect(column?.classList.contains('dpk-page-nav')).toBe(true);
        expect(width(page)).toBe('220px');
      });

      it('widens and narrows from the keyboard, and returns to the default on a double-click', async () => {
        const page = await mountWide();
        press(resizer(page), 'ArrowRight');
        await page.updateComplete;
        expect(resizer(page).getAttribute('aria-valuenow')).toBe('236');
        expect(width(page)).toBe('236px');

        press(resizer(page), 'ArrowRight', true);
        await page.updateComplete;
        expect(width(page)).toBe('300px');

        press(resizer(page), 'Home');
        await page.updateComplete;
        expect(width(page)).toBe('160px');

        press(resizer(page), 'End');
        await page.updateComplete;
        expect(width(page)).toBe('400px');

        resizer(page).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        await page.updateComplete;
        expect(width(page)).toBe('220px');
      });

      it('follows a pointer drag on the edge until the pointer is released', async () => {
        const page = await mountWide();
        const edge = resizer(page);
        pointer(edge, 'pointerdown', 260);
        pointer(edge, 'pointermove', 360);
        await page.updateComplete;
        expect(width(page)).toBe('320px');
        expect(body(page).hasAttribute('data-resizing')).toBe(true);

        pointer(edge, 'pointerup', 360);
        pointer(edge, 'pointermove', 500);
        await page.updateComplete;
        expect(width(page)).toBe('320px');
        expect(body(page).hasAttribute('data-resizing')).toBe(false);
      });

      it('keeps the width within its bounds while dragging', async () => {
        const page = await mountWide();
        pointer(resizer(page), 'pointerdown', 200);
        pointer(resizer(page), 'pointermove', 2000);
        await page.updateComplete;
        expect(width(page)).toBe('400px');
      });

      it('stops resizing when the pointer is released outside the edge', async () => {
        const page = await mountWide();
        pointer(resizer(page), 'pointerdown', 200);
        document.body.dispatchEvent(
          new PointerEvent('pointermove', { pointerId: 1, button: 0, clientX: 2000, bubbles: true }),
        );
        await page.updateComplete;
        expect(width(page)).toBe('400px');
        expect(body(page).hasAttribute('data-resizing')).toBe(true);

        document.body.dispatchEvent(
          new PointerEvent('pointerup', { pointerId: 1, button: 0, clientX: 2000, bubbles: true }),
        );
        await page.updateComplete;
        expect(body(page).hasAttribute('data-resizing')).toBe(false);
      });

      it("remembers the reader's width for the same document", async () => {
        const first = await mountWide('sidebar-wide', 'nav-width');
        press(resizer(first), 'End');
        await first.updateComplete;
        expect(localStorage.getItem('dev-process-kit:sidebar-width:nav-width:page-list')).toBe('400');
        first.remove();

        const second = await mountWide('sidebar-wide', 'nav-width');
        expect(resizer(second).getAttribute('aria-valuenow')).toBe('400');
        expect(width(second)).toBe('400px');
      });

      it.each(['memory', 'off'])('keeps the width to the page load with storage="%s"', async (storage) => {
        const page = await mountWide('sidebar-wide', 'nav-width', storage);
        press(resizer(page), 'End');
        await page.updateComplete;
        expect(width(page)).toBe('400px');
        const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index) ?? '');
        expect(keys.filter((key) => key.includes('sidebar-width'))).toEqual([]);
      });
    });
  });

  describe('hash="off"', () => {
    const USM = `<script type="application/json">${JSON.stringify({
      title: 'Map',
      activities: [
        { id: 'cancel', name: 'Cancel', steps: [{ id: 'find', name: 'Find the order' }] },
        { id: 'refund', name: 'Refund', steps: [{ id: 'see', name: 'See the refund' }] },
      ],
    })}</script>`;

    /** A page content draws its navigation as `hashFor` links; a tab is one of them. */
    const mountUsm = async (): Promise<{ app: AppElement; usm: DpkViewUsm }> => {
      window.location.hash = '#foo=bar';
      const app = document.createElement('dpk-app');
      if (!(app instanceof AppElement)) throw new Error('not upgraded');
      app.storage = 'memory';
      app.hash = 'off';
      app.innerHTML = `<dpk-page name="scope" label="Scope"><dpk-view-usm>${USM}</dpk-view-usm></dpk-page>`;
      document.body.append(app);
      await app.api.ready;
      await app.updateComplete;
      const usm = app.querySelector('dpk-view-usm');
      if (!(usm instanceof DpkViewUsm)) throw new Error('not upgraded');
      await usm.api.ready;
      await usm.updateComplete;
      return { app, usm };
    };

    it('leaves location.hash untouched; boards still switch in memory', async () => {
      window.location.hash = '#foo=bar';
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      page.hash = 'off';
      page.innerHTML = `<dpk-page name="before" label="Before"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>
        <dpk-page name="after" label="After"><dpk-view-prototype>${BASE}</dpk-view-prototype></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      expect(window.location.hash).toBe('#foo=bar');
      expect(page.api.navigation).toMatchObject({ page: 'before' });
      page.api.navigate({ page: 'after' });
      await page.updateComplete;
      expect(page.api.navigation).toMatchObject({ page: 'after' });
      expect(window.location.hash).toBe('#foo=bar');
    });

    it('switches a tab of a page content from its link', async () => {
      const { app, usm } = await mountUsm();
      const tab = (name: string): HTMLAnchorElement | null =>
        usm.shadowRoot?.querySelector<HTMLAnchorElement>(`a[role="tab"][data-tab="${name}"]`) ?? null;
      expect(tab('map')?.getAttribute('aria-selected')).toBe('true');

      tab('list')?.click();
      await app.updateComplete;
      await usm.updateComplete;

      expect(tab('list')?.getAttribute('aria-selected')).toBe('true');
      expect(app.api.navigation).toMatchObject({ page: 'scope', 'scope.tab': 'list' });
      expect(window.location.hash).toBe('#foo=bar');
    });
  });

  describe('questions a board asks', () => {
    const grillOf = (questions: unknown): string =>
      `<script type="application/json" data-dpk-grill>${JSON.stringify(questions)}</script>`;
    const mountAsking = async () => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      page.innerHTML = `<script type="application/json">{"title":"Checkout"}</script>
        ${grillOf({ questions: [{ id: 'release', title: 'Which release?' }] })}
        <dpk-page name="before" label="Before"><dpk-view-plain>
          <script type="application/json">{"title":"Before"}</script>
          ${grillOf({
            questions: [
              { id: 'retry', title: 'Retry twice?', options: [{ id: 'key', label: 'Idempotency key' }] },
              { id: 'notify', title: 'Who hears of it?' },
            ],
          })}
          <section slot="main"><p data-grill-questions="Q1 Q2">Payment</p></section>
        </dpk-view-plain></dpk-page>
        <dpk-page name="after" label="After"><dpk-view-plain>
          <script type="application/json">{"title":"After"}</script>
          ${grillOf({ questions: [{ id: 'retry', title: 'Retry after the change?' }] })}
          <section slot="main"><p data-grill-questions="Q1">Payment</p></section>
        </dpk-view-plain></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      await page.updateComplete;
      return page;
    };
    const toggle = (page: AppElement) =>
      page.renderRoot.querySelector('.dpk-review-toggle[data-section="questions"] .dpk-review-badge');

    it('asks every board’s questions with the page’s own, qualified by board', async () => {
      const page = await mountAsking();
      expect(page.api.snapshot().grill.questions.map((question) => [question.id, question.ref])).toEqual([
        ['release', 'Q1'],
        ['retry@before', 'Q1@before'],
        ['notify@before', 'Q2@before'],
        ['retry@after', 'Q1@after'],
      ]);
      expect(toggle(page)?.textContent).toBe('0/4');
    });

    it('reads a mark inside a board as that board’s question, labelled as the mark writes it', async () => {
      const page = await mountAsking();
      const badges = queryAllDeep(page, '.dpk-grill-badge').map((badge) => [
        badge.textContent?.trim(),
        badge.getAttribute('data-question'),
      ]);
      expect(badges).toEqual([
        ['Q1', 'retry@before'],
        ['Q2', 'notify@before'],
        ['Q1', 'retry@after'],
      ]);
    });

    it('lays a badge on a card a board renders from its data', async () => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      const board = {
        columns: [{ id: 'todo', label: 'Todo', cards: [{ id: 'stock', title: 'Only in stock', questions: 'Q1' }] }],
      };
      page.innerHTML = `<script type="application/json">{"title":"Checkout"}</script>
        <dpk-page name="rules" label="Rules"><dpk-board-kanban>
          <script type="application/json">${JSON.stringify(board)}</script>
          ${grillOf({ questions: [{ id: 'reserve', title: 'Hold stock?' }] })}
        </dpk-board-kanban></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      for (let i = 0; i < 4; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        await page.updateComplete;
      }
      const badges = queryAllDeep(page, '.dpk-grill-badge').map((badge) => badge.textContent?.trim());
      expect(badges).toEqual(['Q1']);
    });

    it('stops asking the questions of a board the draft removes', async () => {
      const page = await mountAsking();
      page.api.dispatch({ type: 'REMOVE_PAGE', target: { type: 'app', id: 'app' }, payload: { page: 'after' } });
      await page.updateComplete;
      await page.updateComplete;
      expect(page.api.snapshot().grill.questions.map((question) => question.id)).toEqual([
        'release',
        'retry@before',
        'notify@before',
      ]);
      expect(toggle(page)?.textContent).toBe('0/3');
    });

    it('records an answer on the page, and keeps it out of the board’s part', async () => {
      const page = await mountAsking();
      expect(
        page.api.dispatch({
          type: 'answer',
          target: { type: 'grill', id: 'retry@before' },
          payload: { kind: 'option', optionId: 'key' },
        }),
      ).toMatchObject({ ok: true });
      await page.updateComplete;
      expect(page.api.snapshot().answers).toEqual({ 'retry@before': { kind: 'option', optionId: 'key' } });
      expect(toggle(page)?.textContent).toBe('1/4');
      const before = page.querySelector('dpk-page[name="before"] > *');
      expect(isBoard(before) ? before.api.actions : null).toEqual([]);
      const brief = page.api.exportBrief();
      expect(brief).toContain('`grill:retry@before`');
      expect(page.api.comment('grill:notify@before', 'Ask the seller too')).toMatchObject({ ok: true });
      expect(page.api.stale).toEqual([]);
      expect(page.api.exportBrief()).toContain('grill:notify@before');
      expect(brief).toContain('A question `grill:<id>@<page>` comes from the `data-dpk-grill` block of that page');
    });
  });

  describe('a comment on a target a board’s own component registers (#99)', () => {
    it('stops reading it as target-missing once that component’s commentTargets catch up', async () => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      page.innerHTML = `<script type="application/json">{"title":"Checkout"}</script>
        <dpk-page name="catalog"><dpk-view-plain>
          <script type="application/json">{"title":"Catalog"}</script>
          <dpk-commentable slot="main">
            <p data-dpk-item="risk:timeout">Timeout risk</p>
          </dpk-commentable>
        </dpk-view-plain></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      const commentable = page.querySelector('dpk-commentable');
      if (commentable === null) throw new Error('no commentable');
      // `<dpk-commentable>` reports no targets until it has an `id`, so a comment on the ref it
      // will eventually own reads as target-missing right after mount.
      expect(page.api.comment('element:risks/risk/timeout@catalog', 'check this')).toMatchObject({ ok: true });
      await page.updateComplete;
      expect(page.api.stale.map((entry) => entry.action.target)).toEqual([
        { type: 'element', id: 'risks/risk/timeout@catalog' },
      ]);
      commentable.id = 'risks';
      await (commentable as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      await page.updateComplete;
      expect(page.api.stale).toEqual([]);
    });
  });

  describe('what a page’s content sees (#24, #23, #29)', () => {
    const mountPrototype = async (): Promise<{ page: AppElement; content: Board }> => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      page.innerHTML = `<script type="application/json">{"title":"Screens"}</script>
        <dpk-page name="screens"><dpk-view-prototype><script type="application/json">${JSON.stringify({
          title: 'Screens',
          apps: [
            {
              id: 'app',
              name: 'App',
              screens: [{ id: 's1', title: 'S1', previews: [{ id: 'p1', viewport: 'desktop' }] }],
            },
          ],
          activities: [
            {
              id: 'a',
              name: 'Activity',
              stories: [{ id: 's', name: 'Story', steps: [{ id: 'one', name: 'One', panes: [{ screen: 's1' }] }] }],
            },
          ],
        })}</script></dpk-view-prototype></dpk-page>`;
      document.body.append(page);
      const content = page.querySelector('dpk-page[name="screens"] > *');
      if (!isBoard(content)) throw new Error('no content');
      return { page, content };
    };

    it('answers api.ready with the navigation the app has already applied (#24)', async () => {
      window.history.replaceState(null, '', '#page=screens&screens.activity=a&screens.story=s&screens.step=one');
      const { content } = await mountPrototype();
      // Read at the moment `ready` answers, not the empty default a content starts
      // with before its page hands it its state.
      const navigation = await content.api.ready.then(() => content.api.navigation);
      expect(navigation).toMatchObject({ activity: 'a', story: 's', step: 'one' });
    });

    it('derives an element action from a provider inside a page’s view (#29)', async () => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      page.innerHTML = `<script type="application/json">{"title":"Topics"}</script>
        <dpk-page name="catalog"><dpk-view-plain><script type="application/json">{"title":"Catalog"}</script>
          <dpk-test-topic-provider slot="main" id="topics"></dpk-test-topic-provider>
        </dpk-view-plain></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      const provider = page.querySelector<TestTopicProvider>('dpk-test-topic-provider');
      if (provider === null) throw new Error('no provider');

      expect(
        page.api.dispatch({
          type: 'ADD_TOPIC',
          target: 'element:topics/card/root@catalog',
          payload: { label: 'New' },
        }),
      ).toMatchObject({ ok: true });
      // The app has to derive with the result the page's provider reports, or its
      // review lists the action as target-missing.
      await new Promise((resolve) => setTimeout(resolve, 0));
      await page.updateComplete;
      expect(provider.elementActions).toHaveLength(1);
      expect(page.api.stale).toEqual([]);
      expect(page.api.exportBrief()).not.toContain('Not applicable');
    });

    it('reports a change log inside a page, instead of reading it where nothing can show it (#23)', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      page.innerHTML = `<script type="application/json">{"title":"Doc"}</script>
        <dpk-page name="catalog"><dpk-view-plain><script type="application/json">{"title":"Catalog"}</script>
          <script type="application/json" data-dpk-changes>{"revision":"v1","changes":[{"title":"Changed"}]}</script>
        </dpk-view-plain></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      expect(warn.mock.calls.some(([message]) => String(message).includes('change log inside <dpk-page>'))).toBe(true);
      warn.mockRestore();
    });
  });

  describe('a change notice’s Show', () => {
    /**
     * A task board page, whose content draws one design at a time and keeps the
     * tabs it does not show in the tree.
     */
    const mountBoard = async (target: string) => {
      const page = document.createElement('dpk-app');
      if (!(page instanceof AppElement)) throw new Error('not upgraded');
      page.storage = 'memory';
      const log = { revision: 'v1', changes: [{ id: 'change', title: 'Changed', target }] };
      const data = {
        designs: [
          { id: 'paging', title: 'Paging', body: 'One.' },
          { id: 'ops', title: 'Ops', body: 'Two.' },
        ],
        questions: [{ id: 'deadline', title: 'When?', assumption: 'Soon.' }],
      };
      page.innerHTML = `<script type="application/json">{"title":"Doc"}</script>
        <script type="application/json" data-dpk-changes>${JSON.stringify(log)}</script>
        <dpk-page name="tasks" label="Tasks"><dpk-view-task-board><script type="application/json">${JSON.stringify(data)}</script></dpk-view-task-board></dpk-page>`;
      document.body.append(page);
      await page.api.ready;
      await page.updateComplete;
      const board = page.querySelector<HTMLElement & { updateComplete: Promise<unknown> }>('dpk-view-task-board');
      if (board === null || board.shadowRoot === null) throw new Error('no task board');
      const root = board.shadowRoot;
      const settle = async (): Promise<void> => {
        await new Promise((resolve) => setTimeout(resolve, 0));
        await board.updateComplete;
        await page.updateComplete;
      };
      await settle();
      return { page, root, settle };
    };

    const shownTab = (root: ShadowRoot): string | null =>
      root.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('data-tab') ?? null;

    it('opens the tab the target sits in, inside the page that holds it', async () => {
      const { page, root, settle } = await mountBoard('question:deadline@tasks');
      expect(page.api.navigation).toMatchObject({ page: 'tasks' });
      expect(shownTab(root)).toBe('designs');
      await showChange(page);
      await settle();
      expect(shownTab(root)).toBe('questions');
    });

    it('opens a part the content has not drawn yet, which no element could ask it to show', async () => {
      const { page, root, settle } = await mountBoard('design:ops@tasks');
      // The board draws one design at a time: the other one has no element to reveal.
      expect(root.querySelector('[data-design="ops"]')).toBeNull();
      const shown = await showChange(page);
      await settle();
      expect(shown?.getAttribute('data-design')).toBe('ops');
      expect(root.querySelector('[data-design-item="ops"]')?.getAttribute('aria-current')).toBe('true');
    });
  });

  describe('a page takes its content’s actions into its own draft', () => {
    const USM = `<script type="application/json">${JSON.stringify({
      activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
      stories: [{ id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1' }],
    })}</script>`;

    type UsmView = HTMLElement & {
      readonly api: { readonly navigation: Readonly<Record<string, string>>; dispatch(input: unknown): unknown };
      closePanel(): void;
    };

    const mountUsm = async () => {
      const app = document.createElement('dpk-app');
      if (!(app instanceof AppElement)) throw new Error('not upgraded');
      app.storage = 'memory';
      app.innerHTML = `<dpk-page name="map" label="Map"><dpk-view-usm>${USM}</dpk-view-usm></dpk-page>`;
      document.body.append(app);
      await app.api.ready;
      await app.updateComplete;
      const map = app.querySelector<PageElement>('dpk-page[name="map"]');
      const view = app.querySelector<UsmView>('dpk-view-usm');
      if (map === null || view === null || view.shadowRoot === null) throw new Error('no usm page');
      const settle = async (): Promise<void> => {
        await app.updateComplete;
        await new Promise((resolve) => setTimeout(resolve, 0));
        await app.updateComplete;
      };
      await settle();
      return { app, map, view, root: view.shadowRoot, settle };
    };

    it('records an activity and a step it adds as applicable changes, with no unsupported badge', async () => {
      const { app, view, settle } = await mountUsm();
      // The page element connects after the app's draft starts; its actions are
      // still the page's own, not a vocabulary the app froze before it arrived.
      view.api.dispatch({ type: 'ADD_ACTIVITY', target: 'page:usm', payload: { id: 'a2', name: 'A2' } });
      view.api.dispatch({ type: 'ADD_STEP', target: 'activity:a2', payload: { id: 's3', name: 'S3' } });
      await settle();

      expect(app.api.stale).toEqual([]);
      expect(app.api.state.pages['map']).toMatchObject({
        activities: [{ id: 'a1' }, { id: 'a2', steps: [{ id: 's3' }] }],
      });
      // The change log draws the badge from the same derivation.
      const log = await shownLogOf(app);
      expect(log.querySelectorAll('.stale-badge')).toHaveLength(0);
      expect(log.querySelectorAll('.item')).toHaveLength(2);
    });

    it('opens the detail of a story it added a moment ago, from that story’s card', async () => {
      const { app, map, view, root, settle } = await mountUsm();
      (root.querySelector('.add-cell') as HTMLElement).click();
      await settle();

      const added = (app.api.state.pages['map'] as { stories: readonly { id: string }[] }).stories.find((story) =>
        story.id.startsWith('new-story'),
      );
      if (added === undefined) throw new Error('the story was not added');
      expect(view.api.navigation['story']).toBe(added.id);

      map.closePanel();
      await settle();
      expect(map.panelOpen).toBe(false);

      (root.querySelector(`dpk-internal-usm-story-card[data-story="${added.id}"]`) as HTMLElement).click();
      await settle();

      expect(map.panelOpen).toBe(true);
      expect(map.panelSection).toBe('detail');
      const frame = map.shadowRoot?.querySelector('dpk-internal-layout-panel');
      const detail = frame?.shadowRoot?.querySelector('dpk-internal-usm-story-detail');
      expect(detail?.shadowRoot?.querySelector('[data-testid="usm-story-detail"]')?.getAttribute('data-story')).toBe(
        added.id,
      );
    });
  });
});

describe('AppElement styles', () => {
  const flatten = (styles: unknown): unknown[] => (Array.isArray(styles) ? styles.flatMap(flatten) : [styles]);

  it('adopts the context-menu styles, so a divider is a rule and not a stray dot', () => {
    expect(flatten(AppElement.styles)).toContain(contextMenuStyles);
  });

  // `static styles` replaces the inherited set: without the menu's own sheet the
  // app's menu renders unstyled.
  it.each([['the floating menu', floatingMenuStyles, '.dpk-floating-menu']])(
    'adopts the styles for %s, which it draws itself',
    (_label, styles, selector) => {
      expect(flatten(AppElement.styles)).toContain(styles);
      const cssText = (styles as unknown as { cssText: string }).cssText;
      expect(cssText).toContain(`${selector} {`);
    },
  );

  // A card that hangs off the window's edge is unreadable, and a column menu
  // always sits against one: its cards go to the page's side, and the nudge the
  // controller measures rides the translate the card is drawn with.
  it('puts a hover card on the page side of a menu docked to an edge, with room for the nudge', () => {
    const menu = (floatingMenuStyles as unknown as { cssText: string }).cssText;
    expect(menu).toContain(".dpk-floating-menu[data-edge='right'] .dpk-chrome-action[data-tooltip]::after {");
    expect(menu).toContain(".dpk-floating-menu[data-edge='left'] .dpk-chrome-action[data-tooltip]::after {");
    const chrome = flatten(chromeStyles)
      .map((sheet) => (sheet as { cssText?: string }).cssText ?? '')
      .join('');
    expect(chrome).toContain('translate: var(--dpk-tip-shift-x, 0px) var(--dpk-tip-shift-y, 0px);');
  });

  // The title bar is the shell's, and the app owns it on every page: without the
  // chrome styles' own sheet it draws unstyled next to the page content.
  it('adopts the chrome styles, which the title bar it owns is drawn with', () => {
    const cssText = (styles: unknown): string => (styles as { cssText?: string }).cssText ?? '';
    const shellSheet = flatten(chromeStyles).find((sheet) => cssText(sheet).includes('.dpk-title-bar {'));
    expect(shellSheet).toBeDefined();
    expect(flatten(AppElement.styles)).toContain(shellSheet);
  });
});
