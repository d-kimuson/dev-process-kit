import { html, type ReactiveController, type ReactiveControllerHost, type TemplateResult } from 'lit';

import type { CoreMessages } from '../messages';

import { iconRedo, iconUndo } from '../render/icons';

export type UndoRedoIntents = {
  readonly undo: () => void;
  readonly redo: () => void;
};

export const renderUndoRedo = (
  canUndo: boolean,
  canRedo: boolean,
  m: CoreMessages,
  on: UndoRedoIntents,
): TemplateResult =>
  html`<div class="dpk-undo-redo" role="group" aria-label=${m.undoRedo}>
    <button
      class="dpk-chrome-action dpk-undo"
      type="button"
      ?disabled=${!canUndo}
      aria-label=${m.undo}
      data-tooltip=${m.undo}
      @click=${on.undo}
    >
      ${iconUndo()}
    </button>
    <button
      class="dpk-chrome-action dpk-redo"
      type="button"
      ?disabled=${!canRedo}
      aria-label=${m.redo}
      data-tooltip=${m.redo}
      @click=${on.redo}
    >
      ${iconRedo()}
    </button>
  </div>`;

/** These keep native text-editing undo working. */
const isEditableTarget = (path: readonly EventTarget[]): boolean => {
  const target = path[0];
  if (!(target instanceof HTMLElement)) return false;
  if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  return target.isContentEditable;
};

const isUndoChord = (event: KeyboardEvent): boolean => {
  const key = event.key.toLowerCase();
  return (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && key === 'z';
};

const isRedoChord = (event: KeyboardEvent): boolean => {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return false;
  const key = event.key.toLowerCase();
  // Ctrl+Y is the Windows/Linux redo convention.
  return (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey);
};

/**
 * `composedPath()` finds the real target even across shadow roots, so a shortcut
 * typed while editing inside one still reaches native text undo.
 */
export class UndoRedoKeyboardController implements ReactiveController {
  readonly #options: UndoRedoIntents;
  readonly #host: ReactiveControllerHost;
  constructor(host: ReactiveControllerHost, options: UndoRedoIntents) {
    this.#options = options;
    this.#host = host;
    host.addController(this);
  }
  hostConnected(): void {
    document.addEventListener('keydown', this.#onKeyDown);
  }
  hostDisconnected(): void {
    document.removeEventListener('keydown', this.#onKeyDown);
  }

  #onKeyDown = (event: KeyboardEvent): void => {
    if (event.isComposing || event.defaultPrevented) return;
    if (isEditableTarget(event.composedPath())) return;
    if (this.#host instanceof Element && this.#host.closest('[inert]') !== null) return;
    if (isRedoChord(event)) {
      event.preventDefault();
      this.#options.redo();
    } else if (isUndoChord(event)) {
      event.preventDefault();
      this.#options.undo();
    }
  };
}
