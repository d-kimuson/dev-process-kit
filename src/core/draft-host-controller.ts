import type { ReactiveController, ReactiveControllerHost } from 'lit';

import type { ViewApi } from './shell/contracts';
import type { ViewDefinition } from './types';

import { DraftController } from './controller';
import { defaultStorage, defaultStorageKey } from './dom/draft-storage';
import { type GrillLayer } from './grill-targets';
import { MemoryDraftStorage, type DraftStorage } from './persistence';
import { createViewApi, type ViewFacadeSource } from './shell/api';
import { requestDraftSync } from './sync/request';

export type DraftHostOptions<S> = {
  /** Whether a page owns this element's draft: its content keeps nothing and asks no host to share it. */
  readonly hosted: () => boolean;
  /** The key the author gave; `null` keys the draft by its template's name. */
  readonly storageKey: () => string | null;
  /** `off` keeps no draft, `memory` keeps it for the page's lifetime, anything else in the browser. */
  readonly storage: () => string | null;
  /** What the element's `api` reads and calls. */
  readonly facade: () => ViewFacadeSource<S>;
};

export type DraftHostDraft<S> = {
  readonly definition: ViewDefinition<S>;
  readonly base: S;
  readonly grill?: GrillLayer;
  readonly settled?: () => boolean;
};

const storageFor = (mode: string | null): DraftStorage | null => {
  if (mode === 'off') return null;
  if (mode === 'memory') return new MemoryDraftStorage();
  return defaultStorage();
};

/**
 * Hosts an element's draft: the one `DraftController` the element records into, where that draft is kept or shared,
 * and the `api` the element hands out. A shared draft's session ends with the element, unless it was only moved.
 */
export class DraftHostController<S> implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: DraftHostOptions<S>;
  #draft: DraftController<S> | null = null;
  #api: ViewApi<S> | null = null;

  constructor(host: ReactiveControllerHost & HTMLElement, options: DraftHostOptions<S>) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** `null` until {@link open}. */
  get draft(): DraftController<S> | null {
    return this.#draft;
  }

  get api(): ViewApi<S> {
    this.#api ??= createViewApi(this.#options.facade(), this.#host);
    return this.#api;
  }

  /** Creates the draft once; a host that shares it is asked here, before the draft is restored. */
  open(draft: DraftHostDraft<S>): DraftController<S> {
    if (this.#draft !== null) return this.#draft;
    const hosted = this.#options.hosted();
    const storageKey = this.#options.storageKey();
    const sync = hosted
      ? undefined
      : requestDraftSync(this.#host, {
          storageKey: storageKey ?? defaultStorageKey(draft.definition.name),
          template: draft.definition.name,
        });
    this.#draft = new DraftController<S>({
      definition: draft.definition,
      base: draft.base,
      storage: hosted || sync !== undefined ? null : storageFor(this.#options.storage()),
      ...(draft.grill === undefined ? {} : { grill: draft.grill }),
      ...(storageKey === null ? {} : { storageKey }),
      ...(sync === undefined ? {} : { sync }),
      ...(draft.settled === undefined ? {} : { settled: draft.settled }),
    });
    return this.#draft;
  }

  hostConnected(): void {
    this.#draft?.reopen();
  }

  hostDisconnected(): void {
    queueMicrotask(() => {
      if (!this.#host.isConnected) this.#draft?.close();
    });
  }
}
