/**
 * The app is a view element whose definition routes every action to a page, so
 * the shell is the ordinary one, once per document. Each child `<dpk-page>`
 * holds one view or board and hands everything to the app through `PAGE_HOST`;
 * the app mirrors each page's part of the draft back into it.
 *
 * The switcher lists the pages of the app's state, not of its markup: a page the
 * draft adds gets an element the app makes for it, and one the draft removes is
 * hidden until the agent takes it out.
 */
import { css, html, nothing, type CSSResultGroup, type PropertyDeclarations, type TemplateResult } from 'lit';
import { LayoutTemplate } from 'lucide';

import type { ComponentSnapshot } from '../element-actions';
import type { ElementCommentSurface } from '../element-comment/surface';
import type { Locale } from '../i18n';
import type { PageRoot } from '../page-root';
import type {
  BoundSettingsSection,
  SettingsSection,
  ShellRegions,
  ViewApi,
  ViewRenderContext,
  ViewSnapshot,
} from '../shell/contracts';
import type { SettingsSwitches } from '../shell/settings-panel';
import type { ActionTarget, DraftAction, Navigation, ViewDefinition } from '../types';

import { announcedEntryUrl } from '../../lib/announce';
import { DismissController } from '../../lib/dom/dismiss';
import { deepActiveElement } from '../../lib/dom/focus';
import { defaultJsonStore } from '../../lib/dom/json-store';
import { contextMenuStyles } from '../context-menu/styles';
import { dialogStyles } from '../dialog/styles';
import { ViewElement } from '../element';
import { COMMENT_TARGETS_CHANGE_EVENT, NAVIGATE_EVENT } from '../events';
import { GRILL_ATTRIBUTE, GRILL_TARGET_TYPE, type Grill } from '../grill';
import { SidebarResizeController } from '../layouts/sidebar/resize-controller';
import {
  DRAFT_PAGE_ATTRIBUTE,
  PAGE_HOST,
  PAGE_NAME_ATTRIBUTE,
  appPageNameOf,
  pageOfMark,
  type PageHost,
} from '../page/dom/host';
import { PAGE_STATE_EVENT, isPageContentState, type PageContentElement, type PageContentState } from '../page/element';
import { pageGrill, refCandidates } from '../page/grill';
import { PAGE_KEY, pageNavigation } from '../page/navigation';
import { APP_WIDE_TARGET, isAppWide, splitPage } from '../page/page-target';
import { ownPanelHost, type PanelHost } from '../panel/dom/host';
import { PANEL_CHANGE_EVENT } from '../panel/owner-controller';
import { PopoverController } from '../popover-controller';
import { lucide } from '../render/icons';
import { parseViewAction } from '../schema';
import { floatingMenuStyles } from '../shell/floating-menu-view';
import { chromeStyles } from '../shell/styles';
import { appActions, belongsToPage } from './actions';
import { pagesSection, withPages } from './brief';
import {
  appDefinition,
  freshPageId,
  type AnyDefinition,
  type AppBase,
  type AppState,
  type PageEntry,
  type PageSpec,
} from './definition';
import { appMessages, type AppMessages } from './messages';
import { PAGE_LIST_ID, PAGE_LIST_WIDTH, parseExpanded, parsePageNav, type PageNav } from './page-nav';
import { renderRail, type RailIntents, type RailTab } from './render/rail';
import { renderSwitcherMenu, SWITCHER_ID, switcherRowAfterArrow, type SwitcherRow } from './render/switcher';
import { boardEntryUrl, siblingEntryUrl } from './template-loader';

export type PageContent = {
  readonly kind: 'view' | 'board';
  readonly name: string;
  /** Read before the content's own element may even be loaded. */
  readonly label: string;
  readonly icon: () => TemplateResult;
  /**
   * Mirrors the content's own `ViewDefinition.addable`, kept here too so the
   * menu can gate it before its entry is loaded. Defaults to `true`.
   */
  readonly addable?: boolean;
};

/**
 * Read structurally: each entry bundles its own core, so a page may not share
 * this module's classes.
 */
type PageElementLike = HTMLElement & {
  readonly content: PageContentElement | null;
  /** What the rail's element comment toggle drives for this page's content, if it has a mode of its own. */
  readonly elementCommentSurface?: ElementCommentSurface | null;
  readonly definition: AnyDefinition;
  /**
   * `definition` extended with this page content's own component-registered
   * targets. Only `ViewElement` content has one, so it stays optional and
   * `#specs()` falls back to `definition`.
   */
  readonly liveDefinition?: AnyDefinition;
  readonly api: ViewApi<unknown>;
  readonly controller: { replaceActions(actions: readonly unknown[]): void };
  /** What the content's components registered; `null` before the content started. */
  readonly componentSnapshot?: ComponentSnapshot | null;
  /** What the page found where its content belongs; `null` until it is inspected. */
  readonly contentState: PageContentState | null;
  readonly ready: Promise<void>;
  refreshContent(): void;
  deliver(): void;
};

const isPageElement = (element: Element): element is PageElementLike =>
  element instanceof HTMLElement && 'definition' in element && 'api' in element && appPageNameOf(element) !== null;

/**
 * Read structurally, like `PageElementLike`: only a view or board element has
 * them, which is why a plain `HTMLElement` is narrowed with `in`.
 */
type SettingsContent = HTMLElement & {
  readonly settingsSections: readonly BoundSettingsSection[];
};

const isSettingsContent = (element: Element | null): element is SettingsContent =>
  element instanceof HTMLElement && 'settingsSections' in element;

const isDefinition = (value: unknown): value is AnyDefinition =>
  typeof value === 'object' && value !== null && 'name' in value && 'emptyBase' in value;

const PAGE_GRILL_SELECTOR = `:scope > script[type="application/json"][${GRILL_ATTRIBUTE}]`;

/**
 * A page's questions are the app's, so what the draft says about them stays with
 * the app.
 */
const sliceOf = (actions: readonly DraftAction[], page: string): readonly DraftAction[] =>
  actions.flatMap((action) => {
    if (action.target.type === GRILL_TARGET_TYPE) return [];
    const scoped = splitPage(action.target);
    return scoped?.page === page ? [{ ...action, target: scoped.target }] : [];
  });

const isNavigation = (value: unknown): value is Navigation =>
  typeof value === 'object' && value !== null && Object.values(value).every((item) => typeof item === 'string');

const sameNavigation = (a: Navigation, b: Navigation): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

const isPopoverOpen = (element: Element): boolean => {
  try {
    return element.matches(':popover-open');
  } catch {
    return false;
  }
};

const iconPage = lucide(LayoutTemplate);
/**
 * `<dpk-inline-edit>` as the rename uses it: core reaches the field by its tag,
 * so it names only the one method it calls.
 */
type InlineEditField = HTMLElement & { startEditing: (options?: { readonly select?: boolean }) => void };
const SWITCHER_SIZE = { width: 240, height: 420 } as const;
/** Long enough for the pointer to cross the gap from the trigger into the popover. */
const SWITCHER_CLOSE_DELAY_MS = 220;

