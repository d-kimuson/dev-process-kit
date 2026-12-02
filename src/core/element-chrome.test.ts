// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { DpkViewPlain } from '../views/plain/element';

import { panelFrameOf, shownSettingsOf } from './layouts/settings/element.testing';
import { coreMessages } from './messages';
import '../index';

const messages = coreMessages('en');

const mount = (attributes = 'storage="memory"'): DpkViewPlain => {
  document.body.innerHTML = `
    <dpk-view-plain ${attributes}>
      <script type="application/json">${JSON.stringify({ title: 'Cancel orders' })}</script>
      <section slot="main"><p>Body</p></section>
    </dpk-view-plain>`;
  const element = document.querySelector('dpk-view-plain');
  if (!(element instanceof HTMLElement)) throw new Error('element did not upgrade');
  return element as DpkViewPlain;
};

const settle = async (element: DpkViewPlain): Promise<void> => {
  await element.api.ready;
  for (let i = 0; i < 3; i += 1) {
    await element.updateComplete;
    await Promise.resolve();
  }
};

const root = (element: DpkViewPlain): ShadowRoot => {
  if (!element.shadowRoot) throw new Error('no shadow root');
  return element.shadowRoot;
};

const titleBar = (element: DpkViewPlain): HTMLElement | null =>
  root(element).querySelector<HTMLElement>('.dpk-title-bar');
const menu = (element: DpkViewPlain): HTMLElement | null =>
  root(element).querySelector<HTMLElement>('.dpk-floating-menu');

const grip = (element: DpkViewPlain): HTMLButtonElement => {
  const button = menu(element)?.querySelector<HTMLButtonElement>('.dpk-menu-grip');
  if (!button) throw new Error('no menu grip');
  return button;
};

/** The menu's own buttons, in the order a reader meets them. */
const itemNames = (element: DpkViewPlain): (string | null)[] =>
  [...(menu(element)?.querySelectorAll('button') ?? [])].map((button) => button.getAttribute('aria-label'));

const press = (target: HTMLElement, key: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
};

const pointer = (target: HTMLElement, type: string, clientX: number, clientY: number): void => {
  target.dispatchEvent(
    new PointerEvent(type, { pointerId: 1, button: 0, clientX, clientY, bubbles: true, composed: true }),
  );
};

/** What the reader's dock is stored as, under the content's own key. */
const storedDock = (name: string): unknown => {
  const raw = localStorage.getItem(`dev-process-kit:menu:${name}`);
  return raw === null ? null : JSON.parse(raw);
};

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
});

