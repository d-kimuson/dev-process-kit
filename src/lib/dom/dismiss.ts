import type { ReactiveController, ReactiveControllerHost } from 'lit';

/**
 * The layer decides both from the event's composed path, so a shadow root never hides where a press landed.
 */
export type DismissOptions = {
  readonly open: () => boolean;
  readonly closesOn: (path: readonly EventTarget[]) => boolean;
  readonly ownsEscape: (path: readonly EventTarget[]) => boolean;
  readonly dismiss: () => void;
};

/**
 * Closes a layer on Escape and on a press outside it. An Escape something else already handled (an editor
 * cancelling its edit) is left alone, as is one typed into an IME.
 */
export class DismissController implements ReactiveController {
  readonly #options: DismissOptions;
  constructor(host: ReactiveControllerHost, options: DismissOptions) {
    this.#options = options;
    host.addController(this);
  }
  hostConnected(): void {
    document.addEventListener('pointerdown', this.#onPointerDown, true);
    document.addEventListener('keydown', this.#onKeyDown);
  }
  hostDisconnected(): void {
    document.removeEventListener('pointerdown', this.#onPointerDown, true);
    document.removeEventListener('keydown', this.#onKeyDown);
  }

  #onPointerDown = (event: MouseEvent): void => {
    if (event.button !== 0 || !this.#options.open()) return;
    if (this.#options.closesOn(event.composedPath())) this.#options.dismiss();
  };

  #onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || !this.#options.open()) return;
    if (!this.#options.ownsEscape(event.composedPath())) return;
    event.preventDefault();
    this.#options.dismiss();
  };
}
