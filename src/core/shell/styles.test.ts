import { describe, expect, it } from 'vitest';

import { declarationsFor, sheetText } from '../sheet-rules.testing';
import { chromeStyles } from './styles';

const chrome = sheetText(chromeStyles);

describe("the shell's main column", () => {
  // The menu floats over the page (ADR 20261202), so the column keeps no room for it: on a wide screen it reaches the screen's edge.
  it('reaches the edge the menu floats over, a filled column included', () => {
    const rules = declarationsFor(chrome, '.dpk-main-body[data-fill]');
    expect(rules.length).toBeGreaterThan(0);
    for (const declarations of rules) expect(declarations).not.toContain('padding-right');
  });

  // The menu covers the right edge otherwise, and the title bar's own controls sit at that edge.
  it('keeps the title bar clear of a menu docked on the right', () => {
    const rules = declarationsFor(chrome, '.dpk-title-bar');
    expect(rules.join('\n')).toContain('padding-right: var(--dpk-floating-menu-clearance, 0px)');
  });

  it("keeps a filled column's title bar clear of it as well", () => {
    const rules = declarationsFor(chrome, '.dpk-main-body[data-fill] > .dpk-title-bar');
    expect(rules.join('\n')).toContain('calc(16px + var(--dpk-floating-menu-clearance, 0px))');
  });
});
