/**
 * What `page-nav` asks the app to draw beside the page shown, and the width the
 * reader may give the expanded sidebar of pages.
 *
 * The value is read from one attribute and nowhere else: `none` draws no page
 * nav at all, `sidebar-wide` draws the sidebar expanded until the reader folds
 * it, and every other value (absent, `sidebar`, or one a later bundle wrote)
 * draws the sidebar folded to its icons.
 */
export type PageNav = 'none' | 'sidebar' | 'sidebar-wide';

/** The nav `page-nav` asks for; an unknown or absent value is the folded sidebar. */
export const parsePageNav = (value: string | null | undefined): PageNav =>
  value === 'none' || value === 'sidebar-wide' ? value : 'sidebar';

/** The id the sidebar's toggle and resizable edge control, inside the app's shadow root. */
export const PAGE_LIST_ID = 'dpk-page-list';

/**
 * How narrow and wide the reader may make the expanded sidebar, and the width
 * it starts at (and returns to on a double-click). A column of names needs less
 * than a template's sidebar: it holds one line of text per page.
 */
export const PAGE_LIST_WIDTH = { min: 160, max: 400, default: 220 } as const;

/** Reads a stored expanded state back; anything but a boolean is no preference. */
export const parseExpanded = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);
