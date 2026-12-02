import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LABEL_TOOLTIP_DELAY, watchShortenedLabels } from './watch';

/** A label the browser clips with an ellipsis: wider text than the box it was given. */
const shortenedLabel = (text: string): HTMLElement => {
  const element = document.createElement('span');
  element.textContent = text;
  element.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  Object.defineProperty(element, 'clientWidth', { value: 60, configurable: true });
  Object.defineProperty(element, 'clientHeight', { value: 20, configurable: true });
  Object.defineProperty(element, 'scrollWidth', { value: 220, configurable: true });
  Object.defineProperty(element, 'scrollHeight', { value: 20, configurable: true });
  return element;
};

/** A label that fits its box and is drawn in full. */
const fullLabel = (text: string): HTMLElement => {
  const element = shortenedLabel(text);
  Object.defineProperty(element, 'scrollWidth', { value: 60, configurable: true });
  return element;
};

const tooltipOf = (): HTMLElement | null => {
  const host = document.querySelector<HTMLElement>('[data-dpk-label-tooltip]');
  return host;
};

/** What the tooltip says, or nothing while it is not up. */
const tooltipText = (): string => {
  const host = tooltipOf();
  if (host?.hasAttribute('data-shown') !== true) return '';
  return host.shadowRoot?.querySelector('.bubble')?.textContent ?? '';
};

const tooltipDetail = (): string => {
  const detail = tooltipOf()?.shadowRoot?.querySelector<HTMLElement>('.detail');
  if (detail?.hidden !== false) return '';
  return tooltipText() === '' ? '' : (detail.textContent ?? '');
};

const hover = (element: Element, type: 'pointerover' | 'pointerout' = 'pointerover'): void => {
  element.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true }));
};

describe('watchShortenedLabels', () => {
  let scope: HTMLElement;
  let stop: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    scope = document.createElement('div');
    document.body.append(scope);
    stop = watchShortenedLabels(scope);
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it('offers the full text of a shortened label once the pointer rests on it', () => {
    const label = shortenedLabel('Order service (edge)');
    scope.append(label);
    hover(label);
    expect(tooltipText()).toBe('');
    vi.advanceTimersByTime(LABEL_TOOLTIP_DELAY);
    expect(tooltipText()).toBe('Order service (edge)');
  });

  it('offers nothing for a label drawn in full', () => {
    const label = fullLabel('Payment');
    scope.append(label);
    hover(label);
    vi.advanceTimersByTime(LABEL_TOOLTIP_DELAY * 4);
    expect(tooltipText()).toBe('');
  });

  it('takes the tooltip away when the pointer leaves the label', () => {
    const label = shortenedLabel('Order service (edge)');
    scope.append(label);
    hover(label);
    vi.advanceTimersByTime(LABEL_TOOLTIP_DELAY);
    expect(tooltipText()).toBe('Order service (edge)');
    hover(label, 'pointerout');
    expect(tooltipText()).toBe('');
  });

  it('does not offer a tooltip for a pointer that only passes over the label', () => {
    const label = shortenedLabel('Order service (edge)');
    scope.append(label);
    hover(label);
    vi.advanceTimersByTime(LABEL_TOOLTIP_DELAY - 1);
    hover(label, 'pointerout');
    vi.advanceTimersByTime(LABEL_TOOLTIP_DELAY * 2);
    expect(tooltipText()).toBe('');
  });

  it('offers the full text as soon as a shortened label takes keyboard focus', () => {
    const label = shortenedLabel('Order service (edge)');
    label.tabIndex = 0;
    scope.append(label);
    label.focus();
    expect(tooltipText()).toBe('Order service (edge)');
  });

  it('offers the full text when the card that holds a shortened name takes focus', () => {
    const card = document.createElement('button');
    card.append(shortenedLabel('Order service (edge)'));
    scope.append(card);
    card.focus();
    expect(tooltipText()).toBe('Order service (edge)');
  });

  it('keeps a description the drawing attached to the label, under the full text', () => {
    const node = document.createElement('button');
    node.setAttribute('title', 'What the buyer does.');
    const label = shortenedLabel('Browser');
    node.append(label);
    scope.append(node);
    hover(label);
    vi.advanceTimersByTime(LABEL_TOOLTIP_DELAY);
    expect(tooltipText()).toBe('BrowserWhat the buyer does.');
    expect(tooltipDetail()).toBe('What the buyer does.');
    // The browser's own tooltip is held back while the kit's explains the label.
    expect(node.getAttribute('title')).toBe('');
    hover(label, 'pointerout');
    expect(node.getAttribute('title')).toBe('What the buyer does.');
  });

  it('shows a shortened label declared by a board that cut the text itself', () => {
    const label = fullLabel('Order s…');
    label.setAttribute('data-dpk-full-text', 'Order service');
    scope.append(label);
    hover(label);
    vi.advanceTimersByTime(LABEL_TOOLTIP_DELAY);
    expect(tooltipText()).toBe('Order service');
  });

  it('stops watching once the returned function is called', () => {
    const label = shortenedLabel('Order service (edge)');
    scope.append(label);
    stop();
    hover(label);
    vi.advanceTimersByTime(LABEL_TOOLTIP_DELAY * 2);
    expect(tooltipText()).toBe('');
  });
});
