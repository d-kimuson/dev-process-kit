import { describe, expect, it } from 'vitest';

import type { LayoutPoint } from './layered';

import { simplifyRoute } from './simplify';

const at = (x: number, y: number): LayoutPoint => ({ x, y });

describe('simplifyRoute', () => {
  it('keeps a bend and drops the point in the middle of a straight run', () => {
    expect(simplifyRoute([at(0, 0), at(10, 0), at(20, 0), at(20, 10)])).toEqual([at(0, 0), at(20, 0), at(20, 10)]);
  });

  it('does not repeat a point when a route runs back over itself', () => {
    expect(simplifyRoute([at(0, 0), at(10, 0), at(10, 10), at(10, 0), at(0, 0)])).toEqual([at(0, 0)]);
  });

  it('rounds every kept point to the given precision', () => {
    expect(simplifyRoute([at(0, 0), at(10.123, 4.567)], { precision: 1 })).toEqual([at(0, 0), at(10.1, 4.6)]);
  });
});
