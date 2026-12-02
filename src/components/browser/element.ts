import { LitElement, css, html, type CSSResultGroup, type PropertyValues } from 'lit';

import { BROWSER_NAVIGATE_EVENT, RELOAD_EVENT } from '../../core/events';
import { LocaleController } from '../../core/locale-controller';
import { tokens } from '../../core/theme-styles';
import { typedAddress } from './address';
import { browserMessages, type BrowserMessages } from './messages';
import { pageAt, presentSite, siteShortcuts, type BrowserAddress, type BrowserSitePage } from './model';
import {
  renderBrowserBody,
  renderBrowserBottom,
  renderBrowserTop,
  type BrowserChrome,
  type BrowserCommand,
} from './render/chrome';
import {
  activeEntry,
  reduceBrowser,
  startBrowser,
  type BrowserEntry,
  type BrowserIntent,
  type BrowserSim,
} from './sim';
import { browserStyles } from './styles';

const PAGE_SELECTOR = ':scope > [data-url]';

/** How long a reload takes, so the reader sees it happen. */
const RELOAD_MS = 360;

const FALLBACK_ORIGIN = 'https://page.example.com/';

type BrowserViewport = 'desktop' | 'mobile';

export class DpkBrowser extends LitElement {
  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, slotAssignment: 'manual' };

  static override styles: CSSResultGroup = [
    tokens,
    browserStyles,
    css`
      :host {
        display: block;
        height: var(--dpk-browser-height, 460px);
        min-height: 240px;
        color: var(--dpk-ink);
        font-family: var(--dpk-body);
      }

      :host([viewport='mobile']) {
        max-width: var(--dpk-browser-phone-width, 390px);
        height: var(--dpk-browser-height, 720px);
      }

      .browser {
        box-sizing: border-box;
        height: 100%;
        border: 1px solid var(--dpk-rule);
        border-radius: var(--dpk-radius-lg);
        background: var(--dpk-paper-raised);
        box-shadow: var(--dpk-bevel), var(--dpk-shadow-lg);
        overflow: hidden;
      }

      .browser-page {
        position: relative;
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        min-height: 0;
        overflow: auto;
        color-scheme: light;
        background: #fff;
        color: #1f2430;
      }

      ::slotted(*) {
        flex: 1 0 auto;
      }
    `,
  ];

  static override properties = {
    url: { type: String },
    viewport: { type: String, reflect: true },
    profile: { type: String },
  };

  declare url: string | null;
  declare viewport: BrowserViewport;
  declare profile: string | null;

  readonly #i18n = new LocaleController(this);
  readonly #observer = new MutationObserver(() => {
    this.requestUpdate();
  });

  #sim: BrowserSim<BrowserAddress> | null = null;
  #switcher = false;
  #loading: ReturnType<typeof setTimeout> | null = null;
  #focusTab = false;
  #shownUrl: string | null = null;

  constructor() {
    super();
    this.url = null;
    this.viewport = 'desktop';
    this.profile = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#observer.observe(this, {
      childList: true,
      attributes: true,
      attributeFilter: ['data-url', 'data-title'],
    });
    this.addEventListener('click', this.#onLinkClick);
    this.addEventListener('auxclick', this.#onLinkClick);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer.disconnect();
    this.removeEventListener('click', this.#onLinkClick);
    this.removeEventListener('auxclick', this.#onLinkClick);
    if (this.#loading !== null) clearTimeout(this.#loading);
    this.#loading = null;
  }

  get #m(): BrowserMessages {
    return browserMessages(this.#i18n.locale);
  }

  get #phone(): boolean {
    return this.viewport === 'mobile';
  }

  get #pageElements(): readonly HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>(PAGE_SELECTOR)];
  }

  get #pages(): readonly BrowserSitePage[] {
    return this.#pageElements.map((element) => {
      const url = element.dataset['url'] ?? '';
      const heading = element.querySelector('h1, h2, h3')?.textContent?.trim();
      return { url, title: element.dataset['title'] ?? (heading || url) };
    });
  }

  get #current(): string {
    const entry = this.#sim === null ? undefined : activeEntry(this.#sim);
    return entry?.kind === 'page' ? entry.page.url : (this.#pages[0]?.url ?? FALLBACK_ORIGIN);
  }

  #shownPage(entry: BrowserEntry<BrowserAddress> | undefined): HTMLElement | undefined {
    if (entry?.kind !== 'page') return undefined;
    const page = pageAt(this.#pages, entry.page.url, entry.page.url);
    return page === undefined ? undefined : this.#pageElements.find((element) => element.dataset['url'] === page.url);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (this.#sim === null) {
      const pages = this.#pages;
      const first = (this.url === null ? undefined : pageAt(pages, this.url, FALLBACK_ORIGIN)) ?? pages[0];
      if (first !== undefined) this.#sim = startBrowser({ url: first.url });
      return;
    }
    if (changed.has('url') && this.url !== null) this.#openAddress(this.url, false);
  }

  protected override render(): unknown {
    const sim = this.#sim;
    if (sim === null) return html`<slot hidden></slot>`;
    const m = this.#m;
    const pages = this.#pages;
    const view = presentSite(pages, sim, m.newTab, this.profile);
    const chrome: BrowserChrome<BrowserAddress> = {
      view,
      phone: this.#phone,
      switcher: this.#switcher,
      shortcuts: view.entry?.kind === 'new-tab' ? siteShortcuts(pages) : [],
      labels: m,
      send: (command) => {
        this.#onCommand(command);
      },
    };
    const shown = this.#shownPage(view.entry);
    return html`<div
      class="browser"
      data-viewport=${this.#phone ? 'mobile' : 'desktop'}
      ?data-loading=${this.#loading !== null}
    >
      ${renderBrowserTop(chrome)}
      <div class="browser-page">
        ${renderBrowserBody(chrome, shown === undefined ? undefined : html`<slot></slot>`)}
      </div>
      ${renderBrowserBottom(chrome)}
    </div>`;
  }

  protected override updated(): void {
    const entry = this.#sim === null ? undefined : activeEntry(this.#sim);
    const shown = this.#shownPage(entry);
    this.renderRoot.querySelector('slot')?.assign(...(shown === undefined ? [] : [shown]));
    if (this.#focusTab) {
      this.#focusTab = false;
      this.renderRoot.querySelector<HTMLElement>('.browser-tab[aria-selected="true"]')?.focus();
    }
    const url =
      entry === undefined || entry.kind === 'new-tab' ? '' : entry.kind === 'page' ? entry.page.url : entry.url;
    if (url === this.#shownUrl) return;
    const first = this.#shownUrl === null;
    this.#shownUrl = url;
    if (!first)
      this.dispatchEvent(new CustomEvent(BROWSER_NAVIGATE_EVENT, { detail: { url }, bubbles: true, composed: true }));
  }

  #send(intent: BrowserIntent<BrowserAddress>): void {
    if (this.#sim === null) return;
    const next = reduceBrowser(this.#sim, intent);
    if (next === this.#sim) return;
    this.#sim = next;
    this.#stopReload();
    this.renderRoot.querySelector('.browser-page')?.scrollTo?.({ top: 0 });
    this.requestUpdate();
  }

  #onCommand(command: BrowserCommand<BrowserAddress>): void {
    switch (command.kind) {
      case 'reload':
        this.#reload();
        return;
      case 'address':
        this.#openAddress(command.input, false);
        return;
      case 'back':
      case 'forward':
      case 'new-tab':
        this.#switcher = false;
        this.#send({ kind: command.kind });
        this.requestUpdate();
        return;
      case 'switcher':
        this.#switcher = command.open;
        this.requestUpdate();
        return;
      case 'activate':
        this.#switcher = false;
        this.#focusTab = command.focus === true;
        this.#send({ kind: 'activate', id: command.id });
        this.requestUpdate();
        return;
      case 'close-tab':
        this.#send({ kind: 'close-tab', id: command.id });
        return;
      case 'visit':
        this.#send({ kind: 'visit', page: command.page });
        return;
      default:
        return;
    }
  }

  #openAddress(input: string, tab: false | { readonly background: boolean }): void {
    const current = this.#current;
    const page = pageAt(this.#pages, input, current);
    const entry: BrowserEntry<BrowserAddress> =
      page === undefined
        ? { kind: 'unreachable', url: typedAddress(input, current) }
        : { kind: 'page', page: { url: page.url } };
    if (tab !== false) this.#send({ kind: 'open-tab', entry, background: tab.background });
    else if (entry.kind === 'page') this.#send({ kind: 'visit', page: entry.page });
    else this.#send({ kind: 'unreachable', url: entry.url });
  }

  #reload(): void {
    if (this.#loading !== null || this.#sim === null) return;
    const page = this.#shownPage(activeEntry(this.#sim));
    this.#loading = setTimeout(() => {
      this.#loading = null;
      if (page !== undefined) {
        for (const form of page.querySelectorAll('form')) form.reset();
        for (const dialog of page.querySelectorAll('dialog')) dialog.close();
        page.scrollTop = 0;
        page.dispatchEvent(new CustomEvent(RELOAD_EVENT, { bubbles: true }));
      }
      this.renderRoot.querySelector('.browser-page')?.scrollTo?.({ top: 0 });
      this.requestUpdate();
    }, RELOAD_MS);
    this.requestUpdate();
  }

  #stopReload(): void {
    if (this.#loading === null) return;
    clearTimeout(this.#loading);
    this.#loading = null;
  }

  #onLinkClick = (event: MouseEvent): void => {
    if (event.defaultPrevented || this.#sim === null) return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    const link = event
      .composedPath()
      .find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement && this.contains(node));
    const href = link?.getAttribute('href');
    if (link === undefined || href === null || href === undefined || href.startsWith('#')) return;
    event.preventDefault();
    const background = event.metaKey || event.ctrlKey || event.button === 1;
    const blank = link.target === '_blank';
    const target = new URL(href, this.#current).href;
    this.#openAddress(target, blank || background ? { background } : false);
  };
}
