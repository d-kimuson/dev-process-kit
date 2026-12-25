// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DpkCommentPanel } from '../components/comment-panel';
import type { DpkInternalLayoutSidebar } from './layouts/sidebar/element';

import { panelMessages } from '../components/comment-panel/messages';
import { prototypeDefinitionFor } from '../views/prototype/definition';
import { DpkViewPrototype } from '../views/prototype/element';
import { prototypeMessages } from '../views/prototype/messages';
import { COMMENT_ACTION } from './action';
import { shownCommentPanelOf, shownLogOf } from './layouts/review/element.testing';
import { shownSettingsOf } from './layouts/settings/element.testing';
import { sidebarMessages } from './layouts/sidebar/messages';
import { DEFAULT_SIDEBAR_LAYOUT, FOLD_BUTTON, SIDEBAR_WIDTH, type SidebarLayout } from './layouts/sidebar/model';
import { coreMessages } from './messages';
import '../index';

const base = {
  title: 'Demo',
  apps: [
    {
      id: 'web',
      name: 'Web',
      screens: [
        {
          id: 'landing',
          title: 'LP',
          previews: [{ id: 'landing-mobile', kind: 'browser', viewport: 'mobile' }],
        },
        {
          id: 'google-auth',
          title: 'Google auth',
          previews: [
            { id: 'auth-mobile', kind: 'browser', viewport: 'mobile' },
            { id: 'auth-desktop', kind: 'browser', viewport: 'desktop' },
          ],
        },
      ],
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
          steps: [
            { id: 'landing', name: 'Landing', panes: [{ screen: 'landing' }] },
            { id: 'google-auth', name: 'Google auth', panes: [{ screen: 'google-auth' }] },
          ],
        },
      ],
    },
  ],
};

const mount = (hash = '', attributes = ''): DpkViewPrototype => {
  window.location.hash = hash;
  document.body.innerHTML = `
    <dpk-view-prototype storage="memory" ${attributes}>
      <script type="application/json">${JSON.stringify(base)}</script>
      <div slot="preview" data-preview-id="landing-mobile"><p id="landing-body">hello</p></div>
      <div slot="preview" data-preview-id="auth-mobile"><p id="auth-body">auth</p></div>
      <div slot="preview" data-preview-id="auth-desktop"><p id="auth-desktop-body">auth wide</p></div>
    </dpk-view-prototype>`;
  return document.querySelector('dpk-view-prototype') as DpkViewPrototype;
};

/** The label an orphaned preview is gathered under, absent while every preview has its metadata. */
const orphansLabel = (el: DpkViewPrototype): string | null =>
  el.shadowRoot?.querySelector('.dpk-orphans .dpk-label')?.textContent?.trim() ?? null;

const settle = async (el: DpkViewPrototype): Promise<void> => {
  await el.api.ready;
  await el.updateComplete;
  await Promise.resolve();
  await el.updateComplete;
};

/** A template whose own sidebar is on the right; the fixture states the side itself, so the tests depend on no template's layout. */
class DpkViewRightSidebar extends DpkViewPrototype {
  protected override get sidebarLayout(): SidebarLayout {
    return { side: 'right', defaultWidth: DEFAULT_SIDEBAR_LAYOUT.defaultWidth };
  }
}

if (!customElements.get('dpk-view-right-sidebar')) {
  customElements.define('dpk-view-right-sidebar', DpkViewRightSidebar);
}

const mountRightSidebar = (): DpkViewPrototype => {
  document.body.innerHTML = `
    <dpk-view-right-sidebar storage="memory">
      <script type="application/json">${JSON.stringify(base)}</script>
    </dpk-view-right-sidebar>`;
  return document.querySelector('dpk-view-right-sidebar') as DpkViewPrototype;
};

