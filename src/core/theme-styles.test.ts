import { describe, expect, it } from 'vitest';

import { documentTokens, themeScope, tokens } from './theme-styles';

/** `themeScope` must emit exactly the same derived-token declarations as `tokens` and `documentTokens`, or a scoped brand looks different. */
describe('themeScope', () => {
  const css = themeScope.cssText;

  it('scopes to the data-dpk-theme attribute hook', () => {
    expect(css).toContain('[data-dpk-theme]');
  });

  it('declares the same derived accent/blue tokens as tokens and documentTokens', () => {
    const derivedTokens = [
      '--dpk-accent:',
      '--dpk-accent-strong:',
      '--dpk-accent-bright:',
      '--dpk-accent-soft:',
      '--dpk-accent-ink:',
      '--dpk-blue:',
      '--dpk-blue-strong:',
      '--dpk-blue-soft:',
    ];

    for (const declaration of derivedTokens) {
      expect(css).toContain(declaration);
    }

    // The block must appear byte-for-byte identically in all three exports: this is the guard against drift.
    const brandBlock = (source: string) => {
      const start = source.indexOf('--dpk-accent:');
      const end = source.indexOf('--dpk-blue-soft:');
      return source.slice(start, end);
    };

    expect(brandBlock(css)).toBe(brandBlock(tokens.cssText));
    expect(brandBlock(css)).toBe(brandBlock(documentTokens.cssText));
  });

  it('redeclares the brand derivation again under the light-dark() @supports block', () => {
    const occurrences = css.split('--dpk-accent:').length - 1;
    expect(occurrences).toBe(2);
    expect(css).toContain('@supports (color: light-dark(#000, #fff))');
  });
});
