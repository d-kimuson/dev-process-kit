import type { ReactiveController, ReactiveControllerHost } from 'lit';

import { closePopover, openPopover } from '../../lib/dom/popover';
import { reviewPlacementAt } from './review-popover';

const REVIEW_WIDTH = 440;

export type ReviewPopoverOptions = {
  readonly surface: () => HTMLElement | null;
  readonly anchor: () => Element | null;
  /** Their own press already decides what it does, so it is not a press outside the review. */
  readonly trigger: () => Element | null;
  readonly open: () => boolean;
  readonly close: () => void;
};

const containsNode = (path: readonly EventTarget[], node: Element | null): boolean =>
  node !== null && path.includes(node);

/**
 * The review floats in the top layer so opening it never takes room from the
 * main column, and stays open while the reader works on the page, so a comment
 * can point at what they click next.
 */
export class ReviewPopoverController implements ReactiveController {
  readonly #options: ReviewPopoverOptions;
  #stop: (() => void) | null = null;

  constructor(host: ReactiveControllerHost, options: ReviewPopoverOptions) {
    this.#options = options;
    host.addController(this);
  }

  hostConnected(): void {
    window.addEventListener('keydown', this.#onKeyDown);
    document.addEventListener('pointerdown', this.#onPointerDown, true);
  }

  hostUpdated(): void {
    const surface = this.#options.surface();
    const open = this.#options.open() && surface !== null;
    if (open === (this.#stop !== null)) return;
    if (open) {
      const anchor = this.#options.anchor() ?? { top: 0, bottom: 0, right: window.innerWidth };
      // An anchor not in the document has no box, so the review floats below the top edge.
      const box = anchor instanceof Element ? anchor.getBoundingClientRect() : anchor;
      const { placement, height } = reviewPlacementAt(window.innerHeight, box);
      this.#stop = openPopover(surface, anchor, { width: REVIEW_WIDTH, height }, { placement });
      return;
    }
    this.#release();
    closePopover(surface);
  }

  hostDisconnected(): void {
    window.removeEventListener('keydown', this.#onKeyDown);
    document.removeEventListener('pointerdown', this.#onPointerDown, true);
    this.#release();
  }

  #release(): void {
    this.#stop?.();
    this.#stop = null;
  }

  #onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || !this.#options.open()) return;
    this.#options.close();
  };

  #onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.#options.open()) return;
    const path = event.composedPath();
    if (containsNode(path, this.#options.surface()) || containsNode(path, this.#options.trigger())) return;
    this.#options.close();
  };
}