describe('<dpk-view-prototype>', () => {
  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  it('leaves location.hash alone under hash="off"', async () => {
    const el = mount('#foo=bar', 'hash="off"');
    await settle(el);
    expect(location.hash).toBe('#foo=bar');
    expect(el.api.navigation).toMatchObject({ step: 'landing' });
    el.api.navigate({ step: 'google-auth' });
    await el.updateComplete;
    expect(el.api.navigation).toMatchObject({ step: 'google-auth' });
    expect(location.hash).toBe('#foo=bar');
  });

  it('takes no undo shortcut while inert', async () => {
    const el = mount();
    await settle(el);
    const undo = vi.spyOn(el.controller, 'undo');
    document.body.setAttribute('inert', '');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(undo).not.toHaveBeenCalled();
    document.body.removeAttribute('inert');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(undo).toHaveBeenCalledOnce();
  });

  it('reads base data, renders the tree and canonically syncs the URL', async () => {
    const el = mount();
    await settle(el);
    expect(el.dataset['template']).toBe('prototype');
    expect(el.api.state.title).toBe('Demo');
    expect(el.shadowRoot?.querySelectorAll('.step-link')).toHaveLength(2);
    expect(el.shadowRoot?.querySelectorAll('.nav .dpk-rich-select')).toHaveLength(2);
    expect(location.hash).toBe('#activity=onboarding&preview=landing-mobile&step=landing&story=account');
  });

  it('keeps the base JSON out of the rendering and exposes it read-only', async () => {
    const el = mount();
    await settle(el);
    expect(el.api.base.activities).toHaveLength(1);
    expect(el.shadowRoot?.querySelector('script')).toBeNull();
  });

  it('routes light DOM previews into the frame slot for their preview id', async () => {
    const el = mount();
    await settle(el);
    const landing = el.querySelector('[data-preview-id="landing-mobile"]');
    expect(landing?.getAttribute('slot')).toBe('preview:landing-mobile');
    const frames = el.shadowRoot?.querySelectorAll('figure.frame') ?? [];
    expect(frames).toHaveLength(1);
    expect(el.shadowRoot?.querySelector('slot[name="preview:landing-mobile"]')).not.toBeNull();
  });

  it('renders both preview frames of the current step after navigation', async () => {
    const el = mount();
    await settle(el);
    el.api.navigate({ step: 'google-auth' });
    await settle(el);
    expect(el.shadowRoot?.querySelectorAll('.tab')).toHaveLength(2);
    expect(el.shadowRoot?.querySelectorAll('figure.frame')).toHaveLength(1);
    expect(location.hash).toBe('#activity=onboarding&preview=auth-mobile&step=google-auth&story=account');
    expect(el.shadowRoot?.querySelector('.frame .dpk-browser-frame-url')?.textContent ?? '').toContain('auth-mobile');

    expect(orphansLabel(el)).toBeNull();

    el.api.navigate({ preview: 'auth-desktop' });
    await settle(el);
    expect(el.shadowRoot?.querySelector('.frame')?.getAttribute('data-viewport')).toBe('desktop');
    expect(el.shadowRoot?.querySelector('.tab[data-current="true"]')?.textContent?.trim()).toBe('desktop');
    expect(orphansLabel(el)).toBeNull();
    expect(location.hash).toContain('preview=auth-desktop');
  });

  it('gathers the previews no metadata names in an area that says so in the reader’s language', async () => {
    document.body.innerHTML = `
      <dpk-view-prototype storage="memory" lang="ja">
        <script type="application/json">${JSON.stringify(base)}</script>
        <div slot="preview" data-preview-id="landing-mobile"><p>hello</p></div>
        <div slot="preview" data-preview-id="ghost"><p id="ghost-body">ghost</p></div>
      </dpk-view-prototype>`;
    const el = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settle(el);
    const orphans = el.shadowRoot?.querySelector('.dpk-orphans');
    expect(orphans?.querySelector('.dpk-label')?.textContent).toBe(coreMessages('ja').previewsWithoutMetadata);
    expect(orphans?.textContent?.trim()).toBe(coreMessages('ja').previewsWithoutMetadata);
  });

  it('navigates with the hash instead of draft actions', async () => {
    const el = mount();
    await settle(el);
    el.api.navigate({ step: 'google-auth' });
    await settle(el);
    expect(el.api.actions).toHaveLength(0);
    expect(el.api.navigation['step']).toBe('google-auth');
  });

  it('publishes current issues and navigation through the same snapshot subscription', async () => {
    const el = mount();
    await settle(el);
    const snapshots: ReturnType<typeof el.api.snapshot>[] = [];
    const unsubscribe = el.api.subscribe((snapshot) => snapshots.push(snapshot));
    el.api.dispatch({ type: 'SET_STEP_NAME', target: 'landing', payload: {} });
    expect(snapshots.at(-1)?.issues.length).toBeGreaterThan(0);
    el.api.dispatch({ type: 'SET_STEP_NAME', target: 'landing', payload: { name: 'Updated' } });
    expect(snapshots.at(-1)?.issues).toEqual([]);
    el.api.navigate({ step: 'google-auth' });
    expect(snapshots.at(-1)?.navigation['step']).toBe('google-auth');
    unsubscribe();
    const count = snapshots.length;
    el.api.navigate({ step: 'landing' });
    expect(snapshots).toHaveLength(count);
  });

  it('resolves a deep link that only carries the step id', async () => {
    const el = mount('#step=google-auth');
    await settle(el);
    expect(el.api.navigation).toMatchObject({
      activity: 'onboarding',
      story: 'account',
      step: 'google-auth',
    });
  });

  it('dispatches draft actions and re-renders the review in the side panel', async () => {
    const el = mount();
    await settle(el);
    el.api.dispatch({
      type: 'SET_STEP_NAME',
      target: 'landing',
      payload: { name: 'LP' },
    });
    await settle(el);
    expect(el.api.state.activities[0]?.stories[0]?.steps[0]?.name).toBe('LP');
    el.shadowRoot?.querySelector<HTMLElement>('.dpk-review-toggle[data-section="changes"]')?.click();
    await settle(el);
    expect(el.logOpen).toBe(true);
    expect((await shownLogOf(el)).querySelectorAll('.item')).toHaveLength(1);
  });

  it('navigates from `data-dpk-navigate` clicks inside preview content', async () => {
    const el = mount();
    await settle(el);
    const trigger = document.createElement('a');
    trigger.setAttribute('data-dpk-navigate', 'step=google-auth');
    el.querySelector('[data-preview-id="landing-mobile"]')?.append(trigger);
    trigger.click();
    await settle(el);
    expect(location.hash).toContain('step=google-auth');
  });

  it('comments on the whole page by default and on the current step when attached', async () => {
    const el = mount();
    await settle(el);
    el.requestComment('page:prototype');
    await settle(el);
    const composer = await shownCommentPanelOf(el);
    const panel = composer.host as DpkCommentPanel;

    const submit = async (text: string): Promise<void> => {
      const area = composer?.querySelector('textarea');
      if (!(area instanceof HTMLTextAreaElement)) throw new Error('comment textarea not found');
      area.value = text;
      area.dispatchEvent(new Event('input', { bubbles: true }));
      await panel?.updateComplete;
      const button = composer?.querySelector('button.dpk-btn--accent');
      if (!(button instanceof HTMLButtonElement)) throw new Error('comment submit button not found');
      button.click();
    };

    await submit('全体へのメモ');
    await settle(el);
    expect(el.api.comments[0]?.target).toEqual({ type: 'page', id: 'prototype' });

    const box = composer?.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(box).not.toBeNull();
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    await settle(el);
    await submit('この Step へのメモ');
    await settle(el);
    expect(el.api.comments[1]?.target).toEqual({ type: 'step', id: 'onboarding.account.landing' });
  });

  it('floats the activity log in a popover outside the page body, so the main column keeps its width', async () => {
    const el = mount();
    await settle(el);
    const log = el.shadowRoot?.querySelector('#dpk-log');
    expect(log?.getAttribute('popover')).toBe('manual');
    expect(log?.closest('.dpk-body')).toBeNull();
    expect((await shownLogOf(el)).host.localName).toBe('dpk-comment-panel');
    expect(
      el.shadowRoot?.querySelector('.dpk-review-toggle[data-section="changes"]')?.getAttribute('aria-controls'),
    ).toBe('dpk-log');
  });

  it('draws the review in the side panel, outside the page body, so the main column keeps its width', async () => {
    const el = mount();
    await settle(el);
    el.shadowRoot?.querySelector<HTMLElement>('.dpk-review-toggle[data-section="comments"]')?.click();
    await settle(el);
    const frame = el.shadowRoot?.querySelector('dpk-internal-layout-panel');
    expect(frame?.closest('.dpk-body')).toBeNull();
    expect((await shownCommentPanelOf(el)).host.localName).toBe('dpk-comment-panel');
  });

  it('names each button of the floating menu in a label shown on hover, the menu holding the settings gear', async () => {
    const el = mount();
    await settle(el);
    const messages = coreMessages('en');
    expect(el.shadowRoot?.querySelector('.dpk-header')).toBeNull();
    const menu = el.shadowRoot?.querySelector('.dpk-floating-menu');
    // The gear is always there: the settings dialog holds the page's own settings.
    expect(menu?.querySelector('.dpk-settings-trigger')).not.toBeNull();
    // The theme sits in the menu; the language is picked in the settings, so the menu has no toggle for it.
    expect(menu?.querySelector('.dpk-lang-toggle')).toBeNull();
    expect(menu?.querySelector('.dpk-theme-toggle')).not.toBeNull();
    expect(
      [...(menu?.querySelectorAll('[data-tooltip]') ?? [])].map((button) => button.getAttribute('data-tooltip')),
    ).toEqual([
      messages.menuMove,
      messages.undo,
      messages.redo,
      messages.checkModeOff,
      messages.elementCommentOff,
      messages.reviewComments,
      messages.reviewChanges,
      messages.settings,
      messages.useDarkTheme,
    ]);
    expect(menu?.querySelector('.dpk-review-toggle')?.hasAttribute('title')).toBe(false);
  });

  it('keeps the review closed behind the changes and the review comments toggles', async () => {
    const el = mount();
    await settle(el);
    const toggle = (section: string) =>
      el.shadowRoot?.querySelector<HTMLElement>(`.dpk-review-toggle[data-section="${section}"]`) ?? null;
    const panel = async () => (await shownCommentPanelOf(el)).host as DpkCommentPanel;
    expect(el.notesOpen).toBe(false);
    expect(el.logOpen).toBe(false);
    expect(toggle('changes')?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle('comments')?.getAttribute('aria-pressed')).toBe('false');

    toggle('changes')?.click();
    await settle(el);
    expect(el.logOpen).toBe(true);
    expect(el.notesOpen).toBe(false);
    expect(toggle('changes')?.getAttribute('aria-pressed')).toBe('true');
    expect(((await shownLogOf(el)).host as DpkCommentPanel).section).toBe('changes');

    toggle('changes')?.click();
    await settle(el);
    expect(el.logOpen).toBe(false);
    expect(toggle('changes')?.getAttribute('aria-pressed')).toBe('false');

    toggle('comments')?.click();
    await settle(el);
    expect(el.notesOpen).toBe(true);
    expect(toggle('comments')?.getAttribute('aria-pressed')).toBe('true');
    expect((await panel()).section).toBe('comments');
    expect(el.panelSection).toBe('comments');

    toggle('comments')?.click();
    await settle(el);
    expect(el.notesOpen).toBe(false);
    expect(toggle('comments')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('lists the review comments in the side panel under its section switch alone, with no heading of their own', async () => {
    const el = mount();
    await settle(el);
    el.notesOpen = true;
    await settle(el);
    const comments = await shownCommentPanelOf(el);
    expect(comments.querySelector('header h2')).toBeNull();
    expect((await shownLogOf(el)).querySelector('header h2')?.textContent).toBe(panelMessages('en').changesHeading);
  });

  it('counts the changes and the review comments of the draft apart on their toggles', async () => {
    const el = mount();
    await settle(el);
    const badge = (section: string) =>
      el.shadowRoot?.querySelector(`.dpk-review-toggle[data-section="${section}"] .dpk-review-badge`) ?? null;
    expect(badge('changes')).toBeNull();
    expect(badge('comments')).toBeNull();
    el.api.dispatch({ type: COMMENT_ACTION, target: 'page:prototype', payload: { body: 'one' } });
    el.api.dispatch({ type: COMMENT_ACTION, target: 'page:prototype', payload: { body: 'two' } });
    el.api.dispatch({ type: 'SET_STEP_NAME', target: 'landing', payload: { name: 'LP' } });
    await settle(el);
    expect(badge('changes')?.textContent?.trim()).toBe('1');
    expect(badge('comments')?.textContent?.trim()).toBe('2');
  });

  it('opens the review comments when a comment is requested', async () => {
    const el = mount();
    await settle(el);
    el.shadowRoot?.querySelector<HTMLElement>('.dpk-review-toggle[data-section="changes"]')?.click();
    await settle(el);
    el.requestComment('page:prototype');
    await settle(el);
    const panel = (await shownCommentPanelOf(el)).host as DpkCommentPanel;
    expect(el.panelSection).toBe('comments');
    expect(panel.section).toBe('comments');
  });

  it('offers the hand-off beside the closed rail once there is a draft', async () => {
    const el = mount();
    await settle(el);
    const dock = () => el.shadowRoot?.querySelector('.dpk-dock') ?? null;
    expect(dock()).toBeNull();

    el.api.comment('page:prototype', 'looks good');
    await settle(el);
    const buttons = [...(dock()?.querySelectorAll('button') ?? [])].map((b) => b.textContent?.trim());
    expect(buttons).toEqual([coreMessages('en').handoffCopy]);

    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    try {
      dock()?.querySelector('button')?.click();
      await settle(el);
      expect(writeText).toHaveBeenCalledWith(el.api.exportBrief());
      expect(dock()?.querySelector('button')?.textContent?.trim()).toBe(coreMessages('en').handoffCopied);
    } finally {
      vi.unstubAllGlobals();
    }

    el.shadowRoot?.querySelector<HTMLElement>('.dpk-review-toggle')?.click();
    await settle(el);
    expect(dock()).toBeNull();
  });

  it('falls back to an empty state with a visible error when base data is invalid', async () => {
    document.body.innerHTML = `
      <dpk-view-prototype storage="memory">
        <script type="application/json">{"activities":[{"id":"a","name":"A","oops":true}]}</script>
      </dpk-view-prototype>`;
    const el = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settle(el);
    expect(el.api.state.activities).toHaveLength(0);
    expect(el.shadowRoot?.querySelector('.dpk-banner')).not.toBeNull();
  });

  it('adopts a base script written after it started, and clears the banner it showed', async () => {
    document.body.innerHTML = '<dpk-view-prototype storage="memory"></dpk-view-prototype>';
    const el = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settle(el);
    expect(el.shadowRoot?.querySelector('.dpk-banner')).not.toBeNull();
    const script = document.createElement('script');
    script.type = 'application/json';
    script.textContent = JSON.stringify({ title: 'Late', activities: [] });
    el.append(script);
    await settle(el);
    await Promise.resolve();
    await el.updateComplete;
    expect(el.api.state.title).toBe('Late');
    expect(el.shadowRoot?.querySelector('.dpk-banner')).toBeNull();
  });

  it('reads an empty base script once it is filled in, and recovers from invalid JSON', async () => {
    document.body.innerHTML = `
      <dpk-view-prototype storage="memory">
        <script type="application/json"></script>
      </dpk-view-prototype>`;
    const el = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settle(el);
    expect(el.shadowRoot?.querySelector('.dpk-banner')).not.toBeNull();
    const script = el.querySelector('script');
    if (script === null) throw new Error('no script');
    script.textContent = '{"activities":[{"id":"a","name":"A","oops":true}]}';
    await settle(el);
    expect(el.shadowRoot?.querySelector('.dpk-banner')).not.toBeNull();
    script.textContent = JSON.stringify({ title: 'Fixed', activities: [] });
    await settle(el);
    await Promise.resolve();
    await el.updateComplete;
    expect(el.api.state.title).toBe('Fixed');
    expect(el.shadowRoot?.querySelector('.dpk-banner')).toBeNull();
  });

  it('exposes the rendered description and serialization through the definition', () => {
    expect(prototypeDefinitionFor('en').name).toBe('prototype');
    expect(prototypeDefinitionFor('en').label).toBe('UX Prototype');
  });

  it('notifies facade subscribers while detached without changing the document URL', async () => {
    const el = mount();
    await settle(el);
    const listener = vi.fn();
    const stop = el.api.subscribe(listener);
    el.remove();
    const url = location.href;
    el.api.comment('page:prototype', 'detached');
    expect(listener).toHaveBeenCalledOnce();
    expect(location.href).toBe(url);
    stop();
    el.api.comment('page:prototype', 'unsubscribed');
    expect(listener).toHaveBeenCalledOnce();
  });

  it('detaches listeners and observers on disconnect, and works again after reconnection', async () => {
    const observerDisconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
    const removeEventListener = vi.spyOn(window, 'removeEventListener');

    document.body.innerHTML = '<dpk-view-prototype storage="memory"></dpk-view-prototype>';
    const el = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settle(el);

    el.remove();
    expect(observerDisconnect).toHaveBeenCalled();
    expect(removeEventListener).toHaveBeenCalledWith('hashchange', expect.any(Function));

    // Reconnecting must re-subscribe, otherwise drafts would stop rendering.
    document.body.append(el);
    await settle(el);
    el.api.comment('page:prototype', 'after reconnect');
    await settle(el);
    expect(el.api.comments).toHaveLength(1);
  });
});

describe('color scheme', () => {
  /** The theme toggle of the floating menu, which is where the reader flips it. */
  const toggle = (el: DpkViewPrototype): HTMLButtonElement =>
    el.shadowRoot?.querySelector('.dpk-floating-menu .dpk-theme-toggle') as HTMLButtonElement;

  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
    delete document.documentElement.dataset['theme'];
  });

  it('follows the environment and flips with the theme toggle of the floating menu', async () => {
    const el = mount();
    await settle(el);
    expect(el.dataset['theme']).toBe('light');
    expect(toggle(el).getAttribute('aria-label')).toBe(coreMessages('en').useDarkTheme);

    toggle(el).click();
    await settle(el);
    expect(el.dataset['theme']).toBe('dark');
    expect(toggle(el).getAttribute('aria-label')).toBe(coreMessages('en').useLightTheme);
  });

  it("follows the page's data-theme stamp, also when it changes later", async () => {
    document.documentElement.dataset['theme'] = 'dark';
    const el = mount();
    await settle(el);
    expect(el.dataset['theme']).toBe('dark');

    document.documentElement.dataset['theme'] = 'light';
    await new Promise((resolve) => setTimeout(resolve, 0));
    await settle(el);
    expect(el.dataset['theme']).toBe('light');
  });

  it('lets the author fix the default with the theme attribute', async () => {
    document.documentElement.dataset['theme'] = 'light';
    const el = mount();
    el.setAttribute('theme', 'dark');
    await settle(el);
    expect(el.dataset['theme']).toBe('dark');
  });
});

describe('editing a review comment', () => {
  const STORAGE_KEY = 'edit-test';
  const mountStored = (): DpkViewPrototype => {
    document.body.innerHTML = `
      <dpk-view-prototype storage-key="${STORAGE_KEY}" notes="on">
        <script type="application/json">${JSON.stringify(base)}</script>
      </dpk-view-prototype>`;
    return document.querySelector('dpk-view-prototype') as DpkViewPrototype;
  };
  const panelOf = async (el: DpkViewPrototype): Promise<DpkCommentPanel> => {
    const panel = (await shownCommentPanelOf(el)).host as DpkCommentPanel;
    await panel.updateComplete;
    return panel;
  };

  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('rewrites a comment from the review in the side panel, and the new text survives a reload', async () => {
    const el = mountStored();
    await settle(el);
    const posted = el.api.comment('step:landing', 'first thought');
    if (!posted.ok) throw new Error('comment rejected');
    await settle(el);
    const target = el.api.comments[0]?.target;
    const panel = await panelOf(el);
    panel.shadowRoot?.querySelector<HTMLButtonElement>('.item-edit')?.click();
    await panel.updateComplete;
    const area = panel.shadowRoot?.querySelector<HTMLTextAreaElement>('.item-editor textarea');
    if (!area) throw new Error('no editor');
    area.value = 'second thought';
    area.dispatchEvent(new Event('input'));
    await panel.updateComplete;
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }));
    await settle(el);
    expect(el.api.comments).toMatchObject([{ id: posted.id, target, payload: { body: 'second thought' } }]);

    const reloaded = mountStored();
    await settle(reloaded);
    expect(reloaded.api.comments).toMatchObject([{ id: posted.id, payload: { body: 'second thought' } }]);
  });

  it('edits a comment stored by an earlier version of the kit', async () => {
    const stored = {
      id: 'old-comment',
      type: 'comment',
      target: { type: 'page', id: 'prototype' },
      payload: { body: 'written before edits existed' },
      createdAt: '2026-09-01T00:00:00.000Z',
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, template: 'prototype', actions: [stored] }));
    const el = mountStored();
    await settle(el);
    expect(el.api.editComment('old-comment', 'rewritten')).toEqual({ ok: true, id: 'old-comment' });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')).toEqual({
      v: 1,
      template: 'prototype',
      actions: [{ ...stored, payload: { body: 'rewritten' } }],
    });
  });

  it('reports a rejected edit with dpk-error', async () => {
    const el = mountStored();
    await settle(el);
    const errors = vi.fn();
    el.addEventListener('dpk-error', errors);
    expect(el.api.editComment('missing', 'text').ok).toBe(false);
    expect(errors).toHaveBeenCalledOnce();
  });
});

