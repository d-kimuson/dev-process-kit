import { LitElement, css, html, nothing, type CSSResultGroup, type PropertyValues } from 'lit';

import { tokens } from '../../core/theme-styles';
import { closePopover, openPopover } from '../../lib/dom/popover';

/** The most the tooltip may grow before its text wraps, and of the screen it may take. */
const MAX_WIDTH = 320;
const MAX_HEIGHT = 240;
/** How long the pointer rests on a trigger before the tooltip offers itself. */
const DEFAULT_DELAY = 400;

/** The side a tooltip opens on, before the screen pushes it back inside. */
export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

/** What a tooltip says: its text, and an optional second line — a key, a path, a unit. */
export type TooltipContent = {
  readonly text: string;
  readonly detail?: string | null;
};

const PLACEMENTS: ReadonlySet<string> = new Set<TooltipPlacement>(['top', 'bottom', 'left', 'right']);

const isPlacement = (value: string): value is TooltipPlacement => PLACEMENTS.has(value);

/** The side asked for, or the top for anything that is not a side the card knows. */
const placementOf = (value: string | null): TooltipPlacement => (value !== null && isPlacement(value) ? value : 'top');

/**
 * The scheme the trigger draws in. A wrapped tooltip inherits it anyway; a
 * surface pointed at an element somewhere else on the page (the kit's own
 * shortened labels) hangs beside the body instead, so the trigger's resolved
 * scheme is copied over — otherwise `light-dark()` would fall back to the
 * page's and the card could sit on the wrong paper.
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

/**
 * `<dpk-tooltip>` — one sentence about the thing under the pointer, in a small
 * card above it.
 *
 * It wraps its trigger: the slotted element (a button, an icon, a word) opens
 * the tooltip after `delay` on hover, and at once on keyboard focus. The same
 * element can instead be pointed at markup it cannot wrap — the kit's own
 * diagrams do that for a label they shortened (see `showFor`) — because a
 * diagram draws its labels deep inside its own shadow root.
 *
 * The card is a raised paper surface with a thin rule, the kit's radius and
 * shadow, ink text and an optional second line in mono `ink-soft` for a key or
 * a path. It opens in the top layer, so no canvas or scrolled column clips it,
 * is kept inside the viewport, grows to its text up to {@link MAX_WIDTH} and
 * wraps past that, and never takes the pointer: the reader keeps clicking,
 * dragging and selecting through it.
 */
export class DpkTooltip extends LitElement {
  static override styles: CSSResultGroup = [
    tokens,
    css`
      :host {
        display: inline-block;
      }

      /* The page-wide label card wraps nothing: no line of its own under the page. */
      :host([data-dpk-label-tooltip]) {
        display: contents;
      }

      .tip {
        /* A popover: the top layer is what keeps a diagram's canvas from
           cropping the card; the shared popover helper sets where it goes. */
        position: fixed;
        inset: auto;
        box-sizing: border-box;
        max-width: min(${MAX_WIDTH}px, calc(100vw - 16px));
        margin: 0;
        padding: 6px 10px;
        overflow: hidden;
        border: 1px solid var(--dpk-rule-strong);
        border-radius: var(--dpk-radius-sm);
        background: var(--dpk-paper-raised);
        color: var(--dpk-ink);
        font-family: var(--dpk-body);
        font-size: var(--dpk-text-xs);
        font-weight: 500;
        line-height: 1.5;
        text-align: left;
        text-transform: none;
        letter-spacing: normal;
        overflow-wrap: anywhere;
        box-shadow: var(--dpk-shadow-sm);
        pointer-events: none;
      }

      .tip:popover-open {
        animation: dpk-tip-in var(--dpk-dur-fast) var(--dpk-ease-out);
      }

      .tip-text {
        display: block;
        white-space: pre-line;
      }

      .tip-detail {
        display: block;
        margin-top: 2px;
        white-space: pre-line;
        color: var(--dpk-ink-soft);
        font-family: var(--dpk-mono);
        font-size: 11px;
        font-weight: 500;
      }

      @keyframes dpk-tip-in {
        from {
          opacity: 0;
          translate: 0 2px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .tip:popover-open {
          animation: none;
        }
      }
    `,
  ];

  static override properties = {
    content: { type: String },
    detail: { type: String },
    placement: { type: String, reflect: true },
    delay: { type: Number },
    open: { type: Boolean, reflect: true },
  };

  /** The tooltip's own text. */
  declare content: string;
  /** An optional second line: a key, a path, a unit. */
  declare detail: string | null;
  /** The side it opens on; the viewport pushes it back inside. */
  declare placement: TooltipPlacement;
  /** How long the pointer rests before it opens, in milliseconds. Focus ignores it. */
  declare delay: number;
  /** Whether the card is showing. Hover and focus set it; a host may set it too. */
  declare open: boolean;

