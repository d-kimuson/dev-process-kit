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

const header = (element: DpkViewPlain): HTMLElement | null => root(element).querySelector<HTMLElement>('.dpk-header');
const menu = (element: DpkViewPlain): HTMLElement | null =>
  root(element).querySelector<HTMLElement>('.dpk-floating-menu');

const grip = (element: DpkViewPlain): HTMLButtonElement => {
  const button = menu(element)?.querySelector<HTMLButtonElement>('.dpk-menu-grip');
  if (!button) throw new Error('no menu grip');
  return button;
};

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
  it('draws one header and one floating menu, and no rail and no second bar', async () => {
    const element = mount();
    await settle(element);
    expect(root(element).querySelector('.dpk-rail')).toBeNull();

    const row = header(element);
    expect(row?.tagName).toBe('HEADER');
    expect(root(element).querySelectorAll('.dpk-header')).toHaveLength(1);
    expect(row?.closest('.dpk-main')).toBeNull();
    expect(row?.querySelector('.dpk-brand')).not.toBeNull();
    expect(row?.querySelector('.dpk-title h1')?.textContent).toBe('Cancel orders');
    expect(row?.querySelector('.dpk-title h1')?.getAttribute('title')).toBe('Cancel orders');
    expect(row?.querySelector('.dpk-header-slot slot[name="header"]')).not.toBeNull();
    expect(row?.querySelector('.dpk-header-tools .dpk-lang-select')).not.toBeNull();
    expect(row?.querySelector('.dpk-header-tools .dpk-theme-toggle')).not.toBeNull();
    expect(row?.querySelector('.dpk-header .dpk-settings-trigger')).not.toBeNull();
    // jsdom lays it out nowhere, so the menu it would hold is at its fallback edge, and the place is the button that brings it back.
    const slot = row?.querySelector<HTMLButtonElement>('.dpk-settings-trigger + .dpk-menu-slot');
    expect(row?.lastElementChild).toBe(slot);
    expect(slot?.tagName).toBe('BUTTON');
    expect(slot?.getAttribute('aria-label')).toBe(messages.menuReturn);
    expect(slot?.getAttribute('data-drop')).toBe('none');
    expect(menu(element)?.lastElementChild?.classList.contains('dpk-review-toggles')).toBe(true);
    expect(row?.querySelector('.dpk-page-switcher-trigger')).toBeNull();
    expect(root(element).querySelector('.dpk-board-bar')).toBeNull();

    expect(element.style.getPropertyValue('--dpk-header-height')).toBe('0px');

    expect(menu(element)?.getAttribute('aria-label')).toBe(messages.menu);
    expect(grip(element).getAttribute('aria-label')).toBe(messages.menuMove);
    expect(grip(element).getAttribute('data-tooltip')).toBe(messages.menuMove);
    expect(itemNames(element)).toEqual([
      messages.menuMove,
      messages.undo,
      messages.redo,
      messages.checkModeOff,
      `${messages.reviewComments} (0)`,
      `${messages.reviewChanges} (0)`,
    ]);
  });

  it("repeats the reader's language and theme in the panel's settings, but not the version", async () => {
    const element = mount();
    await settle(element);
    root(element).querySelector<HTMLButtonElement>('.dpk-settings-trigger')?.click();
    await settle(element);
    const settings = await shownSettingsOf(element);
    expect(settings.querySelectorAll('.dpk-lang-select')).toHaveLength(1);
    expect(settings.querySelectorAll('.dpk-settings-row')).toHaveLength(3);
    expect(settings.querySelector('.dpk-settings-segment')?.getAttribute('role')).toBe('radiogroup');
    expect(settings.querySelector('.nav')).toBeNull();
    expect(settings.querySelector('.dpk-version')).toBeNull();
  });

  it('has no panel toggle in the header: the gear opens the panel on the settings and closes it again', async () => {
    const element = mount();
    await settle(element);
    expect(root(element).querySelector('[data-role="panel-toggle"]')).toBeNull();
    const gear = root(element).querySelector<HTMLButtonElement>('.dpk-settings-trigger');
    if (gear === null) throw new Error('no gear');
    expect(gear.getAttribute('aria-expanded')).toBe('false');
    gear.click();
    await settle(element);
    expect(element.panelOpen).toBe(true);
    expect(gear.getAttribute('aria-expanded')).toBe('true');
    const selected = (await panelFrameOf(element)).querySelector('[role="tab"][aria-selected="true"]');
    expect(selected?.id).toBe('tab-settings');
    gear.click();
    await settle(element);
    expect(element.panelOpen).toBe(false);
  });

  describe('Escape on the side panel', () => {
    const openOnSettings = async (): Promise<{ element: DpkViewPlain; gear: HTMLButtonElement }> => {
      const element = mount();
      await settle(element);
      const gear = root(element).querySelector<HTMLButtonElement>('.dpk-settings-trigger');
      if (gear === null) throw new Error('no gear');
      gear.focus();
      gear.click();
      await settle(element);
      await panelFrameOf(element);
      return { element, gear };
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
      const { element, gear } = await openOnSettings();
      const choice = (await shownSettingsOf(element)).querySelector<HTMLElement>('[data-theme-choice="dark"]');
      if (choice === null) throw new Error('no choice');
      choice.focus();
      escape(choice);
      await settle(element);
      expect(element.panelOpen).toBe(false);
      expect(root(element).activeElement).toBe(gear);
    });

    it('leaves an Escape that something inside already used, or that ends a composition', async () => {
      const { element } = await openOnSettings();
      const choice = (await shownSettingsOf(element)).querySelector<HTMLElement>('[data-theme-choice="dark"]');
      if (choice === null) throw new Error('no choice');
      choice.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
      escape(choice);
      escape(choice, { isComposing: true });
      await settle(element);
      expect(element.panelOpen).toBe(true);
    });

    it('leaves an Escape pressed outside the panel', async () => {
      const { element } = await openOnSettings();
      escape(document.body);
      await settle(element);
      expect(element.panelOpen).toBe(true);
    });
  });

  // jsdom lays nothing out, so the menu is never measurable here: it is drawn at its dock, by insets.
  it('is drawn at its dock before it has been measured, never hidden for a size', async () => {
    const element = mount();
    await settle(element);
    expect(menu(element)?.getAttribute('style')).toBe('right: 12px; top: 12px');

    press(grip(element), 'ArrowDown');
    await settle(element);
    expect(menu(element)?.getAttribute('style')).toBe('bottom: 12px; left: 12px');
  });

  it('lies along the edge it is docked to, never on a direction of its own', async () => {
    const element = mount();
    await settle(element);
    expect(menu(element)?.getAttribute('data-edge')).toBe('right');
    expect(menu(element)?.getAttribute('data-orientation')).toBe('vertical');

    press(grip(element), 'ArrowDown');
    await settle(element);
    expect(menu(element)?.getAttribute('data-edge')).toBe('bottom');
    expect(menu(element)?.getAttribute('data-orientation')).toBe('horizontal');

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

  it("brings the menu back into the header from the header's own button", async () => {
    const element = mount('storage="on"');
    await settle(element);
    press(grip(element), 'ArrowLeft');
    await settle(element);
    root(element).querySelector<HTMLButtonElement>('.dpk-header .dpk-menu-slot')?.click();
    await settle(element);
    // jsdom has no header row to draw it in, so it is drawn at its fallback edge; the reader's choice is the header.
    expect(storedDock('plain')).toEqual({ kind: 'header' });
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
