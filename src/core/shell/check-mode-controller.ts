/**
 * Check Mode's state stays out of the template's state, so it never reaches the
 * draft handed back to the agent.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';

import type { ChangeLog } from '../changes';

import { defaultJsonStore, memoryJsonStore, type JsonStore } from '../../lib/dom/json-store';
import {
  currentRevisionOf,
  EMPTY_CHECK_STATE,
  parseCheckState,
  statusOf,
  withEnabled,
  withToggled,
  type CheckState,
  type CheckStatus,
} from '../check-mode';

export type CheckModeOptions = {
  readonly persist: () => boolean;
  readonly storageKey: () => string;
  /** `null` when the page has no change log. */
  readonly log: () => ChangeLog | null;
};

export class CheckModeController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: CheckModeOptions;
  #state: CheckState = EMPTY_CHECK_STATE;
  #store: JsonStore<CheckState> | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement, options: CheckModeOptions) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  hostConnected(): void {
    this.#store = this.#options.persist() ? defaultJsonStore(parseCheckState) : memoryJsonStore(parseCheckState);
    this.#state = this.#store.read(this.#key()) ?? EMPTY_CHECK_STATE;
  }

  hostDisconnected(): void {}

  get enabled(): boolean {
    return this.#state.enabled;
  }

  get state(): CheckState {
    return this.#state;
  }

  /**
   * Turning Check Mode off resets every mark, so the caller confirms with the
   * reader first and only calls this once that is agreed.
   */
  setEnabled(enabled: boolean): void {
    if (enabled === this.#state.enabled) return;
    this.#state = withEnabled(this.#state, enabled);
    this.#write();
    this.#host.requestUpdate();
  }

  statusOf(ref: string): CheckStatus {
    return statusOf(this.#state, ref, this.#options.log());
  }

  toggle(ref: string): void {
    const status = this.statusOf(ref);
    this.#state = withToggled(this.#state, ref, status, currentRevisionOf(this.#options.log()));
    this.#write();
    this.#host.requestUpdate();
  }

  #key(): string {
    return `${this.#options.storageKey()}:check-mode`;
  }

  #write(): void {
    this.#store?.write(this.#key(), this.#state);
  }
}
