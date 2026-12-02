/**
 * `<dpk-app>`: the document that holds the app's pages.
 *
 * The app is a view element whose definition routes every action to a page
 * (`definition.ts`), so the shell — header, review, draft, storage, brief,
 * questions, change notices and hash — is the ordinary one, once per
 * document. Each child `<dpk-page name="<id>">` holds exactly one view or
 * board and hands everything to the app through `PAGE_HOST`. The app mirrors
 * each page's part of the draft back into it, so a page renders the same
 * state and comment counts it would on its own.
 *
 * The switcher lists the pages of the app's state, not of its markup: a page
 * the draft adds gets an element the app makes for it, and a page the draft
 * removes is hidden until the agent takes it out.
 */
import { css, html, nothing, type CSSResultGroup, type PropertyDeclarations, type TemplateResult } from 'lit';
import { LayoutTemplate } from 'lucide';

import type { ComponentSnapshot } from '../element-actions';
import type { ElementCommentSurface } from '../element-comment/surface';
import type { Locale } from '../i18n';
import type {
  BoundSettingsSection,
  SettingsSection,
  ShellRegions,
  ViewApi,
  ViewRenderContext,
  ViewSnapshot,
} from '../shell/contracts';
import type { SettingsSwitches } from '../shell/settings-panel';
import type { DraftAction, Navigation, ViewDefinition } from '../types';

import { announcedEntryUrl } from '../../lib/announce';
import { DismissController } from '../../lib/dom/dismiss';
import { deepActiveElement } from '../../lib/dom/focus';
import { defaultJsonStore } from '../../lib/dom/json-store';
import { contextMenuStyles } from '../context-menu/styles';
import { dialogStyles } from '../dialog/styles';
import { ViewElement } from '../element';
import { GRILL_ATTRIBUTE, GRILL_TARGET_TYPE, type Grill } from '../grill';
import { lucide } from '../icons';
import { SidebarResizeController } from '../layouts/sidebar/resize-controller';
import { PAGE_STATE_EVENT, isPageContentState, type PageContentState } from '../page/element';
import { pageOfMark, pageGrill, refCandidates } from '../page/grill';
import { DRAFT_PAGE_ATTRIBUTE, PAGE_HOST, PAGE_NAME_ATTRIBUTE, appPageNameOf, type PageHost } from '../page/host';
import { PAGE_KEY, pageNavigation } from '../page/navigation';
import { APP_WIDE_TARGET, isAppWide, splitPage } from '../page/page-target';
import { ownPanelHost, type PanelHost } from '../panel/host';
import { PANEL_CHANGE_EVENT } from '../panel/owner';
import { PopoverController } from '../popover-controller';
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
import { renderRail, type RailIntents, type RailTab } from './rail';
import { renderSwitcherMenu, SWITCHER_ID, switcherRowAfterArrow, type SwitcherRow } from './switcher';
import { boardEntryUrl, siblingEntryUrl } from './template-loader';

/** A view or board a page can be added from, with the icon the switcher shows for its pages. */
export type PageContent = {
  /** Which tier it belongs to; picks the `dpk-view-` or `dpk-board-` tag. */
  readonly kind: 'view' | 'board';
  /** The content's name (`usm`, `er-diagram`); `dpk-view-<name>` / `dpk-board-<name>` must be defined. */
  readonly name: string;
  /** The label the add menu shows, read before the content's own element may even be loaded. */
  readonly label: string;
  readonly icon: () => TemplateResult;
  /**
   * Whether the "+" add menu offers an empty page of this content. Mirrors
   * the content's own `ViewDefinition.addable` — kept here too so the menu
   * can gate it before its entry is loaded. Defaults to `true`.
   */
  readonly addable?: boolean;
};

/**
 * A page as the app reaches it. Read structurally: each entry bundles its own
 * core, so a page may not share this module's classes.
 */
