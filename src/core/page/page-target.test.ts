// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { pageLocalRef, pageLocalTarget, qualify, qualifyRef, splitPage } from './page-target';

describe('page targets', () => {
  it('splits the page off a stored target, quoted element words and all', () => {
    expect(splitPage({ type: 'story', id: 'checkout.pay@shop' })).toEqual({
      page: 'shop',
      target: { type: 'story', id: 'checkout.pay' },
    });
    // An element comment's locator ends with what the element said, which may hold an `@`.
    expect(splitPage({ type: 'node', id: 'main > button.save "Pay now"@shop' })).toEqual({
      page: 'shop',
      target: { type: 'node', id: 'main > button.save "Pay now"' },
    });
    expect(splitPage({ type: 'node', id: 'main > p "mail me @shop"@shop' })?.page).toBe('shop');
    expect(splitPage({ type: 'app', id: 'app' })).toBeNull();
  });

  it('gives back the target the page itself knows, for anything the app qualified', () => {
    expect(pageLocalTarget({ type: 'element', id: 'card/x@kanban' })).toEqual({ type: 'element', id: 'card/x' });
    expect(pageLocalTarget({ type: 'page', id: 'plain' })).toEqual({ type: 'page', id: 'plain' });
    expect(pageLocalRef('element:card/x@kanban')).toBe('element:card/x');
    expect(pageLocalRef('node:main > p "Body"@plain')).toBe('node:main > p "Body"');
    expect(pageLocalRef('section:decision')).toBe('section:decision');
  });

  it('round-trips what qualify writes', () => {
    expect(pageLocalRef(qualifyRef('section:goal', 'first'))).toBe('section:goal');
    expect(pageLocalTarget(qualify({ type: 'node', id: 'main > p "Body"' }, 'first'))).toEqual({
      type: 'node',
      id: 'main > p "Body"',
    });
  });
});
