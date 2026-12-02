import type { CSSResult } from 'lit';

import { closePopover, openPopover } from '../../lib/dom/popover';
import { tokens } from '../theme';
import { labelTooltipStyles } from './styles';

/** How wide the tooltip draws before it wraps, and the most of the screen it may take. */
const MAX_WIDTH = 320;
const MAX_HEIGHT = 240;

/** What a shortened label has to say: its full text, and the drawing's own explanation when it has one. */
export type LabelTooltipContent = {
  readonly text: string;
  readonly detail: string | null;
};

export type LabelTooltip = {
  readonly show: (anchor: Element, content: LabelTooltipContent) => void;
  readonly hide: () => void;
};

const tooltips = new WeakMap<Document, LabelTooltip>();

const addStyle = (shadow: ShadowRoot, sheet: CSSResult): void => {
  const style = document.createElement('style');
  style.textContent = sheet.cssText;
  shadow.append(style);
};

/**
 * The scheme the anchor draws in. The tooltip hangs beside the page's body
 * rather than inside the board that asked for it, so it does not inherit the
 * board's stamped `color-scheme` and `light-dark()` would fall back to the
 * page's: the anchor's own resolved scheme is copied over instead. An anchor
 * that resolves both (the ordinary `prefers-color-scheme` case) leaves the
 * tooltip to inherit, which is the same answer the page already gives.
 */
const schemeOf = (anchor: Element): string | null => {
  const resolved = getComputedStyle(anchor).colorScheme ?? '';
  const named = resolved.split(/\s+/);
  const dark = named.includes('dark');
  const light = named.includes('light');
  if (dark === light) return null;
  if (dark) return 'dark';
  return 'light';
};

const create = (document: Document): LabelTooltip => {
  const host = document.createElement('div');
  host.setAttribute('popover', 'manual');
  host.setAttribute('aria-hidden', 'true');
  host.dataset['dpkLabelTooltip'] = '';
  const shadow = host.attachShadow({ mode: 'open' });
  addStyle(shadow, tokens);
  addStyle(shadow, labelTooltipStyles);
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  const text = document.createElement('span');
  const detail = document.createElement('span');
  detail.className = 'detail';
  detail.hidden = true;
  bubble.append(text, detail);
  shadow.append(bubble);

  let stop: (() => void) | null = null;
  let shown: { readonly anchor: Element; readonly content: LabelTooltipContent } | null = null;

  const mount = (): void => {
    if (host.isConnected) return;
    (document.body ?? document.documentElement).append(host);
  };

  const hide = (): void => {
    stop?.();
    stop = null;
    shown = null;
    delete host.dataset['shown'];
    closePopover(host);
  };

  const show = (anchor: Element, content: LabelTooltipContent): void => {
    if (shown?.anchor === anchor && shown.content.text === content.text && shown.content.detail === content.detail)
      return;
    mount();
    shown = { anchor, content };
    text.textContent = content.text;
    detail.textContent = content.detail ?? '';
    detail.hidden = content.detail === null;
    const scheme = schemeOf(anchor);
    if (scheme === null) host.style.removeProperty('color-scheme');
    else host.style.setProperty('color-scheme', scheme);
    host.dataset['shown'] = '';
    stop?.();
    stop = openPopover(
      host,
      anchor,
      { width: MAX_WIDTH, height: MAX_HEIGHT },
      { placement: 'top', trackTransform: true },
    );
  };

  return { show, hide };
};

/**
 * The tooltip one document shares. Every element that shows shortened labels
 * asks for this; a document with several diagrams still has one tooltip, which
 * each of them points at its own label.
 */
export const labelTooltipOf = (element: Element): LabelTooltip => {
  const document = element.ownerDocument;
  let tooltip = tooltips.get(document);
  if (tooltip === undefined) {
    tooltip = create(document);
    tooltips.set(document, tooltip);
  }
  return tooltip;
};