type PageElementLike = HTMLElement & {
  /** The view or board this page holds, once it is there. */
  readonly content: HTMLElement | null;
  /** What the rail's element comment toggle drives for this page's content, if it has a mode of its own. */
  readonly elementCommentSurface?: ElementCommentSurface | null;
  readonly definition: AnyDefinition;
  /**
   * `definition`, extended with this page content's own component-registered
   * targets; the app's own `hasTarget` etc. delegate through this one when a
   * page has it. Only `ViewElement` content does — a board (a diagram or
   * `dpk-board-kanban` used as a page) is structurally a `PageElementLike`
   * (`definition` + `api`) without one, so this stays optional and `#specs()`
   * falls back to `definition` for it.
   */
  readonly liveDefinition?: AnyDefinition;
  readonly api: ViewApi<unknown>;
  readonly controller: { replaceActions(actions: readonly unknown[]): void };
  /** What the content's components registered; `null` before the content started. */
  readonly componentSnapshot?: ComponentSnapshot | null;
  /** What the page found where its content belongs; `null` until it is inspected. */
  readonly contentState: PageContentState | null;
  /** Resolves once the page knows what its content is (ready, empty or unavailable). */
  readonly ready: Promise<void>;
  /** The page's content asks to render again (the page itself is a slot). */
  refreshContent(): void;
  /** The app says this page's content now has its part of the draft and its navigation. */
  deliver(): void;
};

const isPageElement = (element: Element): element is PageElementLike =>
  element instanceof HTMLElement && 'definition' in element && 'api' in element && appPageNameOf(element) !== null;

