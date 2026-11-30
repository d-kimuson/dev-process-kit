import { describe, expect, it } from 'vitest';

import { PAGE_LIST_WIDTH, pageColumnOf, parsePageNav } from './page-nav';

describe('parsePageNav', () => {
  it.each([
    ['none', 'none'],
    ['sidebar', 'sidebar'],
    ['sidebar-wide', 'sidebar-wide'],
  ])('reads %s as itself', (value, expected) => {
    expect(parsePageNav(value)).toBe(expected);
  });

  it.each([[null], [undefined], [''], ['header'], ['sidebar-wide '], ['wide']])(
    'falls back to the header switcher for %s',
    (value) => {
      expect(parsePageNav(value)).toBe('switcher');
    },
  );
});

describe('pageColumnOf', () => {
  it('draws a column only for the two values that list the pages', () => {
    expect(pageColumnOf('sidebar')).toBe('rail');
    expect(pageColumnOf('sidebar-wide')).toBe('list');
    expect(pageColumnOf('switcher')).toBeNull();
    expect(pageColumnOf('none')).toBeNull();
  });
});

describe('PAGE_LIST_WIDTH', () => {
  it('keeps the column narrow enough to leave the page its room', () => {
    expect(PAGE_LIST_WIDTH.min).toBeLessThan(PAGE_LIST_WIDTH.default);
    expect(PAGE_LIST_WIDTH.default).toBeLessThan(PAGE_LIST_WIDTH.max);
  });
});