describe('sidebar width', () => {
  const layout = (el: Element): DpkInternalLayoutSidebar =>
    el.shadowRoot?.querySelector('dpk-internal-layout-sidebar') as DpkInternalLayoutSidebar;
  const inner = (el: Element): ShadowRoot => layout(el).shadowRoot as ShadowRoot;
  const sidebar = (el: Element): HTMLElement => {
    const panes = Array.from(inner(el).querySelectorAll<HTMLElement>('.sidebar'));
    const filled = panes.find((pane) => (pane.querySelector('slot')?.assignedNodes().length ?? 0) > 0);
    return filled ?? (panes[0] as HTMLElement);
  };
  const width = (el: Element): string => sidebar(el).style.getPropertyValue('--dpk-sidebar-width');
  const edge = (el: Element): HTMLElement | null => inner(el).querySelector('.resizer');
  const press = (target: HTMLElement, key: string): void => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  };
  const pointer = (target: HTMLElement, type: string, clientX: number): void => {
    target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX, bubbles: true }));
  };
  const settleAll = async (el: DpkViewPrototype): Promise<void> => {
    await settle(el);
    await layout(el).updateComplete;
  };
  const defaultWidth = DEFAULT_SIDEBAR_LAYOUT.defaultWidth;

  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
    localStorage.clear();
    // jsdom has no pointer capture; every browser the kit targets does.
    if (!('setPointerCapture' in HTMLElement.prototype)) {
      Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { configurable: true, value: () => {} });
    }
  });

  it('lays the shell out with a resizable, collapsible sidebar layout', async () => {
    const el = mount();
    await settleAll(el);
    const body = layout(el);
    expect(body.left).toMatchObject({ width: defaultWidth, resizable: true, collapsible: true });
    expect(body.querySelector('.dpk-sidebar')?.getAttribute('slot')).toBe('left');
  });

  it('starts at the default width with a labelled edge after the sidebar', async () => {
    const el = mount();
    await settleAll(el);
    const handle = edge(el) as HTMLElement;
    expect(handle.previousElementSibling).toBe(sidebar(el));
    expect(handle.getAttribute('role')).toBe('separator');
    expect(handle.getAttribute('aria-orientation')).toBe('vertical');
    expect(handle.getAttribute('aria-label')).toBe(sidebarMessages('en').resizeSidebar);
    expect(handle.getAttribute('aria-valuenow')).toBe(String(defaultWidth));
    expect(width(el)).toBe(`${defaultWidth}px`);
  });

  it('resizes with the keyboard and goes back to the default on double-click', async () => {
    const el = mount();
    await settleAll(el);
    const handle = edge(el) as HTMLElement;

    press(handle, 'ArrowRight');
    await settleAll(el);
    expect(width(el)).toBe(`${defaultWidth + SIDEBAR_WIDTH.step}px`);
    expect(handle.getAttribute('aria-valuenow')).toBe(String(defaultWidth + SIDEBAR_WIDTH.step));

    handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settleAll(el);
    expect(width(el)).toBe(`${defaultWidth}px`);
  });

  it('follows a pointer drag on the edge until the pointer is released', async () => {
    const el = mount();
    await settleAll(el);
    const handle = edge(el) as HTMLElement;
    const body = inner(el).querySelector('.body') as HTMLElement;

    pointer(handle, 'pointerdown', 260);
    pointer(handle, 'pointermove', 360);
    await settleAll(el);
    expect(width(el)).toBe(`${defaultWidth + 100}px`);
    expect(body.hasAttribute('data-resizing')).toBe(true);

    pointer(handle, 'pointerup', 360);
    pointer(handle, 'pointermove', 500);
    await settleAll(el);
    expect(width(el)).toBe(`${defaultWidth + 100}px`);
    expect(body.hasAttribute('data-resizing')).toBe(false);
  });

  it('ends the drag when pointer capture is lost past the widest width', async () => {
    const el = mount();
    await settleAll(el);
    const handle = edge(el) as HTMLElement;
    const body = inner(el).querySelector('.body') as HTMLElement;

    pointer(handle, 'pointerdown', 260);
    pointer(handle, 'pointermove', 5000);
    await settleAll(el);
    expect(width(el)).toBe(`${SIDEBAR_WIDTH.max}px`);
    expect(body.hasAttribute('data-resizing')).toBe(true);

    handle.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 1, bubbles: true }));
    await settleAll(el);
    expect(body.hasAttribute('data-resizing')).toBe(false);
  });

  it('stops the drag when the pointer is released outside the edge', async () => {
    const el = mount();
    await settleAll(el);
    const handle = edge(el) as HTMLElement;
    const body = inner(el).querySelector('.body') as HTMLElement;

    pointer(handle, 'pointerdown', 260);
    document.body.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, button: 0, clientX: 5000, bubbles: true }),
    );
    await settleAll(el);
    expect(width(el)).toBe(`${SIDEBAR_WIDTH.max}px`);
    expect(body.hasAttribute('data-resizing')).toBe(true);

    document.body.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 1, button: 0, clientX: 5000, bubbles: true }),
    );
    await settleAll(el);
    expect(body.hasAttribute('data-resizing')).toBe(false);
  });

  it("remembers the reader's width for every page of the same template", async () => {
    document.body.innerHTML = '<dpk-view-prototype storage-key="first"></dpk-view-prototype>';
    const first = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settleAll(first);
    press(edge(first) as HTMLElement, 'End');
    await settleAll(first);

    document.body.innerHTML = '<dpk-view-prototype storage-key="second"></dpk-view-prototype>';
    const second = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settleAll(second);
    expect(width(second)).toBe(`${SIDEBAR_WIDTH.max}px`);
  });

  it('puts the edge of a right-hand sidebar on its left, growing it as the edge moves left', async () => {
    const el = mountRightSidebar();
    await settleAll(el);
    const handle = edge(el) as HTMLElement;
    expect(handle.nextElementSibling).toBe(sidebar(el));
    const start = Number(handle.getAttribute('aria-valuenow'));

    press(handle, 'ArrowLeft');
    await settleAll(el);
    expect(width(el)).toBe(`${start + SIDEBAR_WIDTH.step}px`);
  });

  it('stops resizing a right-hand sidebar when the pointer is released outside its edge', async () => {
    const el = mountRightSidebar();
    await settleAll(el);
    const handle = edge(el) as HTMLElement;
    const body = inner(el).querySelector('.body') as HTMLElement;

    pointer(handle, 'pointerdown', 760);
    document.body.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, button: 0, clientX: 0, bubbles: true }),
    );
    await settleAll(el);
    expect(width(el)).toBe(`${SIDEBAR_WIDTH.max}px`);
    expect(body.hasAttribute('data-resizing')).toBe(true);

    document.body.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, button: 0, clientX: 0, bubbles: true }));
    await settleAll(el);
    expect(body.hasAttribute('data-resizing')).toBe(false);
  });

  it('has no edge when the template shows no sidebar', async () => {
    document.body.innerHTML = '<dpk-view-usm storage="memory"></dpk-view-usm>';
    const el = document.querySelector('dpk-view-usm') as DpkViewPrototype;
    await settleAll(el);
    expect(sidebar(el).hidden).toBe(true);
    expect(edge(el)).toBeNull();
  });
});