  /** Anchored by `showFor` at markup this element does not wrap. */
  #anchor: Element | null = null;
  #stop: (() => void) | null = null;
  #shown: string | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    super();
    this.content = '';
    this.detail = null;
    this.placement = 'top';
    this.delay = DEFAULT_DELAY;
    this.open = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('pointerenter', this.#onPointerEnter);
    this.addEventListener('pointerleave', this.#onPointerLeave);
    this.addEventListener('focusin', this.#onFocusIn);
    this.addEventListener('focusout', this.#onFocusOut);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('pointerenter', this.#onPointerEnter);
    this.removeEventListener('pointerleave', this.#onPointerLeave);
    this.removeEventListener('focusin', this.#onFocusIn);
    this.removeEventListener('focusout', this.#onFocusOut);
    this.#cancel();
    this.#dismiss();
  }

  /**
   * Shows the tooltip beside `anchor`, whatever it says — for markup the
   * element cannot wrap, such as a diagram label drawn in another shadow root.
   * `hide()` takes it away again.
   */
  showFor(anchor: Element, content: TooltipContent): void {
    this.#anchor = anchor;
    this.content = content.text;
    this.detail = content.detail ?? null;
    this.open = true;
  }

  /** Hides the card, whether a trigger opened it or `showFor` did. */
  hide(): void {
    this.open = false;
  }

  /** The element a wrapped trigger hangs off: the slotted one, or this host. */
  #trigger(): Element {
    if (this.#anchor !== null) return this.#anchor;
    const slot = this.renderRoot.querySelector('slot');
    return slot?.assignedElements()[0] ?? this;
  }

  #cancel(): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
  }

  #onPointerEnter = (): void => {
    if (this.#anchor !== null) return;
    this.#cancel();
    if (this.delay <= 0) {
      this.open = true;
      return;
    }
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.open = true;
    }, this.delay);
  };

  #onPointerLeave = (): void => {
    if (this.#anchor !== null) return;
    this.#cancel();
    this.open = false;
  };

  #onFocusIn = (): void => {
    if (this.#anchor !== null) return;
    // A reader who tabbed here means to be here: no delay.
    this.#cancel();
    this.open = true;
  };

  #onFocusOut = (): void => {
    if (this.#anchor !== null) return;
    this.open = false;
  };

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('placement') && !PLACEMENTS.has(this.placement)) this.placement = placementOf(this.placement);
  }

  /** Placement needs the card in the DOM, so it is opened from here rather than from a click. */
  protected override updated(): void {
    const tip = this.renderRoot.querySelector<HTMLElement>('.tip');
    if (tip === null) return;
    if (this.open) this.#present(tip);
    else this.#dismiss();
  }

  #present(tip: HTMLElement): void {
    const anchor = this.#trigger();
    const signature = `${this.content}\u0000${this.detail ?? ''}`;
    if (this.#shown === signature && this.#stop !== null) return;
    this.#shown = signature;
    if (anchor !== this) {
      // The window the card hangs beside may resolve its own scheme; the card
      // sits at the body, so it copies that answer rather than the page's.
      const scheme = schemeOf(anchor);
      if (scheme === null) this.style.removeProperty('color-scheme');
      else this.style.setProperty('color-scheme', scheme);
    }
    const width = this.#naturalWidth(tip);
    this.#stop?.();
    this.#stop = openPopover(
      tip,
      anchor,
      { width, height: MAX_HEIGHT },
      { placement: placementOf(this.placement), trackTransform: true },
    );
  }

  /**
   * The width the card asks for on one line, up to {@link MAX_WIDTH}: a short
   * tooltip draws a short card rather than the widest one with empty space
   * beside it, and a long one keeps that width and wraps. A closed popover has
   * no box to measure, so it is laid out for the measurement and hidden again.
   */
  #naturalWidth(tip: HTMLElement): number {
    tip.style.display = 'block';
    tip.style.width = 'max-content';
    tip.style.whiteSpace = 'nowrap';
    const measured = tip.getBoundingClientRect().width;
    tip.style.removeProperty('display');
    tip.style.removeProperty('width');
    tip.style.removeProperty('white-space');
    return Math.min(MAX_WIDTH, Math.ceil(measured));
  }

  #dismiss(): void {
    this.#stop?.();
    this.#stop = null;
    this.#shown = null;
    const tip = this.renderRoot.querySelector<HTMLElement>('.tip');
    if (tip !== null) closePopover(tip);
  }

  protected override render(): unknown {
    return html`<slot></slot>
      <div class="tip" popover="manual" aria-hidden="true">
        <span class="tip-text">${this.content}</span>
        ${this.detail === null || this.detail === '' ? nothing : html`<span class="tip-detail">${this.detail}</span>`}
      </div>`;
  }
}
