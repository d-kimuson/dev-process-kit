/**
 * Keeps the shell's hover card inside the window.
 *
 * The card is the `::after` of a `.dpk-chrome-action[data-tooltip]`, placed by
 * the shell's own CSS ([`hover-card.ts`](hover-card.ts) says why it is CSS). A
 * button beside an edge of the window — every button of the floating menu, the
 * sidebar's own controls when they are folded — draws its card past that edge,
 * so this reads the card where the CSS put it and writes the nudge back in as
 * the `--dpk-tip-shift-*` the card's own `translate` carries.
 *
 * It measures the card through its resolved style rather than restating the
 * CSS: the card's side, size and offsets stay the stylesheet's to decide, and
 * this only answers how far they land outside the window.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';

import {
  HOVER_CARD_MARGIN,
  hoverCardBox,
  hoverCardShift,
  type HoverCardBox,
  type HoverCardOffsets,
} from './hover-card';

/** A button that names itself in a card. */
const CARD_BUTTON = '.dpk-chrome-action[data-tooltip]';

/** The properties the card's own CSS reads its nudge from. */
const SHIFT_X = '--dpk-tip-shift-x';
const SHIFT_Y = '--dpk-tip-shift-y';

/** One side of the card's offsets: a length in pixels, or `null` where the style says `auto`. */
const lengthOf = (value: string): number | null => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** What a leaving pointer or focus moved to, if it says. */
const relatedTargetOf = (event: Event): Node | null => {
  const related: unknown = 'relatedTarget' in event ? event.relatedTarget : null;
  return related instanceof Node ? related : null;
};

const viewport = (): HoverCardBox => ({
  left: 0,
  top: 0,
  width: window.innerWidth,
  height: window.innerHeight,
});

export class HoverCardController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  /** The button whose card is measured now, so moving within one does not measure again. */
  #shown: HTMLElement | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement) {
    this.#host = host;
    host.addController(this);
  }

  hostConnected(): void {
    this.#host.addEventListener('pointerover', this.#onEnter);
    this.#host.addEventListener('focusin', this.#onEnter);
    this.#host.addEventListener('pointerout', this.#onLeave);
    this.#host.addEventListener('focusout', this.#onLeave);
  }

  hostDisconnected(): void {
    this.#host.removeEventListener('pointerover', this.#onEnter);
    this.#host.removeEventListener('focusin', this.#onEnter);
    this.#host.removeEventListener('pointerout', this.#onLeave);
    this.#host.removeEventListener('focusout', this.#onLeave);
    this.#clear();
  }

  /** The button under the pointer or the focus, found through the shadow roots it sits in. */
  #buttonOf = (event: Event): HTMLElement | null => {
    const target = event.composedPath()[0];
    return target instanceof Element ? target.closest<HTMLElement>(CARD_BUTTON) : null;
  };

  #onEnter = (event: Event): void => {
    const button = this.#buttonOf(event);
    if (button === null) return;
    // Moving within the button (over its icon) fires again for the same card.
    if (button !== this.#shown) {
      this.#clear();
      this.#shown = button;
    }
    this.#place(button);
  };

  #onLeave = (event: Event): void => {
    const button = this.#buttonOf(event);
    if (button === null || button !== this.#shown) return;
    // A pointer leaving for one of the button's own children (its icon) stays.
    const next = relatedTargetOf(event);
    if (next !== null && button.contains(next)) return;
    this.#clear();
  };

  #clear(): void {
    const shown = this.#shown;
    this.#shown = null;
    if (shown === null) return;
    shown.style.removeProperty(SHIFT_X);
    shown.style.removeProperty(SHIFT_Y);
  }

  /** Writes where the card the CSS draws for `button` has to move to stay in the window. */
  #place(button: HTMLElement): void {
    const card = getComputedStyle(button, '::after');
    // The expanded page navigation draws this same attribute as its visible
    // label, in the button's own flow: there is no card to place there.
    if (card.position !== 'absolute') return;
    const width = lengthOf(card.width);
    const height = lengthOf(card.height);
    if (width === null || height === null || width === 0 || height === 0) return;
    const offsets: HoverCardOffsets = {
      left: lengthOf(card.left),
      right: lengthOf(card.right),
      top: lengthOf(card.top),
      bottom: lengthOf(card.bottom),
    };
    const box = button.getBoundingClientRect();
    const shift = hoverCardShift(
      hoverCardBox(
        { left: box.left, top: box.top, width: box.width, height: box.height },
        { left: 0, top: 0, width, height },
        offsets,
      ),
      viewport(),
      HOVER_CARD_MARGIN,
    );
    button.style.setProperty(SHIFT_X, `${shift.x}px`);
    button.style.setProperty(SHIFT_Y, `${shift.y}px`);
  }
}