describe('sidebar collapse', () => {
  const layout = (el: Element): DpkInternalLayoutSidebar =>
    el.shadowRoot?.querySelector('dpk-internal-layout-sidebar') as DpkInternalLayoutSidebar;
  const inner = (el: Element): ShadowRoot => layout(el).shadowRoot as ShadowRoot;
  const sidebar = (el: Element): HTMLElement => {
    const panes = Array.from(inner(el).querySelectorAll<HTMLElement>('.sidebar'));
    const filled = panes.find((pane) => (pane.querySelector('slot')?.assignedNodes().length ?? 0) > 0);
    return filled ?? (panes[0] as HTMLElement);
  };
  const toggle = (el: Element): HTMLButtonElement | null => inner(el).querySelector<HTMLButtonElement>('.toggle');
  const edge = (el: Element): HTMLElement | null => inner(el).querySelector('.resizer');
  const settleAll = async (el: DpkViewPrototype): Promise<void> => {
    await settle(el);
    await layout(el).updateComplete;
  };
  const messages = sidebarMessages('en');

  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('folds the sidebar away with a labelled button and brings it back', async () => {
    const el = mount();
    await settleAll(el);
    const button = toggle(el) as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe(messages.collapseSidebar);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe(sidebar(el).id);

    button.click();
    await settleAll(el);
    expect(sidebar(el).hidden).toBe(true);
    expect(edge(el)).toBeNull();
    const expand = toggle(el) as HTMLButtonElement;
    expect(expand.getAttribute('aria-label')).toBe(messages.expandSidebar);
    expect(expand.getAttribute('aria-expanded')).toBe('false');
    expect(layout(el).shadowRoot?.querySelector('.strip')).toBeNull();
    expect(expand.dataset['float']).toBe('left');
    expect(inner(el).activeElement).toBe(expand);

    expand.click();
    await settleAll(el);
    expect(sidebar(el).hidden).toBe(false);
    expect(edge(el)).not.toBeNull();
    expect(toggle(el)?.getAttribute('aria-label')).toBe(messages.collapseSidebar);
  });

  it('keeps the resizable edge working once expanded again', async () => {
    const el = mount();
    await settleAll(el);
    (toggle(el) as HTMLButtonElement).click();
    await settleAll(el);
    (toggle(el) as HTMLButtonElement).click();
    await settleAll(el);
    (edge(el) as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await settleAll(el);
    expect(sidebar(el).style.getPropertyValue('--dpk-sidebar-width')).toBe(`${SIDEBAR_WIDTH.max}px`);
  });

  it("remembers the reader's choice for every page of the same template", async () => {
    document.body.innerHTML = '<dpk-view-prototype storage-key="first"></dpk-view-prototype>';
    const first = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settleAll(first);
    (toggle(first) as HTMLButtonElement).click();
    await settleAll(first);

    document.body.innerHTML = '<dpk-view-prototype storage-key="second"></dpk-view-prototype>';
    const second = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settleAll(second);
    expect(sidebar(second).hidden).toBe(true);

    (toggle(second) as HTMLButtonElement).click();
    await settleAll(second);
    expect(localStorage.getItem('dev-process-kit:sidebar-collapsed:prototype')).toBeNull();
  });

  it('keeps the choice to the page load with storage="memory"', async () => {
    const el = mount();
    await settleAll(el);
    (toggle(el) as HTMLButtonElement).click();
    await settleAll(el);
    expect(localStorage.getItem('dev-process-kit:sidebar-collapsed:prototype')).toBeNull();
  });

  it('folds a right-hand sidebar towards the right', async () => {
    const el = mountRightSidebar();
    await settleAll(el);
    const button = toggle(el) as HTMLButtonElement;
    expect(button.nextElementSibling).toBe(edge(el));
    button.click();
    await settleAll(el);
    expect(sidebar(el).hidden).toBe(true);
    expect((toggle(el) as HTMLElement).dataset['float']).toBe('right');
  });

  it('turns an aside into a section of the side panel, labelled by its aria-label', async () => {
    document.body.innerHTML = `<dpk-view-prototype storage="memory" lang="en">
      <div slot="aside" aria-label="Notes">Notes body</div>
    </dpk-view-prototype>`;
    const el = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settleAll(el);
    const aside = el.querySelector<HTMLElement>('[slot="aside"]')!;
    const frame = el.shadowRoot!.querySelector<HTMLElement & { updateComplete: Promise<boolean> }>(
      'dpk-internal-layout-panel',
    )!;
    expect(Array.from(inner(el).querySelectorAll<HTMLElement>('.toggle'), (button) => button.dataset['side'])).toEqual([
      'left',
    ]);
    expect(el.panelOpen).toBe(false);
    el.openPanel();
    await settleAll(el);
    await frame.updateComplete;
    const tabs = Array.from(frame.shadowRoot!.querySelectorAll<HTMLElement>('[role="tab"]'));
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['Notes', coreMessages('en').reviewComments]);
    expect(aside.hasAttribute('data-dpk-panel-active')).toBe(true);
  });

  it('offers no fold button when the template shows no sidebar', async () => {
    document.body.innerHTML = '<dpk-view-usm storage="memory"></dpk-view-usm>';
    const usm = document.querySelector('dpk-view-usm') as DpkViewPrototype;
    await settleAll(usm);
    expect(toggle(usm)).toBeNull();
  });

  it('tells the main column how far a folded button reaches into it, and nothing while the sidebar is out', async () => {
    const el = mount();
    await settleAll(el);
    const clearance = (): string =>
      inner(el).querySelector<HTMLElement>('.main')?.style.getPropertyValue('--dpk-fold-clearance-left') ?? '';
    expect(clearance()).toBe('0px');

    (toggle(el) as HTMLButtonElement).click();
    await settleAll(el);
    expect(clearance()).toBe(`${FOLD_BUTTON.inset + FOLD_BUTTON.size}px`);

    (toggle(el) as HTMLButtonElement).click();
    await settleAll(el);
    expect(clearance()).toBe('0px');
  });
});

