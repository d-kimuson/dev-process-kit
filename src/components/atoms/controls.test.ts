import { describe, expect, it } from 'vitest';

import { controlAtom } from './controls';

describe('controlAtom', () => {
  const css = controlAtom.cssText;

  it('declares the form control atoms (input, textarea, select) and their states', () => {
    expect(css).toContain('.dpk-input');
    expect(css).toContain('.dpk-textarea');
    expect(css).toContain('.dpk-select');
    expect(css).toContain('.dpk-input, .dpk-textarea)::placeholder');
  });
});
