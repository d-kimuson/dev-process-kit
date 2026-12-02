import { describe, expect, it } from 'vitest';

import { PAGE_LIST_WIDTH, parseExpanded, parsePageNav } from './page-nav';

describe('parsePageNav', () => {
  it.each([
    ['none', 'none'],
    ['sidebar', 'sidebar'],
    ['sidebar-wide', 'sidebar-wide'],
  ])('reads %s as itself', (value, expected) => {
    expect(parsePageNav(value)).toBe(expected);
  });

  it.each([[null], [undefined], [''], ['switcher'], ['sidebar-wide '], ['wide']])(
    'falls back to the folded sidebar for %s',
    (value) => {
      expect(parsePageNav(value)).toBe('sidebar');
    },
  );
});

describe('parseExpanded', () => {
  it('keeps a stored boolean and drops anything else', () => {
    expect(parseExpanded(true)).toBe(true);
    expect(parseExpanded(false)).toBe(false);
    expect(parseExpanded('true')).toBeNull();
    expect(parseExpanded(null)).toBeNull();
  });
});

describe('PAGE_LIST_WIDTH', () => {
  it('keeps the column narrow enough to leave the page its room', () => {
    expect(PAGE_LIST_WIDTH.min).toBeLessThan(PAGE_LIST_WIDTH.default);
    expect(PAGE_LIST_WIDTH.default).toBeLessThan(PAGE_LIST_WIDTH.max);
  });
});