const pageStyles = css`
  .dpk-main-body {
    animation: none;
  }

  /* The "+" popover reuses .dpk-settings rows; only its width is the app's. */
  .dpk-page-switcher-menu {
    width: 240px;
  }

  .dpk-page-switcher-option .dpk-settings-check svg {
    width: 16px;
    height: 16px;
  }

  .dpk-page-switcher-row {
    position: relative;
    display: flex;
    align-items: center;
  }

  .dpk-page-switcher-row .dpk-page-switcher-option {
    flex: 1 1 auto;
  }

  /* The page shown is renamed where it is listed, so its row is that name rather
     than a button that would only re-open the page it is on. */
  .dpk-page-switcher-option[data-current] {
    cursor: default;
    align-items: center;
  }

  .dpk-page-switcher-option[data-current] .dpk-settings-check {
    margin-top: 0;
  }

  .dpk-page-switcher-name dpk-inline-edit {
    display: block;
    min-width: 0;
  }

  .dpk-page-switcher-remove {
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    width: 22px;
    height: 22px;
    margin-right: 6px;
    padding: 0;
    border: none;
    border-radius: var(--dpk-radius-xs);
    background: transparent;
    color: var(--dpk-ink-faint);
    cursor: pointer;
  }

  .dpk-page-switcher-remove svg {
    width: 13px;
    height: 13px;
  }

  .dpk-page-switcher-remove:hover {
    background: var(--dpk-paper-raised);
    color: var(--dpk-danger, var(--dpk-ink));
  }

  .dpk-page-switcher-remove:focus-visible {
    outline: 2px solid var(--dpk-focus);
    outline-offset: -2px;
  }

  /* The page shown, with the sidebar of pages before it. */
  .dpk-app-body {
    position: relative;
    flex: 1 1 0%;
    display: flex;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  /*
   * The sidebar folds to one column of icons and expands to rows of the same
   * height, with the icons held in that first column: opening and closing it
   * moves no icon, only uncovers the names to their right.
   */
  .dpk-page-nav-frame {
    --dpk-page-nav-rail: 48px;
    position: relative;
    z-index: 6;
    flex: none;
    display: flex;
    width: var(--dpk-page-nav-rail);
  }

  .dpk-page-nav-frame[data-expanded] {
    width: var(--dpk-page-list-width, 220px);
  }

  .dpk-page-nav {
    flex: 1 1 auto;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding: 8px 4px;
    border-right: 1px solid var(--dpk-rule);
    background: var(--dpk-paper-sunken);
  }

  /* The pages scroll between the head and the controls; the room around them keeps a corner badge whole. */
  .dpk-page-tabs {
    flex: 0 1 auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 0;
    margin: -4px -4px 0;
    padding: 4px;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .dpk-page-nav-head {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-bottom: 4px;
    min-width: 0;
  }

  .dpk-page-nav-title {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--dpk-ink);
    font: 650 13px / 1.4 var(--dpk-body);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .dpk-page-nav:not([data-expanded]) .dpk-page-nav-title {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .dpk-page-nav-mark {
    flex: none;
    width: calc(var(--dpk-page-nav-rail) - 10px);
    margin-left: 1px;
    color: var(--dpk-accent);
    font: 800 15px / 36px var(--dpk-body);
    letter-spacing: -0.04em;
    text-align: center;
  }

  .dpk-page-nav:not([data-expanded]) .dpk-page-nav-mark {
    display: none;
  }

  .dpk-page-nav[data-expanded] .dpk-page-nav-toggle {
    width: 36px;
    margin-left: auto;
  }

  .dpk-page-nav[data-expanded] .dpk-page-nav-toggle .dpk-page-tab-icon {
    width: 36px;
  }

  /* The page's own controls stand at the foot as rows like the pages': the icon in the icons' column, the name beside it while expanded. */
  .dpk-page-nav-controls {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: auto;
    padding-top: 8px;
    border-top: 1px solid var(--dpk-rule);
  }

  .dpk-page-nav-controls .dpk-chrome-action {
    justify-content: flex-start;
    gap: 6px;
    width: 100%;
    height: 36px;
    border: 0;
    border-radius: var(--dpk-radius);
    background: transparent;
    box-shadow: none;
    font: 500 12px / 1.5 var(--dpk-body);
    transform: none;
  }

  .dpk-page-nav-controls .dpk-chrome-action > svg,
  .dpk-page-nav-controls .dpk-chrome-action > :not(.dpk-review-badge) > svg {
    flex: none;
    box-sizing: content-box;
    width: 18px;
    height: 18px;
    padding: 0 10px 0 11px;
    stroke-width: 1.75;
  }

  .dpk-page-nav-controls .dpk-chrome-action:hover,
  .dpk-page-nav-controls .dpk-chrome-action[aria-expanded='true'],
  .dpk-page-nav-controls .dpk-chrome-action[aria-pressed='true'] {
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink);
    box-shadow: none;
    transform: none;
  }

  .dpk-page-nav-controls .dpk-chrome-action:focus-visible {
    outline: 2px solid var(--dpk-focus);
    outline-offset: 2px;
  }

  .dpk-page-nav-controls .dpk-review-badge {
    top: 2px;
    right: auto;
    left: calc(var(--dpk-page-nav-rail) - 10px - 14px);
    border-color: var(--dpk-paper-sunken);
  }

  .dpk-page-nav:not([data-expanded]) .dpk-page-nav-controls .dpk-chrome-action[data-tooltip]::after {
    top: 50%;
    right: auto;
    left: calc(100% + 8px);
    transform: translate(-2px, -50%);
  }

  .dpk-page-nav:not([data-expanded]) .dpk-page-nav-controls .dpk-chrome-action[data-tooltip]:hover::after,
  .dpk-page-nav:not([data-expanded]) .dpk-page-nav-controls .dpk-chrome-action[data-tooltip]:focus-visible::after {
    transform: translate(0, -50%);
  }

  .dpk-page-nav[data-expanded] .dpk-page-nav-controls .dpk-chrome-action[data-tooltip]::after {
    position: static;
    flex: 1 1 auto;
    min-width: 0;
    padding: 0;
    overflow: hidden;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    text-overflow: ellipsis;
    box-shadow: none;
    opacity: 1;
    transform: none;
    transition: none;
  }

  /* One page: its tab and, beside it, the controls a tab cannot hold. */
  .dpk-page-tab-item {
    position: relative;
    display: flex;
    align-items: center;
    border: 1px solid transparent;
    border-radius: var(--dpk-radius);
    color: var(--dpk-ink-soft);
    font: 500 12px / 1.5 var(--dpk-body);
    transition:
      background 160ms var(--dpk-ease),
      color 160ms var(--dpk-ease);
  }

  .dpk-page-tab,
  .dpk-page-nav-toggle,
  .dpk-page-add {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: var(--dpk-radius);
    background: transparent;
    color: var(--dpk-ink-soft);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .dpk-page-tab {
    flex: 1 1 auto;
    width: 100%;
    color: inherit;
  }

  .dpk-page-nav-toggle {
    flex: none;
    width: calc(var(--dpk-page-nav-rail) - 10px);
  }

  .dpk-page-add {
    flex: none;
    width: 100%;
    font: 500 12px / 1.5 var(--dpk-body);
  }

  .dpk-page-add {
    margin-top: 4px;
    border: 1px dashed var(--dpk-rule-strong);
  }

  .dpk-page-tab-icon {
    flex: none;
    display: grid;
    place-items: center;
    width: calc(var(--dpk-page-nav-rail) - 10px);
  }

  .dpk-page-tab-icon svg {
    width: 18px;
    height: 18px;
    stroke-width: 1.75;
  }

  .dpk-page-tab-label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* The page shown is renamed over its own name, at that name's width. */
  dpk-inline-edit.dpk-page-tab-label {
    position: absolute;
    top: 50%;
    left: calc(var(--dpk-page-nav-rail) - 4px);
    /* and stops short of the count that closes the row: 12px of badge and gap plus 6px a digit, none without one */
    right: calc(28px + 12px + var(--dpk-page-tab-count-digits, -2) * 6px);
    transform: translateY(-50%);
    --dpk-inline-edit-lines: 1;
  }

  .dpk-page-nav:not([data-expanded]) .dpk-page-tab-label {
    display: none;
  }

  .dpk-page-tab-item:hover,
  .dpk-page-nav-toggle:hover,
  .dpk-page-add:hover,
  .dpk-page-add[aria-expanded='true'] {
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink);
  }

  .dpk-page-tab-item[data-selected] {
    border-color: var(--dpk-rule-strong);
    background: var(--dpk-paper-raised);
    color: var(--dpk-accent);
    box-shadow: var(--dpk-shadow-xs);
  }

  .dpk-page-tab:focus-visible,
  .dpk-page-tab-remove:focus-visible,
  .dpk-page-nav-toggle:focus-visible,
  .dpk-page-add:focus-visible {
    outline: 2px solid var(--dpk-focus);
    outline-offset: 2px;
  }

  .dpk-page-tab-count {
    flex: none;
    margin-left: auto;
    min-width: 16px;
    height: 16px;
    margin-right: 4px;
    padding: 0 4px;
    box-sizing: border-box;
    border-radius: 999px;
    background: var(--dpk-accent);
    color: var(--dpk-accent-ink);
    font: 600 9px / 16px var(--dpk-body);
    text-align: center;
  }

  /* Folded, the count sits on the icon's corner, since the row has no room beside it. */
  .dpk-page-nav:not([data-expanded]) .dpk-page-tab-count {
    position: absolute;
    top: -3px;
    right: -3px;
    margin: 0;
    border: 2px solid var(--dpk-paper-sunken);
    height: 18px;
    line-height: 14px;
  }

  /* The "×" of a tab shows while the pointer or the focus is on that page. */
  .dpk-page-tab-remove {
    flex: none;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    margin-right: 4px;
    padding: 0;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: 999px;
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink-soft);
    opacity: 0;
    cursor: pointer;
  }

  .dpk-page-nav:not([data-expanded]) .dpk-page-tab-remove {
    position: absolute;
    top: -4px;
    left: -4px;
    width: 16px;
    height: 16px;
    margin: 0;
  }

  .dpk-page-tab-remove svg {
    width: 10px;
    height: 10px;
  }

  .dpk-page-tab-remove:hover {
    color: var(--dpk-ink);
  }

  .dpk-page-tab-item:hover > .dpk-page-tab-remove,
  .dpk-page-tab-item:focus-within > .dpk-page-tab-remove {
    opacity: 1;
  }

  /*
   * The edge between the expanded sidebar and the page: a hit area straddling
   * the border that takes no room of its own, with an accent line while
   * hovered, focused or dragged.
   */
  .dpk-page-list-resizer {
    position: relative;
    z-index: 1;
    flex: none;
    width: 9px;
    margin: 0 -5px 0 -4px;
    cursor: col-resize;
    touch-action: none;
  }

  .dpk-page-list-resizer::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 3px;
    width: 2px;
    border-radius: 1px;
    background: var(--dpk-accent);
    opacity: 0;
    transition: opacity 160ms var(--dpk-ease);
  }

  .dpk-page-list-resizer:hover::after,
  .dpk-page-list-resizer:focus-visible::after,
  .dpk-page-list-resizer[data-dragging]::after {
    opacity: 1;
  }

  .dpk-page-list-resizer:focus-visible {
    outline: none;
  }

  .dpk-app-body[data-resizing] {
    cursor: col-resize;
    user-select: none;
  }

  .dpk-app-body[data-resizing] > .dpk-app-column {
    pointer-events: none;
  }

  /* A phone keeps the folded column in the flow and lays the expanded one over the page. */
  @media (max-width: 720px) {
    .dpk-page-nav-frame[data-expanded] {
      width: var(--dpk-page-nav-rail);
    }

    .dpk-page-nav-frame[data-expanded] > .dpk-page-nav {
      position: absolute;
      inset: 0 auto 0 0;
      width: min(var(--dpk-page-list-width, 220px), calc(100vw - 48px));
      box-shadow: var(--dpk-shadow-lg);
    }

    .dpk-page-list-resizer {
      display: none;
    }
  }

  .dpk-app-column {
    flex: 1 1 0%;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .dpk-app-column > .dpk-title-bar {
    flex: none;
    padding: 6px calc(16px + var(--dpk-floating-menu-clearance, 0px)) 6px 16px;
    border-bottom: 1px solid var(--dpk-rule);
    background: var(--dpk-glass);
  }

  .dpk-app-column > .dpk-title-bar > .dpk-header-slot {
    flex: 1 1 auto;
  }

  .dpk-app-pages {
    flex: 1 1 0%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    min-width: 0;
    min-height: 0;
  }

  ::slotted(*) {
    min-width: 0;
    min-height: 0;
  }

  /* The app's own CSS often gives a page display: block. */
  ::slotted([hidden]) {
    display: none !important;
  }
`;

