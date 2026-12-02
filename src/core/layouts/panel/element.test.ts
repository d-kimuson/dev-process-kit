import { describe, expect, it } from 'vitest';

import { rulesOf, sheetText } from '../../sheet-rules.testing';
import { DpkInternalLayoutPanel } from './element';

const panel = sheetText(DpkInternalLayoutPanel.styles);

/** The rules for the column beside the panel, opened or not (the panel styles it through its state). */
const columnRules = rulesOf(panel).filter((rule) => /(?:^|[\s>])\.main$/.test(rule.selector));

describe("the side panel's column", () => {
  // The menu comes in with an open panel and floats along its left edge, over the page: the column keeps no room for it.
  it('keeps no room for the menu, so the page reaches the panel', () => {
    expect(columnRules.length).toBeGreaterThan(0);
    for (const rule of columnRules) expect(rule.declarations).not.toContain('padding');
  });
});
