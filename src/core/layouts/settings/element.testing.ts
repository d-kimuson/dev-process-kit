/**
 * Reaches the side panel and the settings dialog from the tests of the
 * element that owns them (`<dpk-page>`, a standalone view or board, or the
 * `<dpk-app>` around a page).
 */
type Updating = HTMLElement & { readonly updateComplete: Promise<unknown> };

const isUpdating = (element: Element | null | undefined): element is Updating =>
  element instanceof HTMLElement && 'updateComplete' in element;

/** The panel frame of the owner, once it and the owner have drawn. */
export const panelFrameOf = async (owner: Element): Promise<ShadowRoot> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  if (isUpdating(owner)) await owner.updateComplete;
  const frame = owner.shadowRoot?.querySelector('dpk-internal-layout-panel');
  if (!isUpdating(frame)) throw new Error('no panel frame');
  await frame.updateComplete;
  if (frame.shadowRoot === null) throw new Error('no panel shadow root');
  return frame.shadowRoot;
};

/** The settings element the element or the nearest owner above it draws, open or not. */
export const settingsElementOf = async (element: Element): Promise<Updating> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (let current: Element | null = element; current !== null; current = current.parentElement) {
    if (isUpdating(current)) await current.updateComplete;
    const settings = current.shadowRoot?.querySelector('dpk-internal-layout-settings');
    if (isUpdating(settings)) {
      await settings.updateComplete;
      return settings;
    }
  }
  throw new Error('no settings element');
};

/** The shadow root of the open settings dialog of the element or the nearest owner above it. */
export const shownSettingsOf = async (element: Element): Promise<ShadowRoot> => {
  const settings = await settingsElementOf(element);
  const root = settings.shadowRoot;
  if (root === null) throw new Error('no settings shadow root');
  if (root.querySelector('dialog')?.hasAttribute('open') !== true) throw new Error('the settings dialog is not open');
  return root;
};