describe('the page chrome', () => {
  it('draws the title in the main column and one floating menu, and no rail, header row or second bar', async () => {
    const element = mount();
    await settle(element);
    expect(root(element).querySelector('.dpk-rail')).toBeNull();
    expect(root(element).querySelector('.dpk-header')).toBeNull();

    // The title scrolls with the page, at the head of the main column.
    const bar = titleBar(element);
    expect(bar?.closest('.dpk-main')).not.toBeNull();
    expect(bar?.hidden).toBe(false);
    expect(bar?.querySelector('.dpk-brand')).not.toBeNull();
    expect(bar?.querySelector('.dpk-title h1')?.textContent).toBe('Cancel orders');
    expect(bar?.querySelector('.dpk-title h1')?.getAttribute('title')).toBe('Cancel orders');
    expect(bar?.querySelector('.dpk-header-slot slot[name="header"]')).not.toBeNull();
    // A page with nothing to switch has no page nav; the app adds one.
    expect(root(element).querySelector('.dpk-page-nav')).toBeNull();
    // A view that owns the screen draws no second bar for its own controls.
    expect(root(element).querySelector('.dpk-board-bar')).toBeNull();
    // No header row is measured any more.
    expect(element.style.getPropertyValue('--dpk-header-height')).toBe('');

    // The menu carries the page's own controls, the panel's and the reader's own view, and a grip that names itself.
    expect(menu(element)?.getAttribute('aria-label')).toBe(messages.menu);
    expect(grip(element).getAttribute('aria-label')).toBe(messages.menuMove);
    expect(grip(element).getAttribute('data-tooltip')).toBe(messages.menuMove);
    expect(menu(element)?.querySelector('dpk-internal-layout-panel-launchers[compact]')).not.toBeNull();
    // A view standing alone has no page sidebar, so the settings gear and the theme stay in the menu; the language is picked in the settings.
    expect(menu(element)?.querySelector('.dpk-settings-trigger')).not.toBeNull();
    expect(menu(element)?.querySelector('.dpk-theme-toggle')).not.toBeNull();
    expect(menu(element)?.querySelector('.dpk-lang-toggle')).toBeNull();
    expect(itemNames(element)).toEqual([
      messages.menuMove,
      messages.undo,
      messages.redo,
      messages.checkModeOff,
      messages.elementCommentOff,
      `${messages.reviewComments} (0)`,
      `${messages.reviewChanges} (0)`,
      messages.settings,
      messages.useDarkTheme,
    ]);
  });

  it("repeats the reader's language and theme in the settings dialog, but not the version", async () => {
    const element = mount();
    await settle(element);
    root(element).querySelector<HTMLButtonElement>('.dpk-settings-trigger')?.click();
    await settle(element);
    const settings = await shownSettingsOf(element);
    // The header's controls are repeated in the appearance section, so a page
    // whose content has no switches of its own still shows something real.
    expect(settings.querySelectorAll('.dpk-lang-select')).toHaveLength(1);
    // Language, theme, and the key that saves a multi-line text field.
    expect(settings.querySelectorAll('.dpk-settings-row')).toHaveLength(3);
    expect(settings.querySelector('.dpk-settings-segment')?.getAttribute('role')).toBe('radiogroup');
    // One category, General, listed beside it all the same.
    expect([...settings.querySelectorAll('.nav-item')].map((item) => item.textContent?.trim())).toEqual([
      messages.settingsGeneral,
    ]);
    // The page runs the version its URL was opened with: no row offers another.
    expect(settings.querySelector('.dpk-version')).toBeNull();
  });

  it('has no panel toggle in the header: the gear opens the settings dialog, not the panel', async () => {
    const element = mount();
    await settle(element);
    expect(root(element).querySelector('[data-role="panel-toggle"]')).toBeNull();
    const gear = root(element).querySelector<HTMLButtonElement>('.dpk-settings-trigger');
    if (gear === null) throw new Error('no gear');
    expect(gear.getAttribute('aria-expanded')).toBe('false');
    gear.click();
    await settle(element);
    expect(gear.getAttribute('aria-expanded')).toBe('true');
    const dialog = (await shownSettingsOf(element)).querySelector('dialog');
    expect(dialog?.getAttribute('aria-label')).toBe(messages.settings);
    expect(element.panelOpen).toBe(false);
    gear.click();
    await settle(element);
    expect(dialog?.hasAttribute('open')).toBe(false);
  });

  it('lists no settings among the panel sections', async () => {
    const element = mount();
    await settle(element);
    element.openPanel();
    await settle(element);
    const tabs = [...(await panelFrameOf(element)).querySelectorAll('[role="tab"]')].map((tab) => tab.id);
    expect(tabs).not.toContain('tab-settings');
  });

  describe('the settings dialog', () => {
    const openSettings = async (): Promise<{
      element: DpkViewPlain;
      gear: HTMLButtonElement;
      dialog: HTMLDialogElement;
    }> => {
      const element = mount();
      await settle(element);
      const gear = root(element).querySelector<HTMLButtonElement>('.dpk-settings-trigger');
      if (gear === null) throw new Error('no gear');
      gear.focus();
      gear.click();
      await settle(element);
      const dialog = (await shownSettingsOf(element)).querySelector('dialog');
      if (dialog === null) throw new Error('no dialog');
      return { element, gear, dialog };
    };

    it('starts on the first category, with the focus on it', async () => {
      const { dialog } = await openSettings();
      const current = dialog.querySelector('.nav-item[aria-current="true"]');
      expect(current).not.toBeNull();
      expect(dialog.getRootNode()).toBeInstanceOf(ShadowRoot);
      expect((dialog.getRootNode() as ShadowRoot).activeElement).toBe(current);
    });

    it('closes on Escape and gives the focus back to the gear', async () => {
      const { element, gear, dialog } = await openSettings();
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
      await settle(element);
      expect(dialog.hasAttribute('open')).toBe(false);
      expect(gear.getAttribute('aria-expanded')).toBe('false');
      expect(root(element).activeElement).toBe(gear);
    });

    it('closes from its close button and gives the focus back to the gear', async () => {
      const { element, gear, dialog } = await openSettings();
      const close = dialog.querySelector<HTMLButtonElement>('.dpk-dialog-close');
      expect(close?.getAttribute('aria-label')).toBe(messages.close);
      close?.click();
      await settle(element);
      expect(dialog.hasAttribute('open')).toBe(false);
      expect(root(element).activeElement).toBe(gear);
    });
  });

  it("lists a hosted board's settings sections after its own", async () => {
    document.body.innerHTML = `
      <dpk-view-plain storage="memory">
        <script type="application/json">${JSON.stringify({ title: 'Cancel orders' })}</script>
        <section slot="main">
          <dpk-board-kanban id="board">
            <script type="application/json">${JSON.stringify({
              members: [{ id: 'kimura', name: 'Kimura' }],
              columns: [{ id: 'todo', label: 'Todo', cards: [] }],
            })}</script>
          </dpk-board-kanban>
        </section>
      </dpk-view-plain>`;
    const element = document.querySelector('dpk-view-plain') as DpkViewPlain;
    await settle(element);
    element.openSettings('members');
    await settle(element);
    const dialog = (await shownSettingsOf(element)).querySelector('dialog');
    const items = [...(dialog?.querySelectorAll('.nav-item') ?? [])];
    expect(items.map((item) => item.textContent?.trim())).toContain('Members');
    expect(items.find((item) => item.getAttribute('aria-current') === 'true')?.textContent?.trim()).toBe('Members');
  });

  it('keeps a working gear with panel="none"', async () => {
    const element = mount('storage="memory" panel="none"');
    await settle(element);
    const gear = root(element).querySelector<HTMLButtonElement>('.dpk-settings-trigger');
    if (gear === null) throw new Error('no gear');
    gear.click();
    await settle(element);
    expect((await shownSettingsOf(element)).querySelectorAll('.dpk-settings-row')).toHaveLength(3);
  });

  describe('Escape on the side panel', () => {
    const openPanel = async (): Promise<{
      element: DpkViewPlain;
      gear: HTMLButtonElement;
      close: HTMLButtonElement;
    }> => {
      const element = mount();
      await settle(element);
      const gear = root(element).querySelector<HTMLButtonElement>('.dpk-settings-trigger');
      if (gear === null) throw new Error('no gear');
      gear.focus();
      element.openPanel('comments');
      await settle(element);
      const close = (await panelFrameOf(element)).querySelector<HTMLButtonElement>('[data-role="close-panel"]');
      if (close === null) throw new Error('no close button');
      return { element, gear, close };
    };

    const escape = (target: EventTarget, init: KeyboardEventInit = {}): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        composed: true,
        cancelable: true,
        ...init,
      });
      target.dispatchEvent(event);
      return event;
    };

    it('closes the panel and gives the focus back to what had it before', async () => {
      const { element, gear, close } = await openPanel();
      close.focus();
      escape(close);
      await settle(element);
      expect(element.panelOpen).toBe(false);
      expect(root(element).activeElement).toBe(gear);
    });

    it('leaves an Escape that something inside already used, or that ends a composition', async () => {
      const { element, close } = await openPanel();
      close.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
      escape(close);
      escape(close, { isComposing: true });
      await settle(element);
      expect(element.panelOpen).toBe(true);
    });

    it('leaves an Escape pressed outside the panel', async () => {
      const { element } = await openPanel();
      escape(document.body);
      await settle(element);
      expect(element.panelOpen).toBe(true);
    });
  });

  // jsdom lays nothing out, so the menu is never measurable here: it is still
  // drawn at its dock, by insets, instead of hidden waiting for a measurement.
  it('is drawn at its dock before it has been measured, never hidden for a size', async () => {
    const element = mount();
    await settle(element);
    expect(menu(element)?.getAttribute('style')).toBe('right: 12px; top: 12px');

    press(grip(element), 'ArrowDown');
    await settle(element);
    // Along the bottom edge the box is placed from the far side, which needs no size either.
    expect(menu(element)?.getAttribute('style')).toBe('bottom: 12px; left: 12px');
  });

  it('lies along the edge it is docked to, never on a direction of its own', async () => {
    const element = mount();
    await settle(element);
    // It opens at the top of the right edge: one column.
    expect(menu(element)?.getAttribute('data-edge')).toBe('right');
    expect(menu(element)?.getAttribute('data-orientation')).toBe('vertical');

    press(grip(element), 'ArrowDown');
    await settle(element);
    expect(menu(element)?.getAttribute('data-edge')).toBe('bottom');
    expect(menu(element)?.getAttribute('data-orientation')).toBe('horizontal');

    // A key the grip does not use leaves the dock where it is, for the page to handle.
    press(grip(element), 'PageDown');
    await settle(element);
    expect(menu(element)?.getAttribute('data-edge')).toBe('bottom');
  });

  it('docks with the arrows, and remembers where the reader put it', async () => {
    const element = mount('storage="on"');
    await settle(element);
    press(grip(element), 'ArrowLeft');
    await settle(element);
    expect(menu(element)?.getAttribute('data-edge')).toBe('left');
    expect(storedDock('plain')).toMatchObject({ kind: 'edge', dock: { edge: 'left' } });

    press(grip(element), 'Home');
    await settle(element);
    expect(storedDock('plain')).toMatchObject({ kind: 'edge', dock: { edge: 'left', offset: 12 } });

    press(grip(element), 'PageDown');
    await settle(element);
    expect(storedDock('plain')).toMatchObject({ kind: 'edge', dock: { edge: 'left', offset: 12 } });
  });

  it('keeps the dock to the page load with storage="memory"', async () => {
    const element = mount();
    await settle(element);
    press(grip(element), 'ArrowDown');
    await settle(element);
    expect(menu(element)?.getAttribute('data-edge')).toBe('bottom');
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it('drags by the grip and drops the menu on the nearest edge', async () => {
    const element = mount('storage="on"');
    await settle(element);
    const gripButton = grip(element);
    // jsdom does not implement pointer capture; the drag itself is what is under test.
    gripButton.setPointerCapture = () => {};
    // Down and to the left: the menu follows the pointer and lands on the bottom edge.
    pointer(gripButton, 'pointerdown', 900, 100);
    pointer(gripButton, 'pointermove', 300, 650);
    pointer(gripButton, 'pointerup', 300, 650);
    await settle(element);
    expect(menu(element)?.getAttribute('data-edge')).toBe('bottom');
    expect(menu(element)?.getAttribute('data-orientation')).toBe('horizontal');
    expect(storedDock('plain')).toMatchObject({ kind: 'edge', dock: { edge: 'bottom' } });
  });

  it('never writes the dock or the page into the draft', async () => {
    const element = mount('storage="on"');
    await settle(element);
    press(grip(element), 'ArrowDown');
    await settle(element);
    expect(Object.keys(localStorage).filter((key) => key.startsWith('dev-process-kit:draft:'))).toEqual([]);
    expect(element.querySelector('script[type="application/json"]')?.textContent).not.toContain('menu');
  });
});
