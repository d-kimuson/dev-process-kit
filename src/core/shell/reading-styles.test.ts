import { describe, expect, it } from 'vitest';

import { definePlainElement } from '../../views/plain/element';
import { readingStyles } from './reading-styles';

describe('reading styles', () => {
  it('adopts the heading sizes into the document once, when a view connects', () => {
    definePlainElement();
    const adopted = () => document.adoptedStyleSheets.filter((sheet) => sheet === readingStyles.styleSheet).length;
    document.body.append(document.createElement('dpk-view-plain'), document.createElement('dpk-view-plain'));
    expect(adopted()).toBe(1);
    document.body.replaceChildren();
  });

  it('leaves every rule at zero specificity, so the page’s own heading rules win', () => {
    const selectors = [...readingStyles.cssText.matchAll(/^\s*([^{}@]+)\{/gm)].map((match) => match[1]?.trim() ?? '');
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) expect(selector).toMatch(/^(:where\([^)]*\)\s*)+$/);
  });
});
