import { elementOf } from '../../lib/dom/element';
/**
 * `orphans` is exposed so the shell can show a hint instead of silently
 * dropping author markup no template rendered a frame for.
 */
export type PreviewHost = {
  readonly renderRoot: HTMLElement | DocumentFragment;
  requestUpdate(): void;
};

export class PreviewRouter {
  readonly #host: PreviewHost;
  #wiredSlot: Element | null = null;
  #orphans = 0;

  constructor(host: PreviewHost) {
    this.#host = host;
  }

  get orphans(): number {
    return this.#orphans;
  }

  route(): void {
    const root = this.#host.renderRoot;
    const slot = elementOf(root.querySelector('slot[name="preview"]'), HTMLSlotElement);
    if (slot === null) return;
    if (this.#wiredSlot !== slot) {
      this.#wiredSlot = slot;
      slot.addEventListener('slotchange', this.#onSlotChange);
    }
    const names = new Set(
      Array.from(root.querySelectorAll('slot')).map((element) => element.getAttribute('name') ?? ''),
    );
    const assigned = slot.assignedElements();
    for (const element of assigned) {
      const id = element.getAttribute('data-preview-id');
      if (!id) continue;
      const target = `preview:${id}`;
      if (element.getAttribute('slot') !== target && names.has(target)) element.setAttribute('slot', target);
    }
    if (assigned.length !== this.#orphans) {
      this.#orphans = assigned.length;
      queueMicrotask(() => this.#host.requestUpdate());
    }
  }

  #onSlotChange = (): void => {
    queueMicrotask(() => this.route());
  };
}
