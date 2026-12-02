export type PageNav = 'switcher' | 'none' | 'sidebar' | 'sidebar-wide';

export const parsePageNav = (value: string | null | undefined): PageNav =>
  value === 'none' || value === 'sidebar' || value === 'sidebar-wide' ? value : 'switcher';

export type PageColumn = 'rail' | 'list';

export const pageColumnOf = (nav: PageNav): PageColumn | null => {
  if (nav === 'sidebar') return 'rail';
  if (nav === 'sidebar-wide') return 'list';
  return null;
};

export const PAGE_LIST_ID = 'dpk-page-list';

/**
 * A column of names needs less than a template's sidebar: it holds one line of
 * text per page.
 */
export const PAGE_LIST_WIDTH = { min: 160, max: 400, default: 220 } as const;
