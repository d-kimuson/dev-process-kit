import type { ReactiveController, ReactiveControllerHost } from 'lit';

/**
 * A maximized `dpk-dialog-panel` is lifted into the top layer and would cover
 * the header, so the panel clears it through this inherited var instead of
 * knowing anything about the header.
 */
export class HeaderHeightController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #header: () => HTMLElement | null;
  #observer: ResizeObserver | null = null;
  #observed: HTMLElement | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement, header: () => HTMLElement | null) {
    this.#host = host;
    this.#header = header;
    host.addController(this);
  }

  hostConnected(): void {
    this.#observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.#sync());
  }

  /** Re-checked after every render: the template replaces its header element between renders. */
  hostUpdated(): void {
    const header = this.#header();
    if (header === this.#observed) {
      if (header) this.#sync();
      return;
    }
    if (this.#observed) this.#observer?.unobserve(this.#observed);
    this.#observed = header;
    if (header) {
      this.#observer?.observe(header);
      this.#sync();
    } else {
      this.#host.style.removeProperty('--dpk-header-height');
    }
  }

  hostDisconnected(): void {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#observed = null;
  }

  #sync(): void {
    if (!this.#observed) return;
    this.#host.style.setProperty('--dpk-header-height', `${this.#observed.getBoundingClientRect().height}px`);
  }
}
