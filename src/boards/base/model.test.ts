import { describe, expect, it } from 'vitest';

import { clearTags, setTagMatch, tagCounts, toggleTag } from './model';

describe('toggleTag', () => {
  it('adds a tag that is not picked and removes one that is', () => {
    expect(toggleTag({ active: [], match: 'all' }, 'a')).toEqual({ active: ['a'], match: 'all' });
    expect(toggleTag({ active: ['a', 'b'], match: 'all' }, 'a')).toEqual({ active: ['b'], match: 'all' });
  });

  it('comes back to the same pick when the same tag is toggled twice, in either mode', () => {
    for (const match of ['all', 'any'] as const) {
      const start = { active: ['a', 'c'], match };
      const sorted = (state: { active: readonly string[] }) => [...state.active].sort();
      expect(sorted(toggleTag(toggleTag(start, 'b'), 'b'))).toEqual(sorted(start));
      expect(sorted(toggleTag(toggleTag(start, 'a'), 'a'))).toEqual(sorted(start));
    }
  });
});

describe('setTagMatch', () => {
  it('keeps the pick, whichever mode it switches to', () => {
    const picked = { active: ['a', 'b'], match: 'all' } as const;
    expect(setTagMatch(picked, 'any')).toEqual({ active: ['a', 'b'], match: 'any' });
    expect(setTagMatch({ active: ['a', 'b'], match: 'any' }, 'all')).toEqual({ active: ['a', 'b'], match: 'all' });
  });
});

describe('clearTags', () => {
  it('drops the pick but keeps the mode', () => {
    expect(clearTags({ active: ['a'], match: 'any' })).toEqual({ active: [], match: 'any' });
  });
});

describe('tagCounts', () => {
  it('counts each tag once per item, in first-appearance order', () => {
    expect(tagCounts([['a'], ['a', 'a', 'b'], []])).toEqual([
      { tag: 'a', count: 2 },
      { tag: 'b', count: 1 },
    ]);
  });
});
