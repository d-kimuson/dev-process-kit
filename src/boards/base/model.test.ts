import { describe, expect, it } from 'vitest';

import { tagCounts } from './model';

describe('tagCounts', () => {
  it('counts each tag once per item, in first-appearance order', () => {
    expect(tagCounts([['a'], ['a', 'a', 'b'], []])).toEqual([
      { tag: 'a', count: 2 },
      { tag: 'b', count: 1 },
    ]);
  });
});
