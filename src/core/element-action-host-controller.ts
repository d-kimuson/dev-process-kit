import type { ReactiveController, ReactiveControllerHost } from 'lit';

import type { ElementActionResult } from './element-actions';
import type { DraftAction } from './types';

import { COMMENT_TARGETS_CHANGE_EVENT } from './events';
import { replayElementActions, type ElementActionHandler, type ElementActionReplay } from './replay';
import { ChangedSignature } from './signature';

export type ElementActionSource<S> = {
  /** The data the actions replay onto; `null` while the element has none it can read. */
  readonly base: () => S | null;
  /** How one action applies to that data; `null` leaves its type unsupported. */
  readonly handle: ElementActionHandler<S>;
  /** Runs with every replay, to replace what the element derives from it before it renders. */
  readonly onReplay?: (replay: ElementActionReplay<S | null>) => void;
};

/** What the controller needs of its host: the Lit lifecycle, plus the event it announces with. */
export type ElementActionHostElement = ReactiveControllerHost & Pick<Element, 'dispatchEvent'>;

export type ElementActionHostOptions<S> = {
  /** What the element offers as comment targets, with everything a change of them affects. */
  readonly targets: () => unknown;
  /** Absent while the element takes no element actions: it then only announces its comment targets. */
  readonly source?: ElementActionSource<S>;
};

/**
 * The element's side of element actions: it holds the actions the enclosing
 * draft assigned, replays them over the element's own data, and announces its
 * comment targets when they change. The element keeps no draft of its own.
 */
export class ElementActionHost<S = unknown> implements ReactiveController {
  readonly #host: ElementActionHostElement;
  readonly #options: ElementActionHostOptions<S>;
  #actions: readonly DraftAction[] = [];
  #results: readonly ElementActionResult[] = [];
  readonly #announced = new ChangedSignature();

  constructor(host: ElementActionHostElement, options: ElementActionHostOptions<S>) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  hostConnected(): void {
    // The owner may have started over while this element was out of the tree.
    this.#announced.reset();
  }

  get actions(): readonly DraftAction[] {
    return this.#actions;
  }

  set actions(actions: readonly DraftAction[]) {
    this.#actions = actions;
    this.replay();
  }

  get results(): readonly ElementActionResult[] {
    return this.#results;
  }

  /** Applies the assigned actions again after the element's own data changed. */
  replay(): void {
    const source = this.#options.source;
    if (source === undefined) return;
    const replay = replayElementActions(source.base(), this.#actions, source.handle);
    this.#results = replay.results;
    source.onReplay?.(replay);
    this.#host.requestUpdate();
  }

  /** Tells the owner that its comment targets changed; a call that changes nothing dispatches nothing. */
  announce(): void {
    if (!this.#announced.accept(this.#options.targets())) return;
    this.#host.dispatchEvent(new CustomEvent(COMMENT_TARGETS_CHANGE_EVENT, { bubbles: true, composed: true }));
  }

  /** Forgets what was last announced, so the next `announce` dispatches even when nothing changed. */
  reset(): void {
    this.#announced.reset();
  }
}
