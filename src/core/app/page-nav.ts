/**
 * What `page-nav` asks the app to draw beside the page shown, and the width the
 * reader may give the column of pages (`page-nav="sidebar-wide"`).
 *
 * The value is read from one attribute and nowhere else: `none` draws no page
 * nav at all, `sidebar` draws the rail of icon tabs, `sidebar-wide` the wider
 * column of rows, and every other value (absent, or one a later bundle wrote)
 * falls back to the header's switcher, the app's base form.
 */
export type PageNav = 'switcher' | 'none' | 'sidebar' | 'sidebar-wide';

/** The nav `page-nav` asks for; an unknown or absent value is the header's switcher. */
export const parsePageNav = (value: string | null | undefined): PageNav =>
  value === 'none' || value === 'sidebar' || value === 'sidebar-wide' ? value : 'switcher';

/** How a column of the app's pages is drawn: icon tabs (`sidebar`) or one row per page (`sidebar-wide`). */
export type PageColumn = 'rail' | 'list';

/** The column `page-nav` draws, or `null` when the app draws no column. */
export const pageColumnOf = (nav: PageNav): PageColumn | null => {
  if (nav === 'sidebar') return 'rail';
  if (nav === 'sidebar-wide') return 'list';
  return null;
};

/** The id the resizable edge of the wide column controls, inside the app's shadow root. */
export const PAGE_LIST_ID = 'dpk-page-list';

/**
 * How narrow and wide the reader may make the wide column, and the width it
 * starts at (and returns to on a double-click). A column of names needs less
 * than a template's sidebar: it holds one line of text per page.
 */
export const PAGE_LIST_WIDTH = { min: 160, max: 400, default: 220 } as const;
