import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DpkTooltip, defineTooltip } from './index';

defineTooltip();

const mount = (attributes: Readonly<Record<string, string>> = {}, trigger = true): DpkTooltip => {
  const tooltip = document.createElement('dpk-tooltip');
  if (!(tooltip instanceof DpkTooltip)) throw new Error('did not upgrade');
  for (const [name, value] of Object.entries(attributes)) tooltip.setAttribute(name, value);
  if (trigger) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Undo';
    tooltip.append(button);
  }
  document.body.append(tooltip);
  return tooltip;
};

const textOf = (tooltip: DpkTooltip): string => tooltip.shadowRoot?.querySelector('.tip-text')?.textContent ?? '';

const detailOf = (tooltip: DpkTooltip): string => tooltip.shadowRoot?.querySelector('.tip-detail')?.textContent ?? '';

const enter = (element: Element): void => {
  element.dispatchEvent(new PointerEvent('pointerenter'));
};

const leave = (element: Element): void => {
  element.dispatchEvent(new PointerEvent('pointerleave'));
};

describe('<dpk-tooltip>', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  it('offers its content once the pointer rests on the wrapped trigger', async () => {
    const tooltip = mount({ content: 'Undo the last change', detail: 'Ctrl+Z' });
    await tooltip.updateComplete;
    expect(tooltip.open).toBe(false);
    enter(tooltip);
    expect(tooltip.open).toBe(false);
    vi.advanceTimersByTime(tooltip.delay);
    expect(tooltip.open).toBe(true);
    await tooltip.updateComplete;
    expect(textOf(tooltip)).toBe('Undo the last change');
    expect(detailOf(tooltip)).toBe('Ctrl+Z');
    leave(tooltip);
    expect(tooltip.open).toBe(false);
  });

  it('offers nothing for a pointer that only passes over the trigger', () => {
    const tooltip = mount({ content: 'Undo the last change' });
    enter(tooltip);
    vi.advanceTimersByTime(tooltip.delay - 1);
    leave(tooltip);
    vi.advanceTimersByTime(tooltip.delay * 2);
    expect(tooltip.open).toBe(false);
  });

  it('offers its content at once when the trigger takes keyboard focus', async () => {
    const tooltip = mount({ content: 'Undo the last change' });
    await tooltip.updateComplete;
    tooltip.querySelector('button')?.focus();
    tooltip.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(tooltip.open).toBe(true);
    await tooltip.updateComplete;
    expect(textOf(tooltip)).toBe('Undo the last change');
  });

  it('waits the delay it was given', async () => {
    const tooltip = mount({ content: 'Undo', delay: '0' });
    await tooltip.updateComplete;
    enter(tooltip);
    expect(tooltip.open).toBe(true);
  });

  it('points at markup it does not wrap, for a caller that draws the label elsewhere', () => {
    const tooltip = mount({}, false);
    const label = document.createElement('span');
    label.textContent = 'Order service (edge)';
    document.body.append(label);
    tooltip.showFor(label, { text: 'Order service (edge)', detail: 'apps/orders' });
    return tooltip.updateComplete.then(() => {
      expect(tooltip.open).toBe(true);
      expect(textOf(tooltip)).toBe('Order service (edge)');
      expect(detailOf(tooltip)).toBe('apps/orders');
      tooltip.hide();
      return tooltip.updateComplete.then(() => expect(tooltip.open).toBe(false));
    });
  });

  it('leaves out the second line when there is none', async () => {
    const tooltip = mount({ content: 'Undo' });
    tooltip.showFor(tooltip, { text: 'Undo' });
    await tooltip.updateComplete;
    expect(detailOf(tooltip)).toBe('');
  });

  it('falls back to the top side for a placement it does not know', async () => {
    const tooltip = mount({ content: 'Undo', placement: 'diagonal' });
    await tooltip.updateComplete;
    expect(tooltip.placement).toBe('top');
  });

  it('draws a card that never takes the pointer and grows to its text before it wraps', () => {
    const tooltip = mount({ content: 'Undo' });
    const root = tooltip.shadowRoot as ShadowRoot | null;
    const adopted = [...(root?.adoptedStyleSheets ?? [])].map((sheet) =>
      [...sheet.cssRules].map((rule) => rule.cssText).join('\n'),
    );
    const inline = [...(root?.querySelectorAll('style') ?? [])].map((style) => style.textContent ?? '');
    const rules = [...adopted, ...inline].join('\n');
    expect(rules).toContain('pointer-events: none');
    expect(rules).toContain('max-width: min(320px, calc(100vw - 16px))');
    expect(rules).toContain('background: var(--dpk-paper-raised)');
  });
});

describe('the page-wide label card', () => {
  it('takes no line under the page it is mounted beside', async () => {
    const tooltip = mount({ 'data-dpk-label-tooltip': '' }, false);
    await tooltip.updateComplete;
    expect(getComputedStyle(tooltip).display).toBe('contents');
    expect(getComputedStyle(mount()).display).toBe('inline-block');
    document.body.replaceChildren();
  });
});
