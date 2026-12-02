import type { ReactiveController, ReactiveControllerHost } from 'lit';

import { defaultJsonStore, memoryJsonStore, type JsonStore } from '../../lib/dom/json-store';
import { closestLang } from '../../lib/dom/lang';
import { LOCALE_CHANGE_EVENT, matchLocale, parseLocale, pickedPreference, resolveLocale, type Locale } from '../i18n';

/** One key for every page of the origin: the pick is the reader's, not the page's. */
const STORAGE_KEY = 'dev-process-kit:locale';

export class LocaleChoiceController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #persist: () => boolean;
  readonly #active: () => boolean;
  readonly #onChange: () => void;
  #store: JsonStore<Locale> | null = null;
  #preference: Locale | null = null;
  /** The host's own `lang` as the author wrote it; captured before the pick replaces it. */
  #ownLang: string | null | undefined;
  #resolved: Locale | undefined;

  /**
   * `active` is `false` when the locale is resolved through the page host
   * instead: this controller must then stay inert, or it races the page's own
   * controller for the same storage key and can clobber the reader's pick.
   */
  constructor(
    host: ReactiveControllerHost & HTMLElement,
    persist: () => boolean,
    active: () => boolean,
    onChange: () => void,
  ) {
    this.#host = host;
    this.#persist = persist;
    this.#active = active;
    this.#onChange = onChange;
    host.addController(this);
  }

  get authored(): Locale {
    if (this.#ownLang === undefined) return matchLocale(closestLang(this.#host));
    const parent = this.#host.parentNode;
    return matchLocale(this.#ownLang ?? (parent === null ? null : closestLang(parent)));
  }

  get locale(): Locale {
    return this.#resolved ?? this.#resolve();
  }

  #resolve(): Locale {
    return resolveLocale({ preference: this.#preference, authored: this.authored });
  }

  hostConnected(): void {
    if (!this.#active()) return;
    if (this.#store === null) {
      this.#store = this.#persist() ? defaultJsonStore(parseLocale) : memoryJsonStore(parseLocale);
      this.#preference = this.#store.read(STORAGE_KEY);
    }
    this.#ownLang ??= this.#host.getAttribute('lang');
    this.#apply();
  }

  pick(locale: Locale): void {
    if (!this.#active()) return;
    this.#preference = pickedPreference(locale, this.authored);
    if (this.#preference === null) this.#store?.remove(STORAGE_KEY);
    else this.#store?.write(STORAGE_KEY, this.#preference);
    this.#apply();
    this.#host.requestUpdate();
  }

  /**
   * The pick lives in the host's `lang`; following the page again restores the
   * author's.
   */
  #apply(): void {
    const lang = this.#preference ?? this.#ownLang ?? null;
    if (lang === null) this.#host.removeAttribute('lang');
    else if (this.#host.getAttribute('lang') !== lang) this.#host.setAttribute('lang', lang);
    const next = this.#resolve();
    if (next === this.#resolved) return;
    const first = this.#resolved === undefined;
    this.#resolved = next;
    this.#onChange();
    // Elements that connected before the pick was applied render again.
    if (!first || this.#preference !== null) document.dispatchEvent(new Event(LOCALE_CHANGE_EVENT));
  }
}
