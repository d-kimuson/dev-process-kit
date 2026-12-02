import { describe, expect, it } from 'vitest';

import { switcherRowAfterArrow } from './switcher';

describe('switcherRowAfterArrow', () => {
  it('steps one row, wrapping at either end', () => {
    expect(switcherRowAfterArrow('ArrowDown', 0, 3)).toBe(1);
    expect(switcherRowAfterArrow('ArrowDown', 2, 3)).toBe(0);
    expect(switcherRowAfterArrow('ArrowUp', 0, 3)).toBe(2);
    expect(switcherRowAfterArrow('ArrowUp', 1, 3)).toBe(0);
  });

  it('starts at the first row going down and the last going up when the focus is on none of them', () => {
    expect(switcherRowAfterArrow('ArrowDown', -1, 3)).toBe(0);
    expect(switcherRowAfterArrow('ArrowUp', -1, 3)).toBe(2);
  });

  // The right-click menu moves on the two arrows and leaves Home, End and every
  // other key to the browser; the popover follows it rather than inventing a
  // second set of rules for the same kind of list.
  it('leaves the other keys, and a list of no rows, to the browser', () => {
    expect(switcherRowAfterArrow('Tab', 0, 3)).toBeNull();
    expect(switcherRowAfterArrow('Home', 1, 3)).toBeNull();
    expect(switcherRowAfterArrow('End', 1, 3)).toBeNull();
    expect(switcherRowAfterArrow('ArrowDown', 0, 0)).toBeNull();
  });
});