describe('language', () => {
  const currentLocale = (el: DpkViewPrototype): string => el.locale;
  /** Picks the locale from the language select of the settings, which is where the reader picks the page's language. */
  const pick = async (el: DpkViewPrototype, locale: string): Promise<void> => {
    el.openSettings();
    await settle(el);
    const settings = await shownSettingsOf(el);
    settings.querySelector<HTMLButtonElement>('.dpk-lang-select')?.click();
    await settle(el);
    const option = (await shownSettingsOf(el)).querySelector<HTMLElement>(
      `.dpk-rich-select-option[data-value="${locale}"]`,
    );
    if (option === null) throw new Error(`no ${locale} option`);
    option.click();
    await settle(el);
  };
  const railText = async (el: DpkViewPrototype): Promise<string> => (await shownLogOf(el)).textContent ?? '';

  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('lang');
  });

  it('defaults to the closest lang and switches the template and its nested elements', async () => {
    document.documentElement.lang = 'ja';
    const el = mount();
    await settle(el);
    el.api.dispatch({ type: 'SET_STEP_NAME', target: 'landing', payload: { name: 'LP' } });
    el.shadowRoot?.querySelector<HTMLElement>('.dpk-review-toggle[data-section="changes"]')?.click();
    await settle(el);
    expect(currentLocale(el)).toBe('ja');
    expect(await railText(el)).toContain(prototypeMessages('ja').renameStep);

    await pick(el, 'en');
    expect(el.getAttribute('lang')).toBe('en');
    expect(currentLocale(el)).toBe('en');
    const rail = await railText(el);
    expect(rail).toContain(panelMessages('en').copy);
    expect(rail).toContain(prototypeMessages('en').renameStep);
    expect(el.api.actions).toHaveLength(1);
  });

  it("gives the author's own lang back when the reader picks the page language again", async () => {
    const el = mount('', 'lang="ja-JP"');
    await settle(el);
    expect(currentLocale(el)).toBe('ja');

    await pick(el, 'en');
    expect(el.getAttribute('lang')).toBe('en');

    await pick(el, 'ja');
    expect(el.getAttribute('lang')).toBe('ja-JP');
    expect(await railText(el)).toContain(panelMessages('ja').copy);
  });
});

