import type { ReactiveController, ReactiveControllerHost } from 'lit';

import { closePopover, openPopover } from '../../lib/dom/popover';
import { logPlacementAt } from './log-popover';

/** As wide as an entry reads comfortably; as tall as the screen lets it, since a log runs long. */
const LOG_WIDTH = 440;

export type LogPopoverOptions = {
  readonly surface: () => HTMLElement | null;
  readonly anchor: () => Element | null;
  /** The log's own toggle, whose press already decides what it does. */
  readonly trigger: () => Element | null;
  readonly open: () => boolean;
  readonly close: () => void;
};

const containsNode = (path: readonly EventTarget[], node: Element | null): boolean =>
  node !== null && path.includes(node);

/**
 * Floats the activity log in the top layer beside the floating menu its toggle
 * is in, so opening it never takes room from the main column. It opens on the
 * side of that menu which has the room for it (see `log-popover.ts`): the menu
 * docks anywhere on the screen, and a window sized by the room below a
 * bottom-docked menu would have none. It stays open while the reader works on
 * the page (each change lands in it as they make it) and closes from its
 * toggle, Escape, or a press outside it.
 */
export class LogPopoverController implements ReactiveController {
  readonly #options: LogPopoverOptions;
  #stop: (() => void) | null = null;

  constructor(host: ReactiveControllerHost, options: LogPopoverOptions) {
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
      // An anchor that is not in the document yet has no box to open beside: it floats below the top edge.
      const box = anchor instanceof Element ? anchor.getBoundingClientRect() : anchor;
      const { placement, height } = logPlacementAt(window.innerHeight, box);
      this.#stop = openPopover(surface, anchor, { width: LOG_WIDTH, height }, { placement });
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
