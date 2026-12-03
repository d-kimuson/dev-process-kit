/**
 * A thin host for exactly one view or board: `definition`, `api` and
 * `controller` are the content's, proxied, and `PAGE_HOST` delegates to the
 * app; the content keeps rendering its own regions.
 *
 * A page with no content, with more than one, or whose content tag no loaded
 * entry defines is answered rather than waited on: `ready` resolves and the page
 * says what is wrong where its content would be, and a definition that still
 * arrives later moves the page to `ready`.
 */
import { css, html, LitElement, nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { AnyDefinition } from '../app/definition';
import type { ComponentSnapshot } from '../element-actions';
import type { ElementCommentSurface } from '../element-comment/surface';
import type { ViewApi } from '../shell/contracts';
import type { ActionTarget, ViewDefinition } from '../types';

import { hasRole, roleOf } from '../element-role';
import { PAGE_STATE_EVENT } from '../events';
import { defineLayoutElements } from '../layouts/index';
import { LocaleController } from '../locale-controller';
import { coreMessages } from '../messages';
import { PANEL_HOST, type PanelHost } from '../panel/dom/host';
import { parsePanelMode } from '../panel/model';
import { PanelOwner } from '../panel/owner-controller';
import { SUPPLEMENT_SLOT, supplementsOf, supplementStyles } from '../shell/supplements';
import { appHostOf, PAGE_HOST, type PageHost } from './dom/host';
export { PAGE_STATE_EVENT } from '../events';

export type PageContentElement = HTMLElement & {
  readonly definition: AnyDefinition;
  /** The element comment mode this content owns, if it has one of its own. */
  readonly elementCommentSurface?: ElementCommentSurface | null;
  readonly liveDefinition?: AnyDefinition;
  readonly api: ViewApi<unknown>;
  readonly controller: { replaceActions(actions: readonly unknown[]): void };
  /** Resolves before the page hands the content its draft. */
  readonly started?: Promise<void>;
  readonly componentSnapshot?: ComponentSnapshot | null;
  readonly ready?: Promise<void>;
  readonly resetView?: () => void;
  /** Shows what the content hides of a target (a tab, a pane, a settings section) before the reveal looks for it. */
  showTarget?(target: ActionTarget): void;
  /** Absent until Lit upgrades the content. */
  requestUpdate?(): void;
};

/**
 * `empty` and `unavailable` are answers too: the app starts with what it can
 * render, and the page reports the problem where its content would have been.
 */
export type PageContentState =
  | { readonly status: 'ready' }
  | { readonly status: 'empty' }
  | { readonly status: 'unavailable'; readonly tag: string };

/**
 * An entry may register its tag after the document has loaded, so the wait does
 * not end at `load`; this is only a bound for a tag nothing will define.
 */
const CONTENT_DEFINITION_GRACE_MS = 1_000;

/**
 * A content is a view or a board, as its own class declares. A class an entry has
 * not defined yet declares nothing, so until it arrives the kit's own tag
 * prefixes stand in for it.
 */
const contentRoleOf = (element: Element): 'view' | 'board' | null => {
  if (customElements.get(element.localName) !== undefined) {
    const role = roleOf(element);
    return role === 'view' || role === 'board' ? role : null;
  }
  if (element.localName.startsWith('dpk-view-')) return 'view';
  if (element.localName.startsWith('dpk-board-')) return 'board';
  return null;
};

const isContent = (element: Element): element is PageContentElement => contentRoleOf(element) !== null;

export const isPageContentState = (value: unknown): value is PageContentState => {
  if (typeof value !== 'object' || value === null || !('status' in value)) return false;
  if (value.status === 'ready' || value.status === 'empty') return true;
  return value.status === 'unavailable' && 'tag' in value && typeof value.tag === 'string';
};

const EMPTY_DEFINITION: ViewDefinition<Record<string, never>> = {
  kind: 'view',
  name: 'page',
  label: 'Page',
  addable: false,
  parseBase: () => ({}),
  emptyBase: () => ({}),
  actions: {},
  apply: () => null,
  hasTarget: () => false,
  describe: (action) => ({ title: action.type, targetLabel: '', tone: 'meta' }),
  serialize: (action) => action.type,
  resolveNavigation: () => ({}),
  commentTargets: () => [],
  title: () => '',
};

const pageStyles = css`
  :host {
    display: block;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  :host([hidden]) {
    display: none !important;
  }

  ::slotted(:not([slot])) {
    flex: 1 1 0%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  ::slotted([slot='panel']:not([data-dpk-panel-active])) {
    display: none !important;
  }

  .dpk-page-notice {
    max-width: 46rem;
    margin: 24px;
    padding: 14px 16px;
    border: 1px solid var(--dpk-danger-rule, #c0483f);
    border-radius: 10px;
    background: var(--dpk-paper, #fff);
    color: var(--dpk-ink, #1a1a1a);
    font: 13px/1.5 var(--dpk-ui, system-ui, sans-serif);
  }

  .dpk-page-notice strong {
    display: block;
    margin-bottom: 4px;
  }

  .dpk-page-notice code {
    font-family: var(--dpk-mono, ui-monospace, monospace);
    font-size: 11px;
  }
`;

export class PageElement extends LitElement {
  static override styles: CSSResultGroup = [pageStyles, supplementStyles];

  static override properties = {
    name: { type: String },
    label: { type: String },
    panel: { type: String, reflect: true },
  };

  declare name: string | null;
  declare label: string | null;
  /**
   * `open` opens the side panel on a first visit, `none` offers none; absent
   * (`auto`), it opens when the reader opens it or an element. The reader's own
   * open or close wins on later visits.
   */
  declare panel: string | null;

  readonly #locale = new LocaleController(this);
  readonly #panel = new PanelOwner(this, {
    persistKey: () => {
      const app = this.closest('dpk-app');
      const storage = app?.getAttribute('storage');
      if (storage === 'off' || storage === 'memory') return null;
      const base = app?.getAttribute('storage-key') ?? `${location.pathname}${location.search}`;
      return `${base}@${this.name ?? ''}`;
    },
    mode: () => parsePanelMode(this.panel),
    locale: () => this.#locale.locale,
    sections: () =>
      Array.from(this.children).filter(
        (child) =>
          (hasRole(child, 'panel-section') && child.getAttribute('slot') === 'panel') ||
          child.getAttribute('slot') === SUPPLEMENT_SLOT,
      ),
  });
  #content: PageContentElement | null = null;
  /** An empty page (`null`) is not re-inspected as unchanged. */
  #contentKnown = false;
  #contentState: PageContentState | null = null;
  #ready: Promise<void>;
  #resolveReady!: () => void;
  #resolveDelivered: (() => void) | undefined;
  readonly #deliveredPromise: Promise<void> = new Promise<void>((resolve) => {
    this.#resolveDelivered = resolve;
  });

  constructor() {
    super();
    this.#ready = new Promise((resolve) => {
      this.#resolveReady = resolve;
    });
  }

  /**
   * Never waits for a definition that may not come, so the app cannot be held up
   * by one page's authoring mistake.
   */
  get ready(): Promise<void> {
    return this.#ready;
  }

  get contentState(): PageContentState | null {
    return this.#contentState;
  }

  get content(): PageContentElement | null {
    return this.#content;
  }

  /**
   * The element comment mode of this page's content, when it has one of its
   * own (the prototype view): the app's rail toggle drives it through here.
   */
  get elementCommentSurface(): ElementCommentSurface | null {
    return this.#content?.elementCommentSurface ?? null;
  }

  get definition(): AnyDefinition {
    return this.#content?.definition ?? EMPTY_DEFINITION;
  }

  get liveDefinition(): AnyDefinition {
    return this.#content?.liveDefinition ?? this.definition;
  }

  get api(): ViewApi<unknown> {
    if (this.#content === null) throw new Error('<dpk-page> has no view or board content');
    return this.#content.api;
  }

  get controller(): { replaceActions(actions: readonly unknown[]): void } {
    if (this.#content === null) throw new Error('<dpk-page> has no view or board content');
    return this.#content.controller;
  }

  get componentSnapshot(): ComponentSnapshot | null {
    return this.#content?.componentSnapshot ?? null;
  }

  get delivered(): Promise<void> {
    return this.#deliveredPromise;
  }

  deliver(): void {
    this.#resolveDelivered?.();
  }

  get [PAGE_HOST](): PageHost | null {
    return appHostOf(this);
  }

  get [PANEL_HOST](): PanelHost {
    return this.#panel;
  }

  get panelOpen(): boolean {
    return this.#panel.isOpen;
  }

  set panelOpen(open: boolean) {
    this.#panel.setOpen(open);
  }

  get panelSection(): string {
    return this.#panel.section;
  }

  openPanel(section?: string): void {
    this.#panel.open(section);
  }

  closePanel(): void {
    this.#panel.setOpen(false);
  }

  override connectedCallback(): void {
    defineLayoutElements();
    super.connectedCallback();
    this.#findContent();
    if (this.#content !== null) this.#watchSupplements(this.#content);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#supplementObserver?.disconnect();
  }

  refreshContent(): void {
    this.#content?.requestUpdate?.();
  }

  protected override render(): TemplateResult {
    return html`<dpk-internal-layout-panel .owner=${this.#panel}>
      ${this.#renderContentState()}<slot @slotchange=${() => this.#findContent()}></slot>
      <slot name="panel" slot="sections"></slot>
      <slot name=${SUPPLEMENT_SLOT} slot="sections"></slot>
    </dpk-internal-layout-panel>`;
  }

  #renderContentState(): TemplateResult | typeof nothing {
    const state = this.#contentState;
    const messages = coreMessages(this.#locale.locale);
    if (state?.status === 'empty') {
      return html`<div class="dpk-page-notice" role="alert">
        <strong>${messages.pageEmpty}</strong>
        <span>${messages.pageEmptyHint}</span>
      </div>`;
    }
    if (state?.status === 'unavailable') {
      return html`<div class="dpk-page-notice" role="alert">
        <strong>${messages.pageUnavailable}</strong>
        <code>${messages.pageUnavailableHint(state.tag)}</code>
      </div>`;
    }
    return nothing;
  }

  #supplementObserver: MutationObserver | null = null;

  #watchSupplements(content: Element | null): void {
    this.#supplementObserver?.disconnect();
    if (content === null) return;
    this.#supplementObserver ??= new MutationObserver(() => {
      if (this.#content !== null) this.#adoptSupplements(this.#content);
    });
    this.#supplementObserver.observe(content, { childList: true });
    this.#adoptSupplements(content);
  }

  /**
   * A panel shows only its owner's children, so the content's supplements move up
   * to sit right after the content, in the order written, keeping their slot.
   */
  #adoptSupplements(content: Element): void {
    let anchor: Element = content;
    while (anchor.nextElementSibling?.getAttribute('slot') === SUPPLEMENT_SLOT) anchor = anchor.nextElementSibling;
    for (const supplement of supplementsOf(content)) {
      anchor.after(supplement);
      anchor = supplement;
    }
  }

  #findContent(): void {
    const contents = Array.from(this.children).filter(isContent);
    const content = contents[0] ?? null;
    if (this.#contentKnown && content === this.#content) return;
    this.#contentKnown = true;
    this.#content = content;
    this.#contentState = null;
    this.#watchSupplements(content);
    if (content === null) {
      if (this.name !== null) console.warn(`[dev-process-kit] <dpk-page name="${this.name}"> holds no view or board`);
      this.#settle({ status: 'empty' });
      return;
    }
    // A board that is a page's whole subject fills the page's box; a view sets
    // that marker itself.
    if (contentRoleOf(content) === 'board') content.setAttribute('data-dpk-page-content', '');
    if (contents.length > 1) {
      console.warn(
        `[dev-process-kit] <dpk-page name="${this.name}"> holds ${contents.length} views or boards; only the first is used`,
      );
    }
    void this.#inspect(content).then((state) => this.#applyContentState(content, state));
    // A definition may still arrive after the page answered `unavailable` (an
    // entry the URL asks for loads later); the page recovers on its own.
    void customElements.whenDefined(content.localName).then(() => {
      if (this.#content !== content || this.#contentState?.status !== 'unavailable') return;
      void this.#inspect(content).then((state) => this.#applyContentState(content, state));
    });
    this.requestUpdate();
  }

  #applyContentState(content: PageContentElement, state: PageContentState): void {
    // The content may have been replaced while its definition was pending.
    if (this.#content !== content) return;
    this.#settle(state);
    if (state.status !== 'ready') return;
    this.requestUpdate();
    // A page-content board opens fitted, as entering fullscreen re-fits it.
    if (hasRole(content, 'board')) requestAnimationFrame(() => content.resetView?.());
  }

  async #inspect(content: PageContentElement): Promise<PageContentState> {
    const tag = content.localName;
    if (!(await this.#defined(tag))) {
      console.error(`[dev-process-kit] <dpk-page name="${this.name}"> holds <${tag}>, which no loaded entry defines`);
      return { status: 'unavailable', tag };
    }
    // Not `api.ready`: a page's content resolves that only after this page has
    // handed it its draft. A board has no `started`; its api is ready as soon as
    // it is defined.
    const ready = content.started ?? content.ready ?? content.api?.ready;
    if (ready !== undefined) await ready;
    return { status: 'ready' };
  }

  /**
   * Waiting is bounded by a grace period: answering at `load` would flash the
   * notice for an entry still being imported.
   */
  async #defined(tag: string): Promise<boolean> {
    if (customElements.get(tag) !== undefined) return true;
    return new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => resolve(customElements.get(tag) !== undefined), CONTENT_DEFINITION_GRACE_MS);
      void customElements.whenDefined(tag).then(() => {
        clearTimeout(timeout);
        resolve(true);
      });
    });
  }

  #settle(state: PageContentState): void {
    const previous = this.#contentState;
    const changed =
      previous === null ||
      previous.status !== state.status ||
      (state.status === 'unavailable' && previous.status === 'unavailable' && previous.tag !== state.tag);
    this.#contentState = state;
    this.#resolveReady();
    if (changed) {
      this.dispatchEvent(
        new CustomEvent<PageContentState>(PAGE_STATE_EVENT, { detail: state, bubbles: true, composed: true }),
      );
    }
    this.requestUpdate();
  }
}
