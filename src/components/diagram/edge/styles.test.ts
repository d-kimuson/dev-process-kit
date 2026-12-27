import { describe, expect, it } from 'vitest';

import { rulesOf, sheetText } from '../../../core/sheet-rules.testing';
import { edgeStyles } from './styles';

const sheet = sheetText(edgeStyles);
const rules = rulesOf(sheet);

describe('edge flow styling', () => {
  it('animates the line itself instead of drawing a separate overlay on top of it', () => {
    expect(sheet).not.toContain('.d-edge-flow');
    expect(rules.some((rule) => rule.selector.includes('.d-edge-flow'))).toBe(false);
    const flow = rules.filter((rule) => rule.selector.includes('.is-flowing'));
    expect(flow.length).toBeGreaterThan(0);
    for (const rule of flow) {
      expect(rule.selector).toContain('.d-edge-path');
      expect(rule.selector).not.toContain('.d-edge-flow');
    }
    expect(flow.some((rule) => rule.declarations.includes('animation: d-edge-flow'))).toBe(true);
  });

  it('gives solid flow lines a moving dash pattern and keeps dashed/dotted periods', () => {
    expect(sheet).toContain('--d-edge-flow-offset: -11px');
    expect(sheet).toContain('--d-edge-flow-offset: -9px');
    expect(sheet).toContain('--d-edge-flow-offset: -4.1px');
    expect(rules.some((rule) => rule.declarations.includes('stroke-dasharray: 6 5'))).toBe(true);
  });

  it('stops the animation under reduced motion', () => {
    expect(sheet).toContain('@media (prefers-reduced-motion: reduce)');
    expect(
      rules.some((rule) => rule.selector.includes('.is-flowing') && rule.declarations.includes('animation: none')),
    ).toBe(true);
  });
});