describe('send to Claude', () => {
  /** The "Send to Claude" of the review comments, which it opens in the side panel. */
  const sendButton = async (el: DpkViewPrototype): Promise<HTMLButtonElement | undefined> => {
    el.notesOpen = true;
    await flush(el);
    return Array.from((await shownCommentPanelOf(el)).querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === panelMessages('en').sendToClaude,
    );
  };
  const flush = async (el: DpkViewPrototype): Promise<void> => {
    for (let i = 0; i < 4; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await settle(el);
      if (el.notesOpen) await shownCommentPanelOf(el);
    }
  };

  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
    Reflect.deleteProperty(window, 'claude');
  });

  it('keeps only the copy buttons outside a Claude Artifact', async () => {
    const el = mount();
    await flush(el);
    expect(await sendButton(el)).toBeUndefined();
  });

  it('posts the brief as a comment sent to Claude, pinned to the template element', async () => {
    const sendToClaude = vi.fn(async () => ({ threadId: 't', commentId: 'c' }));
    const anchorFor = vi.fn(async () => ({ path: 'x', x: 0, y: 0 }));
    const comments = { anchorFor, sendToClaude, canSendToClaude: async () => 'available' };
    Object.assign(window, { claude: { use: async (name: string) => (name === 'comments' ? comments : null) } });

    const el = mount();
    await flush(el);
    el.api.comment('page:prototype', 'looks good');
    await flush(el);
    (await sendButton(el))?.click();
    await flush(el);

    expect(anchorFor).toHaveBeenCalledWith(el);
    expect(sendToClaude).toHaveBeenCalledWith({
      anchor: { path: 'x', x: 0, y: 0 },
      text: expect.stringContaining('looks good'),
    });
  });

  it('sends from the floating hand-off without opening the rail', async () => {
    const sendToClaude = vi.fn(async () => ({ threadId: 't', commentId: 'c' }));
    const comments = {
      anchorFor: async () => ({ path: 'x', x: 0, y: 0 }),
      sendToClaude,
      canSendToClaude: async () => 'available',
    };
    Object.assign(window, { claude: { use: async (name: string) => (name === 'comments' ? comments : null) } });

    const el = mount();
    await flush(el);
    el.api.comment('page:prototype', 'ship it');
    await flush(el);
    const send = [...(el.shadowRoot?.querySelectorAll<HTMLButtonElement>('.dpk-dock button') ?? [])].find(
      (button) => button.textContent?.trim() === coreMessages('en').handoffSend,
    );
    send?.click();
    await flush(el);

    expect(sendToClaude).toHaveBeenCalledWith({ anchor: expect.anything(), text: expect.stringContaining('ship it') });
    expect(el.notesOpen).toBe(false);
  });
});