/**
 * A page's content, as the app reads its settings: the page's own switches
 * (`ViewDefinition.settings`) and the sections it renders itself. Read
 * structurally, like `PageElementLike`, because each entry bundles its own
 * core — but only a view or board element (`ViewElement`) has them, which is
 * why a plain `HTMLElement` is narrowed with `in`.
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
 * A page's part of the app's draft, as the page itself knows its targets.
 * A page's questions are the app's (`grill:retry@<page>`), so what the draft
 * says about them stays with the app.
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
const SWITCHER_SIZE = { width: 240, height: 420 } as const;
/** Long enough that the pointer can cross the gap from the trigger into the popover. */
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

  /* A page row of the switcher, with its optional remove button beside it. */
  .dpk-page-switcher-row {
    position: relative;
    display: flex;
    align-items: center;
  }

  .dpk-page-switcher-row .dpk-page-switcher-option {
    flex: 1 1 auto;
  }

  /* The page shown now: its name is renamed where it is listed, so the row is
     that name rather than a button that would only re-open the page it is on. */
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

  /* While dragging, the cursor stays put and nothing under the pointer reacts. */
  .dpk-app-body[data-resizing] {
    cursor: col-resize;
    user-select: none;
  }

  .dpk-app-body[data-resizing] > .dpk-app-pages {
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

  .dpk-app-pages {
    flex: 1 1 0%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    min-width: 0;
    min-height: 0;
  }

  /* The shell's gutter already clears the menu on a wide screen, so the pages inside it have none to step aside from. */
  @media (min-width: 721px) {
    .dpk-app-pages {
      --dpk-floating-menu-clearance: 0px;
    }
  }

  ::slotted(*) {
    min-width: 0;
    min-height: 0;
  }

  /* Important: the app.s own CSS often gives a page display: block. */
  ::slotted([hidden]) {
    display: none !important;
  }
`;

export class AppElement extends ViewElement<AppState> {
  /**
   * The shell's chrome, plus the dialog frame its confirmation draws. The app
   * owns the screen's header row and its floating menu, so their styles are
   * part of this set too: `static styles` replaces — not merges with — the
   * `ViewElement` one.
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
   * `page-nav="none"` draws no page nav at all: no switcher, no "+" — the
   * app's own header (comment, history, …) still shows, for a document
   * embedded where pages are chosen some other way (a catalog's own
   * showcase). `page-nav="sidebar"` lists the pages in a rail beside the page
   * shown, for a document of many pages, in place of the header's switcher;
   * `page-nav="sidebar-wide"` lists the same pages one per row in a column the
   * reader can widen, for pages named in longer words. Absent (or any other
   * value) switches pages from a control in the header — the app's base form
   * for every document of several pages.
   */
  declare pageNav: string | null;

  #pagesReady = false;
  /** Set once the app's own draft exists; pages find no host before that. */
  #started = false;
  /** The pages the app's base was last read from, so only a real change re-reads it. */
  #baseIds = '';
  /** The pages the questions were last read from. */
  #askingIds = '';
  /** The app draft each page was last given, so a render that changed nothing gives nothing. */
  #mirrored = new WeakMap<PageElementLike, readonly DraftAction[]>();
  /** Whether each page has read its base: a page is given its part of the draft only after that. */
  readonly #ready = new WeakMap<PageElementLike, boolean>();
  readonly #catalogs = new Map<Locale, readonly AnyDefinition[]>();
  /** One dynamic import per view name, so a second click before it settles does not import it twice. */
  readonly #pendingImports = new Map<string, Promise<unknown>>();
  #host: PageHost | undefined;
  /** The app's navigation as of the last `dpk-navigate` handed to its pages. */
  #lastPageNavigation: Navigation | null = null;
  /** Whether the "+" popover of addable content is open. */
  #switcherOpen = false;
  /** The reader's choice to expand or fold the page sidebar, read back from the document's view state. */
  #expandedPreference: boolean | null = null;
  readonly #expandedStore = defaultJsonStore(parseExpanded);
  #switcherCloseTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #popovers = new PopoverController(this);
  /**
   * The width the reader gave the wide column of pages (`page-nav="sidebar-wide"`),
   * kept with the document's own view state rather than in its draft: how wide a
   * column suits this reader is how they look at the document, not a change to it.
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
    super();
    // A page's panel opening or closing redraws the floating menu's gear.
    this.addEventListener(PANEL_CHANGE_EVENT, (event) => {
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

  /** The views and boards a page can be added from; an app without them offers no "+". */
  protected pageContents(): readonly PageContent[] {
    return [];
  }

  /** The app's base is only its title, and an untitled app is a whole document. */
  protected override baseOptional(): boolean {
    return true;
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
    this.addEventListener('dpk-comment-targets-change', this.#onPageTargetsChange);
    this.addEventListener('dpk-navigate', this.#onPageNavigate);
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
    this.removeEventListener('dpk-comment-targets-change', this.#onPageTargetsChange);
    this.removeEventListener('dpk-navigate', this.#onPageNavigate);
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
        new CustomEvent('dpk-navigate', {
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
  protected override adoptedComponentProviders(): ComponentSnapshot['providers'] {
    return this.#pages().flatMap((page) => page.componentSnapshot?.providers ?? []);
  }

  /** Each page owns its side panel; the app has none of its own. */
  protected override get ownsPanel(): boolean {
    return false;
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
  protected override settingsPanelHost(): PanelHost | null {
    const active = this.navigation[PAGE_KEY];
    const page = active === undefined ? undefined : this.#pageOf(active);
    return page === undefined ? null : ownPanelHost(page);
  }

  #pages(): readonly PageElementLike[] {
    return Array.from(this.children).filter(isPageElement);
  }

  /** The pages written in the app's markup, apart from the ones the app made for the draft. */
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

  /** Reads the document's base again: a page became renderable, or the markup's pages changed. */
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
   * The definitions of the views and boards a page can be added from, in the
   * app's language. A definition is read from an element of its own, never
   * connected, since each entry bundles its own copy.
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

  /** A content's definition, read from an element of its own; `undefined` while its entry is not loaded. */
  #definitionFor(kind: 'view' | 'board', name: string, locale: Locale): AnyDefinition | undefined {
    const tag = `${kind === 'view' ? 'dpk-view' : 'dpk-board'}-${name}`;
    if (customElements.get(tag) === undefined) return undefined;
    const element = document.createElement(tag);
    element.setAttribute('lang', locale);
    const definition: unknown = 'definition' in element ? element.definition : undefined;
    return isDefinition(definition) ? definition : undefined;
  }

  /**
   * The contents the "+" menu offers: those the catalog does not mark
   * unaddable, whether or not their entry is loaded. A view and a board each
   * live in an entry that is a sibling of the running one, so a pick can load
   * it ([`template-loader.ts`](template-loader.ts)).
   */
  #addableContents(): readonly PageContent[] {
    return this.pageContents().filter((content) => content.addable !== false && this.#reachable(content));
  }

  /** Whether the content's entry can be loaded now: it is here, or it is one of the running entry's siblings. */
  #reachable(content: PageContent): boolean {
    const tag = `${content.kind === 'view' ? 'dpk-view' : 'dpk-board'}-${content.name}`;
    if (customElements.get(tag) !== undefined) return true;
    const entryUrl = announcedEntryUrl();
    return content.kind === 'view'
      ? siblingEntryUrl(content.name, entryUrl) !== null
      : boardEntryUrl(entryUrl) !== null;
  }

  /**
   * The clicked content's definition, loading its entry first when its element
   * is not registered yet — every entry of one version ships as a sibling of
   * the running one ([ADR](../../../dev-docs/adr/20260920_per-template-entries.md)),
   * so an app that loaded any entry can still reach another view's entry or
   * `boards.js` by URL. Concurrent clicks for the same entry share one import.
   */
  async #ensureContent(content: PageContent): Promise<AnyDefinition | undefined> {
    const locale = this.locale;
    const found = this.#definitionFor(content.kind, content.name, locale);
    if (found !== undefined) return found;
    const entryUrl = announcedEntryUrl();
    const url = content.kind === 'view' ? siblingEntryUrl(content.name, entryUrl) : boardEntryUrl(entryUrl);
    if (url === null) return undefined;
    // One import per entry: every board shares `boards.js`, every view its own.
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

  /** Resolves the clicked content's definition (loading it first if needed) and adds a page of it. */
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

  /** The draft starts once every page is upgraded and has read its own base. */
  protected override pendingStart(): Promise<void> | null {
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
  protected override draftSettled(): boolean {
    return this.#pagesReady && this.#markupPages().every((page) => this.#ready.get(page) === true);
  }

  #whenPagesReady(): Promise<void> {
    return customElements
      .whenDefined('dpk-page')
      .then(() => Promise.all(this.#pages().map((page) => page.ready)))
      .then(() => undefined);
  }

  /**
   * Pages may come and go after the app started (a page streamed in, a page
   * taken out). The app's base is re-read from the pages its markup now
   * holds, so the work on a page that is gone turns stale instead of
   * vanishing. The pages the app makes for the draft are not its base.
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
  protected override scriptOf(selector: string): Element | null {
    return this.querySelector(`:scope > ${selector}`);
  }

  /** The app asks its own questions and those of every page its markup holds. */
  protected override readGrill(): Grill {
    const own = super.readGrill();
    const asking = this.#askingPages();
    this.#askingIds = this.#idsOf(asking);
    return pageGrill(
      own,
      asking.map((page) => {
        const id = this.#nameOf(page);
        return {
          page: id,
          grill: this.parseGrillScript(page.content?.querySelector(PAGE_GRILL_SELECTOR) ?? null, `@${id}`),
        };
      }),
    );
  }

  /** The pages of the markup the draft still holds; a page it removed asks nothing. */
  #askingPages(): readonly PageElementLike[] {
    const pages = this.#markupPages();
    if (!this.#started) return pages;
    const inLayout = new Set(this.api.state.layout.map((entry) => entry.id));
    return pages.filter((page) => inLayout.has(this.#nameOf(page)));
  }

  protected override grillRefsOf(mark: Element, token: string): readonly string[] {
    return refCandidates(token, pageOfMark(mark));
  }

  /** The page fills the main column; a page scrolls or pans inside itself. */
  protected override get mainLayout(): 'flow' | 'fill' {
    return 'fill';
  }

  protected override buildBrief(snapshot: ViewSnapshot<AppState>): string {
    const specs = snapshot.state.layout.flatMap((entry): PageSpec[] => {
      const definition = this.#definitionOf(entry);
      return definition === undefined ? [] : [{ id: entry.id, label: entry.label, definition }];
    });
    return withPages(super.buildBrief(snapshot), pagesSection(specs, snapshot.actions));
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
    const next = !this.#expanded();
    this.#expandedPreference = next;
    const key = this.persistKey;
    if (key !== null) this.#expandedStore.write(`${key}:page-nav-expanded`, next);
    if (!next) this.#closeSwitcher();
    this.requestUpdate();
  }

  /** The sidebar names the document; the main column starts with the page. */
  protected override renderTitle(): typeof nothing {
    return nothing;
  }

  /** The sidebar of pages holds the notices, the settings and the theme, unless the author asked for none. */
  protected override get pageControlsInSidebar(): boolean {
    return this.#hasPageColumn(this.#addableContents());
  }

  #hasPageColumn(addable: readonly unknown[]): boolean {
    return this.#nav() !== 'none' && (this.api.state.layout.length > 0 || addable.length > 0);
  }

  protected override renderRegions(context: ViewRenderContext<AppState>): ShellRegions {
    // The pages themselves and, unless the author asked for none, the sidebar of them.
    const expanded = this.#expanded();
    const main = html`<div
      class="dpk-app-body"
      ?data-resizing=${expanded && this.#pageListWidth.dragging}
      style=${`--dpk-page-list-width: ${this.#pageListWidth.width}px`}
    >
      ${this.#renderPageColumn(context, expanded)}
      <div class="dpk-app-pages" data-dpk-pick="content"><slot @slotchange=${() => this.#onPagesChange()}></slot></div>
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
    const nav = renderRail(this.#pageTabs(context, messages), messages, this.#pageIntents(messages), expanded, {
      title: this.definition.title(context.state),
      controls: this.renderPageControls(),
    });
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

  /** One tab (or row) per page of the app's state, each carrying its part of the draft's count. */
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
        ...(selected
          ? { rename: { label: messages.renamePage, commit: (name: string) => this.#renamePage(entry.id, name) } }
          : {}),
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

  /** What a tab does: switch to it (following the focus when a key moved there), and add a page from the "+". */
  #pageIntents(messages: AppMessages): RailIntents {
    const addable = this.#addableContents();
    return {
      toggle: () => this.#toggleExpanded(),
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
   * The edge the reader drags (or focuses and moves with the arrow keys) to give
   * the wide column its width: the shell's sidebar edge, over this column.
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

  /** The page's own name, dispatched like any other change of the draft. */
  #renamePage(id: string, name: string): void {
    this.dispatch({ type: 'RENAME_PAGE', target: APP_WIDE_TARGET, payload: { page: id, label: name } });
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
   * The active page content's sections, after the kit's `display` section: a
   * page's settings belong to the content the page holds, and only that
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
   * The active page content's switches, flipped on that content rather than on
   * the app: a page's settings are a change of the page's own part of the
   * draft, exactly as its template dispatches them on its own.
   */
  protected override settingsSwitches(context: ViewRenderContext<AppState>): SettingsSwitches | null {
    const entry = this.#activeEntry(context.state, context.navigation);
    const page = entry === undefined ? undefined : this.#pageOf(entry.id);
    if (entry === undefined || page === undefined) return null;
    const settings = page.definition.settings?.(context.state.pages[entry.id]);
    if (settings === undefined || settings.items.length === 0) return null;
    return { settings, flip: (input) => void page.api.dispatch(input) };
  }

  /** The page element of one entry, once it is there. */
  #pageOf(id: string): PageElementLike | undefined {
    return this.#pages().find((element) => this.#nameOf(element) === id);
  }

  /** The content of the page the reader is on, whose settings the panel shows. */
  #settingsContent(context: ViewRenderContext<AppState>): SettingsContent | null {
    const entry = this.#activeEntry(context.state, context.navigation);
    const content = (entry === undefined ? undefined : this.#pageOf(entry.id))?.content ?? null;
    return isSettingsContent(content) ? content : null;
  }

  /**
   * A page's label in the switcher: its own, given one, or else a fallback
   * that is never the content's name — the app's title for the first page,
   * an ordinal for the rest, since only the first can stand for the document.
   */
  #switcherLabel(entry: PageEntry, index: number, title: string): string {
    const definition = this.#definitionOf(entry);
    const isContentName = definition !== undefined && entry.label === definition.label;
    if (!isContentName) return entry.label;
    return index === 0 ? title : appMessages(this.locale).pageFallback(index + 1);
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
   * A page the draft added is taken back with everything the draft says about
   * it; a page of the app's markup leaves through a change of the draft, so
   * the agent takes it out.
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
    // The page is gone, so is everything the draft said about it: its own
    // actions, and the app-wide ones that name it (a rename targets no page
    // in its target, only in its payload).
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

  /**
   * Makes the pages the draft added and drops the ones it no longer adds,
   * shows the active page, and gives each page its part of the draft and a
   * chance to read the app's navigation, theme and language again.
   */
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
    let handed = false;
    for (const page of this.#pages()) {
      const id = this.#nameOf(page);
      page.hidden = id !== active || !inLayout.has(id);
      if (!this.#isReady(page)) continue;
      if (this.#mirrored.get(page) !== actions) {
        this.#mirrored.set(page, actions);
        page.controller.replaceActions(sliceOf(actions, id));
        handed = true;
      }
      page.refreshContent();
      page.deliver();
    }
    // The settings show the active page's own sections, and they read that
    // page's state — which the page only takes in here, after this render drew
    // the settings. One more render of the app, with the page's fresh state, is
    // what makes an edit inside the open settings show itself (a status it
    // just added, a name it just changed) instead of waiting for a reopen.
    if (handed && this.settingsShown) this.requestUpdate();
  }

  /** An element for a page the draft added; it starts from its content's empty base. */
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
