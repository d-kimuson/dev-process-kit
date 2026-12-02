import { afterEach, describe, expect, it } from 'vitest';

import {
  cleanLabelText,
  compositionChain,
  FULL_TEXT_ATTRIBUTE,
  shortenedLabelAt,
  shortenedLabelWithin,
  shortenedTextOf,
  titledAncestorOf,
} from './shortened-text';

const size = (element: HTMLElement, box: { readonly width: number; readonly height: number }): void => {
  Object.defineProperty(element, 'clientWidth', { value: box.width, configurable: true });
  Object.defineProperty(element, 'clientHeight', { value: box.height, configurable: true });
};

const overflow = (element: HTMLElement, box: { readonly width: number; readonly height: number }): void => {
  Object.defineProperty(element, 'scrollWidth', { value: box.width, configurable: true });
  Object.defineProperty(element, 'scrollHeight', { value: box.height, configurable: true });
};

/** A label the browser clips: one line, an ellipsis, wider text than box. */
const ellipsized = (text: string): HTMLElement => {
  const element = document.createElement('span');
  element.textContent = text;
  element.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  size(element, { width: 60, height: 20 });
  overflow(element, { width: 220, height: 20 });
  document.body.append(element);
  return element;
};

/** A label the browser cuts after three lines: a clamp box that keeps fewer lines than its text has. */
const clamped = (text: string): HTMLElement => {
  const element = document.createElement('span');
  element.textContent = text;
  element.style.cssText = 'display:block;overflow:hidden';
  element.style.setProperty('-webkit-line-clamp', '3');
  size(element, { width: 120, height: 48 });
  overflow(element, { width: 120, height: 160 });
  document.body.append(element);
  return element;
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('cleanLabelText', () => {
  it('collapses the whitespace a drawing laid out with', () => {
    expect(cleanLabelText('  Order\n  service\t(edge)  ')).toBe('Order service (edge)');
  });
});

describe('shortenedTextOf', () => {
  it('reads the full text of a label the browser clips with an ellipsis', () => {
    expect(shortenedTextOf(ellipsized('Order service (edge)'))).toBe('Order service (edge)');
  });

  it('reads the full text of a label the browser clamps to its lines', () => {
    expect(shortenedTextOf(clamped('A long description that the box keeps to three lines'))).toBe(
      'A long description that the box keeps to three lines',
    );
  });

  it('reads nothing from a label that fits its box', () => {
    const element = document.createElement('span');
    element.textContent = 'Payment';
    element.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    size(element, { width: 120, height: 20 });
    overflow(element, { width: 120, height: 20 });
    expect(shortenedTextOf(element)).toBeNull();
  });

  it('reads nothing from a box that clips its content for another reason than a shortened label', () => {
    const element = document.createElement('span');
    element.textContent = 'Screen readers only';
    element.style.cssText = 'display:block;overflow:hidden';
    size(element, { width: 1, height: 1 });
    overflow(element, { width: 220, height: 20 });
    expect(shortenedTextOf(element)).toBeNull();
  });

  it('reads nothing from a box that scrolls its text on purpose', () => {
    const element = document.createElement('div');
    element.textContent = 'A long line the reader scrolls sideways';
    element.style.cssText = 'display:block;overflow-x:auto;text-overflow:ellipsis;white-space:nowrap';
    size(element, { width: 60, height: 20 });
    overflow(element, { width: 220, height: 20 });
    expect(shortenedTextOf(element)).toBeNull();
  });

  it('reads the full text a board declared for a label it cut before drawing it', () => {
    const element = document.createElement('span');
    element.textContent = 'Order s…';
    element.setAttribute(FULL_TEXT_ATTRIBUTE, 'Order service');
    size(element, { width: 60, height: 20 });
    overflow(element, { width: 60, height: 20 });
    expect(shortenedTextOf(element)).toBe('Order service');
  });

  it('reads nothing from a declaration that holds no text', () => {
    const element = document.createElement('span');
    element.setAttribute(FULL_TEXT_ATTRIBUTE, '   ');
    expect(shortenedTextOf(element)).toBeNull();
  });

  it('reads nothing from an SVG label the board did not declare', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.textContent = 'Order service';
    svg.append(text);
    document.body.append(svg);
    expect(shortenedTextOf(text)).toBeNull();
  });
});

describe('shortenedLabelAt', () => {
  it('finds the shortened label the pointer reached inside a drawn node', () => {
    const scope = document.createElement('div');
    const node = document.createElement('button');
    const label = ellipsized('Order service (edge)');
    node.append(label);
    scope.append(node);
    document.body.append(scope);
    expect(shortenedLabelAt(compositionChain(label, scope), scope)?.text).toBe('Order service (edge)');
  });

  it('finds a shortened label through the shadow root it is drawn in', () => {
    const scope = document.createElement('div');
    const card = document.createElement('div');
    const shadow = card.attachShadow({ mode: 'open' });
    const label = ellipsized('Checkout orchestration');
    shadow.append(label);
    scope.append(card);
    document.body.append(scope);
    // The card itself carries no text; the label inside its shadow root does.
    expect(shortenedLabelAt(compositionChain(card, scope), scope)).toBeNull();
    expect(shortenedLabelAt(compositionChain(label, scope), scope)?.text).toBe('Checkout orchestration');
  });

  it('prefers the label a board declared over a clipped line of it', () => {
    const scope = document.createElement('div');
    const label = document.createElement('span');
    label.textContent = 'Order s…';
    label.setAttribute(FULL_TEXT_ATTRIBUTE, 'Order service');
    const line = ellipsized('Order service');
    label.append(line);
    scope.append(label);
    document.body.append(scope);
    expect(shortenedLabelAt(compositionChain(line, scope), scope)?.text).toBe('Order service');
    expect(shortenedLabelAt(compositionChain(line, scope), scope)?.element).toBe(label);
  });

  it('leaves the scope itself out, however wide its text', () => {
    const scope = document.createElement('div');
    const label = ellipsized('Order service');
    scope.append(label);
    document.body.append(scope);
    Object.defineProperty(scope, 'clientWidth', { value: 40, configurable: true });
    Object.defineProperty(scope, 'scrollWidth', { value: 400, configurable: true });
    scope.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    expect(shortenedLabelAt(compositionChain(scope, scope), scope)).toBeNull();
  });
});

describe('shortenedLabelWithin', () => {
  it('finds the shortened name a focusable card draws inside itself', () => {
    const card = document.createElement('button');
    card.append(ellipsized('Order service (edge)'));
    document.body.append(card);
    expect(shortenedLabelWithin(card)?.text).toBe('Order service (edge)');
  });

  it('finds nothing within a card drawn in full', () => {
    const card = document.createElement('button');
    const label = document.createElement('span');
    label.textContent = 'Payment';
    label.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    size(label, { width: 120, height: 20 });
    overflow(label, { width: 120, height: 20 });
    card.append(label);
    document.body.append(card);
    expect(shortenedLabelWithin(card)).toBeNull();
  });
});

describe('titledAncestorOf', () => {
  it('finds the explanation the drawing attached to the label', () => {
    const scope = document.createElement('div');
    const node = document.createElement('button');
    node.setAttribute('title', 'What the buyer does.');
    node.append(ellipsized('Browser'));
    scope.append(node);
    document.body.append(scope);
    expect(titledAncestorOf(node.firstElementChild as Element, scope)).toBe(node);
  });

  it('finds none when the drawing attached no explanation', () => {
    const scope = document.createElement('div');
    const label = ellipsized('Browser');
    scope.append(label);
    document.body.append(scope);
    expect(titledAncestorOf(label, scope)).toBeNull();
  });
});