describe('navigation links', () => {
  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  /** The prototype's step links carry `hashFor`, which is how a content draws navigation. */
  const stepLink = (el: DpkViewPrototype, step: string): HTMLAnchorElement => {
    const link = el.shadowRoot?.querySelector<HTMLAnchorElement>(`.step-link[href*="step=${step}"]`);
    if (link === null || link === undefined) throw new Error(`no step link to ${step}`);
    return link;
  };

  const click = (link: Element, init: MouseEventInit = {}): MouseEvent => {
    const event = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, ...init });
    link.dispatchEvent(event);
    return event;
  };

  it('follows one in memory under hash="off"', async () => {
    const el = mount('#foo=bar', 'hash="off"');
    await settle(el);
    expect(el.api.navigation['step']).toBe('landing');

    stepLink(el, 'google-auth').click();
    await settle(el);

    expect(el.api.navigation['step']).toBe('google-auth');
    expect(el.shadowRoot?.querySelector('.step-link[href*="step=google-auth"]')).not.toBeNull();
    expect(window.location.hash).toBe('#foo=bar');
  });

  it('leaves a page anchor and a modified click to the browser', async () => {
    const el = mount('#foo=bar', 'hash="off"');
    await settle(el);
    const anchor = document.createElement('a');
    anchor.href = '#heading';
    el.append(anchor);

    expect(click(anchor).defaultPrevented).toBe(false);
    const modified = click(stepLink(el, 'google-auth'), { metaKey: true });
    expect(modified.defaultPrevented).toBe(false);
    await settle(el);

    expect(el.api.navigation['step']).toBe('landing');
  });
});
