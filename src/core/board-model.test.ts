import { describe, expect, it } from 'vitest';

import { EMPTY_TAG_STATE, tagStateMatches, toTagMatch, type TagMatch, type TagState } from './board-model';

const MODES: readonly TagMatch[] = ['all', 'any'];
const TAGS = ['a', 'b', 'c'] as const;

/** Every subset of the tags, as the reader could have picked them. */
const subsets = (tags: readonly string[]): readonly (readonly string[])[] =>
  tags.reduce<readonly (readonly string[])[]>((sets, tag) => [...sets, ...sets.map((set) => [...set, tag])], [[]]);

describe('toTagMatch', () => {
  it('keeps the two modes and sends everything else to the default', () => {
    expect(toTagMatch('all')).toBe('all');
    expect(toTagMatch('any')).toBe('any');
    expect(toTagMatch('single')).toBe('all');
    expect(toTagMatch(undefined)).toBe('all');
    expect(toTagMatch(null)).toBe('all');
    expect(toTagMatch(1)).toBe('all');
  });

  it('is idempotent', () => {
    for (const value of ['all', 'any', 'single', '', null, 3]) {
      expect(toTagMatch(toTagMatch(value))).toBe(toTagMatch(value));
    }
  });

  it('is the mode an untouched state starts in', () => {
    expect(EMPTY_TAG_STATE.match).toBe('all');
    expect(toTagMatch(EMPTY_TAG_STATE.match)).toBe('all');
  });
});

describe('tagStateMatches', () => {
  it('passes everything while nothing is picked', () => {
    for (const match of MODES) expect(tagStateMatches(['a'], { active: [], match })).toBe(true);
  });

  it('needs every picked tag in AND, and at least one in OR', () => {
    for (const active of subsets(TAGS)) {
      const state = (match: TagMatch): TagState => ({ active, match });
      for (const item of subsets(TAGS)) {
        // An empty pick passes everything, whatever the mode: `every` says so by itself.
        expect(tagStateMatches(item, state('all'))).toBe(active.every((tag) => item.includes(tag)));
        expect(tagStateMatches(item, state('any'))).toBe(
          active.length === 0 || active.some((tag) => item.includes(tag)),
        );
        // Widening the mode never narrows what passes.
        const inAll = tagStateMatches(item, state('all'));
        expect(!inAll || tagStateMatches(item, state('any'))).toBe(true);
      }
    }
  });
});