export class AppElement extends ViewElement<AppState> {
  /**
   * `static styles` replaces — not merges with — the `ViewElement` one, so every
   * set the app needs is listed here.
   */
  static override styles: CSSResultGroup = [
    chromeStyles,
    contextMenuStyles,
    dialogStyles,
    floatingMenuStyles,
    pageStyles,
  ];

  static override properties: PropertyDeclarations = {
    pageNav: { type: String, attribute: 'page-nav' },
  };

  /**
   * `none` draws no page nav at all (the app's own header still shows), for a
   * document embedded where pages are chosen some other way; `sidebar` lists the
   * pages in a rail beside the page, `sidebar-wide` one per row in a column the
   * reader can widen. Absent or unknown switches pages from a control in the
   * header.
   */
  declare pageNav: string | null;

  #pagesReady = false;
  /** Pages find no host before the app's own draft exists. */
  #started = false;
  /** Only a real change re-reads the base. */
  #baseIds = '';
  #askingIds = '';
  /** A render that changed nothing gives a page nothing. */
  #mirrored = new WeakMap<PageElementLike, readonly DraftAction[]>();
  /** The host values last handed to each page, so unrelated app renders (such as toggling the side panel) do not re-render every page. */
  readonly #pageSyncKey = new WeakMap<PageElementLike, string>();
  /** A page is given its part of the draft only after it has read its base. */
  readonly #ready = new WeakMap<PageElementLike, boolean>();
  readonly #catalogs = new Map<Locale, readonly AnyDefinition[]>();
  /** One import per view name, so a second click before it settles does not import it twice. */
  readonly #pendingImports = new Map<string, Promise<unknown>>();
  #host: PageHost | undefined;
  #lastPageNavigation: Navigation | null = null;
  /** Whether the "+" popover of addable content is open. */
  #switcherOpen = false;
  /** The reader's choice to expand or fold the page sidebar, read back from the document's view state. */
  #expandedPreference: boolean | null = null;
  readonly #expandedStore = defaultJsonStore(parseExpanded);
  #switcherCloseTimer: ReturnType<typeof setTimeout> | undefined;
  /** The row whose name is being edited, or `null`: the context menu's "Rename" starts it, Enter or Escape ends it. */
  #renamingPage: string | null = null;
  readonly #popovers = new PopoverController(this);
  /**
   * Kept with the document's own view state, not in its draft: how wide a column
   * suits this reader is how they look at the document, not a change to it.
   */
  readonly #pageListWidth = new SidebarResizeController(this, {
    persistKey: () => {
      const key = this.persistKey;
      return key === null ? null : `${key}:page-list`;
    },
    side: () => 'left',
    defaultWidth: () => PAGE_LIST_WIDTH.default,
    bounds: PAGE_LIST_WIDTH,
  });

  constructor() {
    super(() => this.#pageRoot);
    // A page's panel opening or closing redraws the floating menu's gear.
    this.addEventListener(PANEL_CHANGE_EVENT, (event) => {
      if (this.isSyncingReview) return;
      if (event.target instanceof Element && event.target.parentElement === this) this.requestUpdate();
    });
    new DismissController(this, {
      open: () => this.#switcherOpen,
      closesOn: (path) =>
        !path.some((node) => node instanceof Element && (node.id === SWITCHER_ID || node.matches('.dpk-page-add'))),
      ownsEscape: () => true,
      dismiss: () => this.#closeSwitcher(),
    });
  }

  readonly #pageRoot: PageRoot<AppState> = {
    // An untitled app is still a whole document.
    baseOptional: true,
    // Each page owns its side panel; the app has none of its own.
    ownsPanel: false,
    // A page scrolls or pans inside itself.
    mainLayout: 'fill',
    scriptOf: (selector) => this.#scriptOf(selector),
    pendingStart: () => this.#pendingStart(),
    draftSettled: () => this.#draftSettled(),
    adoptedProviders: () => this.#adoptedProviders(),
    settingsPanelHost: () => this.#settingsPanelHost(),
    pageControlsInSidebar: () => this.#pageControlsInSidebar(),
    grill: (own, parse) => this.#grill(own, parse),
    grillRefsOf: (mark, token) => this.#grillRefsOf(mark, token),
    brief: (own, snapshot) => this.#brief(own, snapshot),
    // The sidebar names the document; the main column starts with the page.
    titled: false,
    settingsSwitches: (context) => this.#settingsSwitches(context),
  };

  /** An app without them offers no "+". */
  protected pageContents(): readonly PageContent[] {
    return [];
  }

  protected override definitionFor(locale: Locale): ViewDefinition<AppState> {
    return appDefinition({
      pages: () => this.#specs(),
      base: () => this.#base(),
      catalog: () => this.#catalog(),
      messages: appMessages(locale),
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const key = this.persistKey;
    this.#expandedPreference = key === null ? null : this.#expandedStore.read(`${key}:page-nav-expanded`);
    this.addEventListener(COMMENT_TARGETS_CHANGE_EVENT, this.#onPageTargetsChange);
    this.addEventListener(NAVIGATE_EVENT, this.#onPageNavigate);
    this.addEventListener(PAGE_STATE_EVENT, this.#onPageState);
    this.#lastPageNavigation = this.navigation;
    void this.api.ready.then(() => {
      this.#started = true;
      this.#baseIds = this.#idsOf(this.#markupPages());
      this.requestUpdate();
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener(COMMENT_TARGETS_CHANGE_EVENT, this.#onPageTargetsChange);
    this.removeEventListener(NAVIGATE_EVENT, this.#onPageNavigate);
    this.removeEventListener(PAGE_STATE_EVENT, this.#onPageState);
    this.#cancelSwitcherClose();
  }

  /**
   * A page settled into what its content is. A page that can render now has a
   * base the app has not read yet (its entry may have arrived after the app
   * started), so the app re-reads the document's base; one that cannot keeps
   * its own notice and takes no part in the draft until it does.
   */
  #onPageState = (event: Event): void => {
    if (!(event instanceof CustomEvent) || !isPageContentState(event.detail)) return;
    const page = event.target;
    if (!(page instanceof HTMLElement) || !isPageElement(page) || page.parentElement !== this) return;
    this.#ready.set(page, event.detail.status === 'ready');
    if (!this.#started || !this.#pagesReady) return;
    // A page the draft made carries no base of its own; its readiness only
    // decides when the draft's part reaches it.
    if (page.hasAttribute(DRAFT_PAGE_ATTRIBUTE)) this.requestUpdate();
    else this.#refreshBase();
  };

  /**
   * A page keeps the `dpk-navigate` contract its content has on its own: the
   * app fires it on every page whose page-relative navigation changed, with
   * that navigation as the detail (a page's slot content listens on the page,
   * and moving it into an app must not stop it from re-rendering). A page's
   * own event bubbles back up here; only the app's own event is fanned out,
   * so this cannot loop.
   */
  #onPageNavigate = (event: Event): void => {
    if (event.target !== this || !(event instanceof CustomEvent)) return;
    const detail: unknown = event.detail;
    if (typeof detail !== 'object' || detail === null || !('navigation' in detail)) return;
    const navigation = detail.navigation;
    if (!isNavigation(navigation)) return;
    const previous = this.#lastPageNavigation;
    this.#lastPageNavigation = navigation;
    if (previous === null) return;
    for (const page of this.#pages()) {
      const id = this.#nameOf(page);
      const before = pageNavigation(previous, id);
      const after = pageNavigation(navigation, id);
      if (sameNavigation(before, after)) continue;
      (page.content ?? page).dispatchEvent(
        new CustomEvent(NAVIGATE_EVENT, {
          detail: { navigation: after },
          bubbles: true,
          composed: true,
        }),
      );
    }
  };

  /**
   * A page content's own component registered or dropped a target
   * (`dpk-commentable`, a board, …). The app's own provider scan stops at a
   * page's boundary — `findComponentProviders` treats a nested view as
   * owning its own history — so this bubbled event is the only signal the app
   * gets that a page's `liveDefinition` changed. Re-derives unconditionally
   * (`setTemplate`, not `setComponentSnapshot`) because the app's own
   * component snapshot is unchanged; only what a page's `hasTarget` answers
   * through it is.
   */
  #onPageTargetsChange = (): void => {
    if (!this.#started) return;
    this.controller.setTemplate(this.definition);
  };

  get [PAGE_HOST](): PageHost | undefined {
    if (!this.#started) return undefined;
    this.#host ??= {
      locale: () => this.locale,
      theme: () => this.dataset['theme'],
      navigation: () => this.navigation,
      pageNames: () => new Set(this.#pages().map((page) => this.#nameOf(page))),
      dispatch: (input) => this.dispatch(input),
      dispatchBatch: (inputs) => this.dispatchBatch(inputs),
      editComment: (id, body) => this.editComment(id, body),
      removeAction: (id) => this.removeAction(id),
      clearActions: () => this.clearActions(),
      navigate: (patch, options) => this.navigate(patch, options),
      hashFor: (patch) => this.hashFor(patch),
      requestComment: (target) => this.requestComment(target),
    };
    return this.#host;
  }

  /**
   * A page reads its content's component results too: the content replays the
   * element actions itself, but the app derives with the same results so an
   * action inside a page is not listed as `target-missing` in the app's review.
   */
  #adoptedProviders(): ComponentSnapshot['providers'] {
    return this.#pages().flatMap((page) => page.componentSnapshot?.providers ?? []);
  }

  /**
   * On a prototype page, the rail's element comment toggle drives that page's
   * own UI comment mode (the two toggles are one mode there); everywhere else
   * the app draws the shell's own element comment overlay.
   */
  override get elementCommentSurface(): ElementCommentSurface | null {
    const entry = this.#activeEntry(this.derivation.state, this.navigation);
    const page = entry === undefined ? undefined : this.#pageOf(entry.id);
    return page?.elementCommentSurface ?? super.elementCommentSurface;
  }

  /** The settings show in the panel of the page shown. */
  #settingsPanelHost(): PanelHost | null {
    const active = this.navigation[PAGE_KEY];
    const page = active === undefined ? undefined : this.#pageOf(active);
    return page === undefined ? null : ownPanelHost(page);
  }

  #pages(): readonly PageElementLike[] {
    return Array.from(this.children).filter(isPageElement);
  }

  #markupPages(): readonly PageElementLike[] {
    return this.#pages().filter((page) => !page.hasAttribute(DRAFT_PAGE_ATTRIBUTE));
  }

  #nameOf(page: PageElementLike): string {
    return page.getAttribute(PAGE_NAME_ATTRIBUTE) ?? '';
  }

  #labelOf(page: PageElementLike): string {
    return page.getAttribute('label') ?? page.definition.label;
  }

  #base(): AppBase {
    const pages = this.#markupPages();
    return {
      layout: pages.map((page) => ({
        id: this.#nameOf(page),
        kind: page.definition.kind,
        content: page.definition.name,
        label: this.#labelOf(page),
      })),
      // Only a page that can render has a base to read. One that cannot (no
      // content, or a tag nothing defines) keeps its place in the layout so
      // the reader sees the page and why it is empty, and gets its state when
      // its content arrives. It is left out of `pages` rather than given a
      // stand-in: a page's state is only ever read by the definition that
      // parses it, and a blank object would be read by the shape of whatever
      // content the page turns out to hold (`specOf` resolves a page by its
      // content, not by the base).
      pages: Object.fromEntries(
        pages.flatMap((page): [string, unknown][] =>
          page.contentState?.status === 'ready' ? [[this.#nameOf(page), page.api.base]] : [],
        ),
      ),
    };
  }

  #refreshBase(): void {
    this.#mirrored = new WeakMap();
    this.controller.setBase({ ...this.controller.base, ...this.#base() });
    this.refreshGrill();
  }

  #idsOf(pages: readonly PageElementLike[]): string {
    return pages.map((page) => this.#nameOf(page)).join(' ');
  }

  #specs(): readonly PageSpec[] {
    return this.#pages().map((page) => ({
      id: this.#nameOf(page),
      label: this.#labelOf(page),
      definition: page.liveDefinition ?? page.definition,
    }));
  }

  /**
   * A definition is read from an element of its own, never connected, since each
   * entry bundles its own copy.
   */
  #catalog(): readonly AnyDefinition[] {
    const locale = this.locale;
    const cached = this.#catalogs.get(locale);
    if (cached !== undefined) return cached;
    const contents = this.pageContents();
    const definitions = contents.flatMap(({ kind, name }) => {
      const definition = this.#definitionFor(kind, name, locale);
      return definition === undefined ? [] : [definition];
    });
    // A content whose entry is not loaded yet is looked for again next time.
    if (definitions.length === contents.length) this.#catalogs.set(locale, definitions);
    return definitions;
  }

  #definitionFor(kind: 'view' | 'board', name: string, locale: Locale): AnyDefinition | undefined {
    const tag = `${kind === 'view' ? 'dpk-view' : 'dpk-board'}-${name}`;
    if (customElements.get(tag) === undefined) return undefined;
    const element = document.createElement(tag);
    element.setAttribute('lang', locale);
    const definition: unknown = 'definition' in element ? element.definition : undefined;
    return isDefinition(definition) ? definition : undefined;
  }

  /**
   * Whether or not their entry is loaded: a view and a board each live in an
   * entry that is a sibling of the running one, so a pick can load it.
   */
  #addableContents(): readonly PageContent[] {
    return this.pageContents().filter((content) => content.addable !== false && this.#reachable(content));
  }

  #reachable(content: PageContent): boolean {
    const tag = `${content.kind === 'view' ? 'dpk-view' : 'dpk-board'}-${content.name}`;
    if (customElements.get(tag) !== undefined) return true;
    const entryUrl = announcedEntryUrl();
    return content.kind === 'view'
      ? siblingEntryUrl(content.name, entryUrl) !== null
      : boardEntryUrl(entryUrl) !== null;
  }

  /**
   * Every entry of one version ships as a sibling of the running one, so an app
   * that loaded any entry can still reach another view's entry or `boards.js` by
   * URL. Concurrent clicks for the same entry share one import.
   */
  async #ensureContent(content: PageContent): Promise<AnyDefinition | undefined> {
    const locale = this.locale;
    const found = this.#definitionFor(content.kind, content.name, locale);
    if (found !== undefined) return found;
    const entryUrl = announcedEntryUrl();
    const url = content.kind === 'view' ? siblingEntryUrl(content.name, entryUrl) : boardEntryUrl(entryUrl);
    if (url === null) return undefined;
    const key = content.kind === 'view' ? `view:${content.name}` : 'boards';
    let pending = this.#pendingImports.get(key);
    pending ??= import(/* @vite-ignore */ url);
    this.#pendingImports.set(key, pending);
    try {
      await pending;
    } catch (error) {
      this.#pendingImports.delete(key);
      console.error(`dev-process-kit: could not load ${content.kind} "${content.name}" from ${url}`, error);
      return undefined;
    }
    await customElements.whenDefined(`${content.kind === 'view' ? 'dpk-view' : 'dpk-board'}-${content.name}`);
    return this.#definitionFor(content.kind, content.name, locale);
  }

  async #onAddContent(content: PageContent): Promise<void> {
    const definition = await this.#ensureContent(content);
    if (definition !== undefined) this.#addPage(content);
  }

  #definitionOf(entry: PageEntry): AnyDefinition | undefined {
    return (
      this.#pages().find((page) => this.#nameOf(page) === entry.id)?.definition ??
      this.#catalog().find((definition) => definition.kind === entry.kind && definition.name === entry.content)
    );
  }

  #iconOf(entry: { kind: 'view' | 'board'; content: string }): () => TemplateResult {
    return (
      this.pageContents().find((content) => content.kind === entry.kind && content.name === entry.content)?.icon ??
      iconPage
    );
  }

  #pendingStart(): Promise<void> | null {
    if (this.#pagesReady) return null;
    return this.#whenPagesReady().then(() => {
      this.#pagesReady = true;
      // A page that answered `empty` or `unavailable` is settled too: the app
      // starts for the pages that can render instead of waiting on it.
      for (const page of this.#pages()) this.#ready.set(page, page.contentState?.status === 'ready');
    });
  }

  /**
   * The work on a page that cannot render yet (its entry still loading, its
   * content missing) is not gone: only once every page of the markup renders
   * does a missing target mean the target was taken away.
   */
  #draftSettled(): boolean {
    return this.#pagesReady && this.#markupPages().every((page) => this.#ready.get(page) === true);
  }

  #whenPagesReady(): Promise<void> {
    return customElements
      .whenDefined('dpk-page')
      .then(() => Promise.all(this.#pages().map((page) => page.ready)))
      .then(() => undefined);
  }

  /**
   * The base is re-read from the pages the markup now holds, so the work on a
   * page that is gone turns stale instead of vanishing. The pages the app makes
   * for the draft are not its base.
   */
  #onPagesChange(): void {
    if (!this.#started) return;
    void this.#whenPagesReady().then(() => {
      const ids = this.#idsOf(this.#markupPages());
      if (ids === this.#baseIds) return;
      this.#baseIds = ids;
      this.#refreshBase();
    });
  }

  /** The app's own JSON and questions are its children, not its pages'. */
  #scriptOf(selector: string): Element | null {
    return this.querySelector(`:scope > ${selector}`);
  }

  #grill(own: Grill, parse: (script: Element | null, source: string) => Grill): Grill {
    const asking = this.#askingPages();
    this.#askingIds = this.#idsOf(asking);
    return pageGrill(
      own,
      asking.map((page) => {
        const id = this.#nameOf(page);
        return {
          page: id,
          grill: parse(page.content?.querySelector(PAGE_GRILL_SELECTOR) ?? null, `@${id}`),
        };
      }),
    );
  }

  #askingPages(): readonly PageElementLike[] {
    const pages = this.#markupPages();
    if (!this.#started) return pages;
    const inLayout = new Set(this.api.state.layout.map((entry) => entry.id));
    return pages.filter((page) => inLayout.has(this.#nameOf(page)));
  }

  #grillRefsOf(mark: Element, token: string): readonly string[] {
    return refCandidates(token, pageOfMark(mark));
  }

  #brief(own: string, snapshot: ViewSnapshot<AppState>): string {
    const specs = snapshot.state.layout.flatMap((entry): PageSpec[] => {
      const definition = this.#definitionOf(entry);
      return definition === undefined ? [] : [{ id: entry.id, label: entry.label, definition }];
    });
    return withPages(own, pagesSection(specs, snapshot.actions));
  }

  #activeEntry(state: AppState, navigation: Readonly<Record<string, string>>): PageEntry | undefined {
    return state.layout.find((entry) => entry.id === navigation[PAGE_KEY]);
  }

  /** The nav the author asked for; an unknown value is the folded sidebar. */
  #nav(): PageNav {
    return parsePageNav(this.pageNav);
  }

  /** Whether the sidebar is expanded: the reader's last choice, or else what `page-nav` starts it at. */
  #expanded(): boolean {
    return this.#expandedPreference ?? this.#nav() === 'sidebar-wide';
  }

  #toggleExpanded(): void {
    this.#setExpanded(!this.#expanded());
  }

  #setExpanded(next: boolean): void {
    this.#expandedPreference = next;
    const key = this.persistKey;
    if (key !== null) this.#expandedStore.write(`${key}:page-nav-expanded`, next);
    if (!next) {
      this.#closeSwitcher();
      // A folded sidebar has no names on its rows, so a name being edited stops.
      this.#renamingPage = null;
    }
    this.requestUpdate();
  }

  /** The sidebar of pages holds the notices, the settings and the theme, unless the author asked for none. */
  #pageControlsInSidebar(): boolean {
    return this.#hasPageColumn(this.#addableContents());
  }

  #hasPageColumn(addable: readonly unknown[]): boolean {
    return this.#nav() !== 'none' && (this.api.state.layout.length > 0 || addable.length > 0);
  }

  protected override get hasTitleBar(): boolean {
    return false;
  }

  protected override renderSurface(context: ViewRenderContext<AppState>): ViewRenderContext<AppState> {
    return context;
  }

  protected override renderRegions(context: ViewRenderContext<AppState>): ShellRegions {
    // The pages themselves and, unless the author asked for none, the sidebar of them.
    const expanded = this.#expanded();
    const slotted = this.querySelector(':scope > [slot="header"]') !== null;
    const main = html`<div
      class="dpk-app-body"
      ?data-resizing=${expanded && this.#pageListWidth.dragging}
      style=${`--dpk-page-list-width: ${this.#pageListWidth.width}px`}
    >
      ${this.#renderPageColumn(context, expanded)}
      <div class="dpk-app-column">
        <div class="dpk-title-bar" data-dpk-pick="content" ?hidden=${!slotted}>
          <div class="dpk-header-slot">
            <slot name="header"></slot>
          </div>
        </div>
        <div class="dpk-app-pages" data-dpk-pick="content">
          <slot @slotchange=${() => this.#onPagesChange()}></slot>
        </div>
      </div>
    </div>`;
    return { main };
  }

  /**
   * The sidebar of the app's pages, folded to its icons or expanded to rows
   * with the edge that resizes it ([`rail.ts`](rail.ts)), and the popover its
   * "+" opens.
   */
  #renderPageColumn(context: ViewRenderContext<AppState>, expanded: boolean): TemplateResult | typeof nothing {
    const addable = this.#addableContents();
    if (!this.#hasPageColumn(addable)) return nothing;
    const messages = appMessages(this.locale);
    const nav = renderRail(
      this.#pageTabs(context, messages),
      messages,
      this.#pageIntents(messages),
      { expanded, renaming: this.#renamingPage },
      { title: this.definition.title(context.state), controls: this.renderPageControls() },
    );
    const menu = this.#switcherOpen
      ? renderSwitcherMenu(this.#switcherRows(addable), messages, {
          cancelClose: () => this.#cancelSwitcherClose(),
          scheduleClose: () => this.#scheduleSwitcherClose(),
          keydown: this.#onSwitcherKeyDown,
        })
      : nothing;
    return html`<div class="dpk-page-nav-frame" data-dpk-pick="chrome" ?data-expanded=${expanded}>
        ${nav}${expanded ? this.#renderPageListResizer(messages) : nothing}
      </div>
      ${menu}`;
  }

  #pageTabs(context: ViewRenderContext<AppState>, messages: AppMessages): readonly RailTab[] {
    const layout = context.state.layout;
    const active = this.#activeEntry(context.state, context.navigation);
    const title = this.definition.title(context.state);
    return layout.map((entry, index): RailTab => {
      const label = this.#switcherLabel(entry, index, title);
      const selected = entry.id === active?.id;
      return {
        id: entry.id,
        label,
        icon: this.#iconOf(entry),
        selected,
        pending: sliceOf(context.actions, entry.id).length,
        rename: { label: messages.renamePage, commit: (name: string) => this.#renamePage(entry.id, name) },
        ...(layout.length > 1
          ? {
              remove: {
                label: messages.removePage(label),
                activate: () => void this.#askToRemovePage(entry.id, label),
              },
            }
          : {}),
      };
    });
  }

  #pageIntents(messages: AppMessages): RailIntents {
    const addable = this.#addableContents();
    return {
      toggle: () => this.#toggleExpanded(),
      rename: (id) => this.#startRename(id),
      renameEnd: (id, { focus }) => this.#endRename(id, focus),
      select: (id, { focus }) => {
        this.navigate({ [PAGE_KEY]: id });
        if (!focus) return;
        void this.updateComplete.then(() =>
          this.renderRoot.querySelector<HTMLElement>(`.dpk-page-tab[data-page="${id}"]`)?.focus(),
        );
      },
      ...(addable.length === 0
        ? {}
        : {
            add: {
              label: messages.addPage,
              open: this.#switcherOpen,
              toggle: () => this.#toggleColumnAdd(),
            },
          }),
    };
  }

  /**
   * Dragged, or focused and moved with the arrow keys, to give the wide column its
   * width.
   */
  #renderPageListResizer(messages: AppMessages): TemplateResult {
    const resize = this.#pageListWidth;
    return html`<div
      class="dpk-page-list-resizer"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-controls=${PAGE_LIST_ID}
      aria-label=${messages.resizePageList}
      aria-valuemin=${PAGE_LIST_WIDTH.min}
      aria-valuemax=${PAGE_LIST_WIDTH.max}
      aria-valuenow=${resize.width}
      title=${messages.resizePageListHint}
      ?data-dragging=${resize.dragging}
      @pointerdown=${resize.handlers.pointerdown}
      @pointermove=${resize.handlers.pointermove}
      @pointerup=${resize.handlers.pointerup}
      @pointercancel=${resize.handlers.pointercancel}
      @lostpointercapture=${resize.handlers.lostpointercapture}
      @keydown=${resize.handlers.keydown}
      @dblclick=${resize.handlers.dblclick}
    ></div>`;
  }

  /** The sidebar's "+": a popover of what a page can be added from. */
  #toggleColumnAdd(): void {
    if (this.#switcherOpen) {
      this.#closeSwitcher();
      return;
    }
    this.#switcherOpen = true;
    this.requestUpdate();
    this.#focusFirstSwitcherRowAfterUpdate();
  }

  /** The "+" popover's rows: the views and boards a page can be added from. */
  #switcherRows(addable: readonly PageContent[]): readonly SwitcherRow[] {
    return addable.map((content) => ({
      key: `content:${content.kind}:${content.name}`,
      label: content.label,
      icon: content.icon,
      current: false,
      kind: 'action' as const,
      activate: () => {
        // Back to the "+" first: the row is about to be replaced by the page it adds.
        this.#closeSwitcher(true);
        void this.#onAddContent(content);
      },
    }));
  }

  /** Moves focus to the popover's first row once it has rendered. */
  #focusFirstSwitcherRowAfterUpdate(): void {
    void this.updateComplete.then(() => {
      this.#switcherRowsInOrder()[0]?.focus();
    });
  }

  /** The popover's rows the reader can focus, in the order they are drawn. */
  #switcherRowsInOrder(): readonly HTMLElement[] {
    return Array.from(this.renderRoot.querySelectorAll<HTMLElement>(`#${SWITCHER_ID} button.dpk-page-switcher-option`));
  }

  /**
   * The arrows move between the popover's rows, wrapping at either end, as the
   * context menu does; Escape closes it and gives the focus back. Handling
   * Escape here rather than in the dismiss controller is what makes the return
   * possible: the controller cannot tell which key closed the layer, and a
   * press outside must leave the focus where the reader put it.
   */
  #onSwitcherKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.#closeSwitcher(true);
      return;
    }
    const rows = this.#switcherRowsInOrder();
    const index = rows.indexOf(deepActiveElement() ?? document.body);
    const next = switcherRowAfterArrow(event.key, index, rows.length);
    if (next === null) return;
    event.preventDefault();
    rows[next]?.focus();
  };

  #renamePage(id: string, name: string): void {
    this.dispatch({ type: 'RENAME_PAGE', target: APP_WIDE_TARGET, payload: { page: id, label: name } });
  }

  /**
   * The reader picked "Rename" on a row: that row turns into its name's input,
   * with the whole name taken so typing replaces it. A folded sidebar opens
   * first, since it draws no names to edit.
   */
  #startRename(id: string): void {
    if (!this.#expanded()) this.#setExpanded(true);
    this.#renamingPage = id;
    this.requestUpdate();
    void this.updateComplete.then(() => {
      this.renderRoot
        .querySelector<InlineEditField>(`.dpk-page-tab-item[data-page="${CSS.escape(id)}"] dpk-inline-edit`)
        ?.startEditing({ select: true });
    });
  }

  /** The row turns back into a link; a key that ended the rename hands the row its focus back. */
  #endRename(id: string, focus: boolean): void {
    if (this.#renamingPage !== id) return;
    this.#renamingPage = null;
    this.requestUpdate();
    if (!focus) return;
    void this.updateComplete.then(() => {
      this.renderRoot.querySelector<HTMLElement>(`.dpk-page-tab[data-page="${CSS.escape(id)}"]`)?.focus();
    });
  }

  /** Closes the popover a moment out, so the pointer can cross from the "+" into it. */
  #scheduleSwitcherClose(): void {
    this.#cancelSwitcherClose();
    this.#switcherCloseTimer = setTimeout(() => this.#closeSwitcher(), SWITCHER_CLOSE_DELAY_MS);
  }

  #cancelSwitcherClose(): void {
    if (this.#switcherCloseTimer === undefined) return;
    clearTimeout(this.#switcherCloseTimer);
    this.#switcherCloseTimer = undefined;
  }

  /**
   * Closes the popover. `restoreFocus` when the reader closed it from inside —
   * Escape, or a row they picked — hands the focus back to the "+" that opened
   * it, as the settings dialog returns it to its gear; a press outside leaves
   * the focus where the reader put it.
   */
  #closeSwitcher(restoreFocus = false): void {
    this.#cancelSwitcherClose();
    if (!this.#switcherOpen) return;
    this.#switcherOpen = false;
    this.requestUpdate();
    if (restoreFocus) this.renderRoot.querySelector<HTMLElement>('.dpk-page-add')?.focus();
  }

  /**
   * A page's settings belong to the content the page holds, and only that
   * content knows its own state.
   */
  protected override renderSettingsSections(
    context: ViewRenderContext<AppState>,
  ): readonly SettingsSection<AppState>[] {
    const content = this.#settingsContent(context);
    if (content === null) return [];
    return content.settingsSections.map((section) => ({
      id: section.id,
      label: section.label,
      render: () => section.render(),
    }));
  }

  /**
   * Flipped on that content rather than on the app: a page's settings are a
   * change of the page's own part of the draft.
   */
  #settingsSwitches(context: ViewRenderContext<AppState>): SettingsSwitches | null {
    const entry = this.#activeEntry(context.state, context.navigation);
    const page = entry === undefined ? undefined : this.#pageOf(entry.id);
    if (entry === undefined || page === undefined) return null;
    const settings = page.definition.settings?.(context.state.pages[entry.id]);
    if (settings === undefined || settings.items.length === 0) return null;
    return { settings, flip: (input) => void page.api.dispatch(input) };
  }

  #pageOf(id: string): PageElementLike | undefined {
    return this.#pages().find((element) => this.#nameOf(element) === id);
  }

  /**
   * A page's content hides parts of its own (a tab, a settings section) and may
   * not draw a target at all until it opens it, so the reveal cannot reach the
   * target's element. The page shows it here first, the way a view on its own
   * answers Show.
   */
  override showTarget(target: ActionTarget): void {
    const scoped = splitPage(target);
    if (scoped === null) return;
    this.#pageOf(scoped.page)?.content?.showTarget?.(scoped.target);
  }

  #settingsContent(context: ViewRenderContext<AppState>): SettingsContent | null {
    const entry = this.#activeEntry(context.state, context.navigation);
    const content = (entry === undefined ? undefined : this.#pageOf(entry.id))?.content ?? null;
    return isSettingsContent(content) ? content : null;
  }

  /**
   * The fallback is never the content's name — the app's title for the first
   * page, an ordinal for the rest, since only the first can stand for the
   * document. A page is named when its author named it: the `label` attribute,
   * a board's `heading` (the content names itself), or the draft, which adds
   * and renames a page by name.
   */
  #switcherLabel(entry: PageEntry, index: number, title: string): string {
    if (this.#namedByAuthor(entry)) return entry.label;
    return index === 0 ? title : appMessages(this.locale).pageFallback(index + 1);
  }

  /**
   * Read from presence, not from a name compared against the content's: a board
   * whose `heading` is written with the same string its page's `label` carries
   * is named all the same.
   */
  #namedByAuthor(entry: PageEntry): boolean {
    const page = this.#pageOf(entry.id);
    // The draft added this page and named it; the app makes its element with that name.
    if (page === undefined) return true;
    // The reader renamed it: the page element still carries the name its markup gave it.
    if (entry.label !== this.#labelOf(page)) return true;
    if (page.getAttribute('label') !== null) return true;
    // A board names itself through its `heading`, which the author writes on the
    // content rather than on the page.
    const definition = page.definition;
    return definition.defaultLabel !== undefined && definition.label !== definition.defaultLabel;
  }

  /** A new page is a change of the draft; the switcher shows it at once. */
  #addPage(content: PageContent): void {
    const taken = new Set([
      ...this.api.state.layout.map((entry) => entry.id),
      ...Array.from(this.children, (child) => child.getAttribute(PAGE_NAME_ATTRIBUTE) ?? ''),
    ]);
    const page = freshPageId(content.name, taken);
    const outcome = this.dispatch({
      type: 'ADD_PAGE',
      target: APP_WIDE_TARGET,
      payload: { page, kind: content.kind, content: content.name, label: content.label },
    });
    if (outcome.ok) this.navigate({ [PAGE_KEY]: page });
  }

  /** Removing a page takes what the draft says about it along, so the reader is asked first. */
  async #askToRemovePage(id: string, label: string): Promise<void> {
    this.#closeSwitcher();
    const messages = appMessages(this.locale);
    const confirmed = await this.confirm({
      title: messages.removePageConfirmTitle(label),
      body: messages.removePageConfirmBody,
      confirmLabel: messages.removePageConfirmOk,
      cancelLabel: messages.removePageConfirmCancel,
      tone: 'danger',
    });
    if (confirmed) this.#removePage(id);
  }

  /**
   * A page of the app's markup leaves through a change of the draft, so the agent
   * takes it out; one the draft added is taken back here with everything the
   * draft says about it.
   */
  #removePage(id: string): void {
    const actions = this.controller.actions;
    const added = actions.find((action) => {
      if (!isAppWide(action.target)) return false;
      const parsed = parseViewAction(appActions, action);
      return parsed?.type === 'ADD_PAGE' && parsed.payload.page === id;
    });
    const inMarkup = this.#base().layout.some((entry) => entry.id === id);
    if (added === undefined || inMarkup) {
      this.dispatch({ type: 'REMOVE_PAGE', target: APP_WIDE_TARGET, payload: { page: id } });
      return;
    }
    // A rename names its page only in its payload, so its target cannot say.
    for (const action of actions) {
      if (belongsToPage(action, id)) this.removeAction(action.id);
    }
  }

  protected override updated(): void {
    super.updated();
    this.#placeSwitcherMenu();
    this.#syncPages();
  }

  #placeSwitcherMenu(): void {
    const menu = this.renderRoot.querySelector<HTMLElement>(`#${SWITCHER_ID}`);
    const anchor = this.renderRoot.querySelector('.dpk-page-add');
    if (!menu || !anchor || isPopoverOpen(menu)) return;
    this.#popovers.open(menu, anchor, SWITCHER_SIZE, {
      placement: 'right-end',
    });
  }

  #syncPages(): void {
    if (!this.#pagesReady) return;
    const layout = this.api.state.layout;
    const inLayout = new Set(layout.map((entry) => entry.id));
    if (this.#idsOf(this.#askingPages()) !== this.#askingIds) this.refreshGrill();
    for (const page of this.#pages()) {
      if (page.hasAttribute(DRAFT_PAGE_ATTRIBUTE) && !inLayout.has(this.#nameOf(page))) page.remove();
    }
    const present = new Set(Array.from(this.children, (child) => child.getAttribute(PAGE_NAME_ATTRIBUTE)));
    for (const entry of layout) {
      if (!present.has(entry.id)) this.#makePage(entry);
    }
    const actions = this.controller.actions;
    const active = this.navigation[PAGE_KEY];
    const sharedKey = `${this.dataset['theme'] ?? ''}|${this.locale}`;
    let handed = false;
    for (const page of this.#pages()) {
      const id = this.#nameOf(page);
      const hidden = id !== active || !inLayout.has(id);
      page.hidden = hidden;
      if (!this.#isReady(page)) continue;
      let changed = false;
      if (this.#mirrored.get(page) !== actions) {
        this.#mirrored.set(page, actions);
        page.controller.replaceActions(sliceOf(actions, id));
        handed = true;
        changed = true;
      }
      const key = `${hidden ? '0' : '1'}|${sharedKey}|${JSON.stringify(pageNavigation(this.navigation, id))}`;
      if (changed || this.#pageSyncKey.get(page) !== key) {
        this.#pageSyncKey.set(page, key);
        page.refreshContent();
      }
      page.deliver();
    }
    // The settings read the page's state, which the page only takes in here,
    // after this render drew the settings: one more render with that state is what
    // makes an edit inside the open settings show itself.
    if (handed && this.settingsShown) this.requestUpdate();
  }

  #makePage(entry: PageEntry): void {
    const pageTag = 'dpk-page';
    const contentTag = `${entry.kind === 'view' ? 'dpk-view' : 'dpk-board'}-${entry.content}`;
    if (customElements.get(pageTag) === undefined || customElements.get(contentTag) === undefined) return;
    const page = document.createElement(pageTag);
    page.setAttribute(PAGE_NAME_ATTRIBUTE, entry.id);
    page.setAttribute('label', entry.label);
    page.setAttribute(DRAFT_PAGE_ATTRIBUTE, '');
    const content = document.createElement(contentTag);
    page.append(content);
    page.hidden = true;
    this.append(page);
  }

  #isReady(page: PageElementLike): boolean {
    const ready = this.#ready.get(page);
    if (ready !== undefined) return ready;
    this.#ready.set(page, false);
    void page.ready.then(() => {
      const settled = page.contentState?.status === 'ready';
      this.#ready.set(page, settled);
      if (settled) this.requestUpdate();
    });
    return false;
  }
}
