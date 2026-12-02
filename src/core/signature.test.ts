import { describe, expect, it } from 'vitest';

import { ChangedSignature } from './signature';

describe('ChangedSignature', () => {
  it('accepts a value only when its JSON differs from the last accepted one', () => {
    const signature = new ChangedSignature();
    expect(signature.accept([1, { a: 'x' }])).toBe(true);
    expect(signature.accept([1, { a: 'x' }])).toBe(false);
    expect(signature.accept([2])).toBe(true);
  });

  it('accepts the same value again after a reset', () => {
    const signature = new ChangedSignature();
    signature.accept(['a']);
    signature.reset();
    expect(signature.accept(['a'])).toBe(true);
  });
});
