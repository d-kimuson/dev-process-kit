import { LitElement, html, nothing, type CSSResultGroup, type PropertyDeclarations, type TemplateResult } from 'lit';
import { safeParse } from 'valibot';

import type { HandoffOutcome } from './claude-handoff';
import type { Locale } from './i18n';
import type {
  BoundSettingsSection,
  SettingsSection,
  ViewApi,
  ViewSnapshot,
  ShellRegions,
  ViewRenderContext,
} from './shell/contracts';
import type {
  ActionInput,
  BatchDispatchOutcome,
  ActionTarget,
  DispatchOutcome,
  Navigation,
  NavigationPatch,
  ViewDefinition,
  ValidationIssue,
} from './types';

import { isApplePlatform } from '../lib/dom/platform';
import { revealWithin } from '../lib/dom/scroll';
import { COMMENT_ACTION, serializeDraft } from './action';
import { EMPTY_ADDRESSED } from './addressed';
import { CHANGES_ATTRIBUTE, jumpOf, type ChangeEntry } from './changes';
import { hasCheckedTargets } from './check-mode';
import { parseColorScheme } from './color-scheme';
import { componentCommentSubmissionSchema } from './comment-targets';
import { ConfirmDialogController, type ConfirmDialogOptions } from './confirm-dialog/controller';
import { ContextMenuController } from './context-menu/controller';
import { contextMenuMessages } from './context-menu/messages';
import { contextMenuStyles } from './context-menu/styles';
import { DraftController } from './controller';
import { dialogStyles } from './dialog/styles';
import { componentElementActionSchema, type ComponentSnapshot } from './element-actions';
import { findNodeTarget, locateNode } from './element-comment/locator';
import { ELEMENT_COMMENT_STATE_EVENT, type ElementCommentSurface } from './element-comment/surface';
import { NODE_TARGET_TYPE, nodeTargetId, nodeTargetLabel, pickedElement } from './element-comment/target';
import { withNodeTargets } from './element-comment/targets';
import { buildAgentBrief } from './export';
import {
  answerCounts,
  answerGrill,
  EMPTY_GRILL,
  GRILL_ATTRIBUTE,
  GRILL_TARGET_TYPE,
  isAnswerAction,
  nextOpenQuestion,
  parseGrill,
  type AnswerPayload,
  type Grill,
} from './grill';
import { presentDock, type DockViewModel } from './handoff-dock';
import {
  iconChecklist,
  iconComment,
  iconHistory,
  iconMoon,
  iconQuestion,
  iconSun,
  brandMark,
  iconPointer,
} from './icons';
import { defineLayoutElements, type DpkInternalLayoutSidebar } from './layouts/index';
import {
  DEFAULT_SIDEBAR_LAYOUT,
  DEFAULT_SIDEBAR_PANE,
  type SidebarLayout,
  type SidebarSide,
} from './layouts/sidebar/model';
import { coreMessages, type CoreMessages } from './messages';
import { EMPTY_NAVIGATION, formatHash, parseHash, patchNavigation } from './navigation';
import { inDraftPage, pageAround, pageDeliveryOf, pageHostOf, pageNameOf, type PageHost } from './page/host';
import { pageNavigation, pagePatchFor } from './page/navigation';
import { pageLocalRef, pageLocalTarget, resolvePageTarget } from './page/page-target';
import { PANEL_HOST, panelHostOf, type PanelDetail, type PanelHost } from './panel/host';
import {
  isReviewSection,
  parsePanelMode,
  type DetailIntent,
  type ReviewSectionName,
  type ReviewTab,
} from './panel/model';
import { PanelOwner } from './panel/owner';
import { defaultStorage, defaultStorageKey, MemoryDraftStorage, type DraftStorage } from './persistence';
import { PopoverController } from './popover-controller';
import { SelectController } from './select/controller';
import { createViewApi, renderContextOf, snapshotOf, type ViewFacadeSource } from './shell/api';
import { BaseDataController, type BaseRead } from './shell/base-data';
import { ChangeNoticeController } from './shell/change-notice-controller';
import {
  NOTICE_LIST_ID,
  renderNoticeBell,
  renderNoticeList,
  renderNoticeToasts,
  type NoticeIntents,
} from './shell/change-notices';
import { collectCheckBindings, CheckModeBadgeController } from './shell/check-mode-badges';
import { CheckModeController } from './shell/check-mode-controller';
import { ClaudeHandoffController } from './shell/claude-handoff-controller';
import { ColorSchemeController } from './shell/color-scheme-controller';
import {
  assignElementActions,
  assignElementComments,
  findComponentProviders,
  readComponentSnapshot,
} from './shell/comment-targets';
import { menuClearanceOf, type MenuArea } from './shell/floating-menu';
import { FloatingMenuController } from './shell/floating-menu-controller';
import { floatingMenuStyles, renderFloatingMenu } from './shell/floating-menu-view';
import { collectBadges, GrillBadgeController } from './shell/grill-badges';
import {
  openQuestionOf,
  presentGrillPanel,
  renderGrillPanel,
  type GrillPanelIntents,
  type GrillRoundSelection,
} from './shell/grill-panel';
import { HandoffDockController } from './shell/handoff-dock-controller';
import { HoverCardController } from './shell/hover-card-controller';
import { LocaleChoiceController } from './shell/locale-choice-controller';
import { LogPopoverController } from './shell/log-popover-controller';
import { readNavigationFromHash, writeNavigationToUrl } from './shell/navigation';
import { PreviewRouter } from './shell/preview-router';
import { defineReadingStyles } from './shell/reading-styles';
import { askToShow, findTarget, highlightTarget, isShown, markedTargetRefs, revealTarget } from './shell/reveal';
import {
  renderSettingsTrigger,
  SETTINGS_DISPLAY_SECTION,
  type SettingsAppearance,
  type SettingsSwitches,
  type SettingsTriggerIntents,
} from './shell/settings-panel';
import { chromeStyles } from './shell/styles';
import { LEGACY_MEMO_SLOT, SUPPLEMENT_SLOT, supplementStyles } from './shell/supplements';
import { TextRecoveryController } from './shell/text-recovery-controller';
import { TextSubmitChoiceController } from './shell/text-submit-choice-controller';
import { renderUndoRedo, UndoRedoKeyboardController, type UndoRedoIntents } from './shell/undo-redo';
import { syncStatusLabel } from './sync/label';
import { requestDraftSync } from './sync/request';
import { parseTargetRef, targetRef, toTarget } from './target';
import { TEXT_SUBMIT_KEYS, textSubmitKeyLabel } from './text-submit';
import { TextSubmitKeyController } from './text-submit-controller';
import { FRAMEWORK_VERSION } from './version';

/** Base data is the JSON child that is neither the change log nor the questions. */
const BASE_SELECTOR = `script[type="application/json"]:not([${CHANGES_ATTRIBUTE}]):not([${GRILL_ATTRIBUTE}])`;
const GRILL_SELECTOR = `script[type="application/json"][${GRILL_ATTRIBUTE}]`;
/** Frames to wait for a target to render after navigating to it. */
const REVEAL_FRAMES = 30;
const NOTICE_LIST_SIZE = { width: 360, height: 480 };
const LOG_ID = 'dpk-log';

const isPopoverOpen = (element: Element): boolean => {
  try {
    return element.matches(':popover-open');
  } catch {
    return false;
  }
};

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** A badge's text, or none for a count of zero. */
const countOf = (count: number): string | null => (count > 0 ? String(count) : null);

type ReviewSection = ReviewSectionName;

/**
 * The element that owns the page's chrome, as a board's `openSettings` reaches
 * it — structural, because the element found up the tree has its own state
 * type and only the settings entry point is used.
 */
export type SettingsRoot = {
  readonly board: string | null;
  openSettings(sectionId?: string): void;
};

/**
 * The page-chrome owner above `element` whose settings a board opens: the
 * closest enclosing view or app, or `null` for a board with no page around it.
 * A board is not a `ViewElement`, so it reaches the owner through this.
 */
export const settingsRootOf = (element: Element): SettingsRoot | null => {
  let node: Node | null = element.parentNode;
  while (node !== null) {
    if (node instanceof ViewElement && node.board === null) return node;
    node = node.parentNode;
  }
  return null;
};

/** An element that adds sections to the settings of the page root it sits in (a board). */
const hostsSettingsSections = (
  element: Element,
): element is Element & { readonly settingsSections: readonly BoundSettingsSection[] } =>
  'settingsSections' in element && Array.isArray(element.settingsSections);

/** The part of the shell a badge layer lies over. */
type BadgeRegion = 'main' | 'sidebar';

export abstract class ViewElement<S> extends LitElement {
  static override styles: CSSResultGroup = [
    chromeStyles,
    contextMenuStyles,
    dialogStyles,
    floatingMenuStyles,
    supplementStyles,
  ];

  /**
   * Annotated so subclasses may declare their own reactive state without having
   * to repeat the shell's attributes.
   */
  static override properties: PropertyDeclarations = {
    storageKey: { type: String, attribute: 'storage-key' },
    storage: { type: String },
    hash: { type: String },
    notes: { type: String },
    theme: { type: String },
    panel: { type: String, reflect: true },
    reviewSection: { state: true },
    logOpen: { state: true },
  };

  /** `storage-key="..."` overrides the default LocalStorage key. */
  declare storageKey: string | null;
  /** `storage="off"` disables persistence entirely. */
  declare storage: string | null;
  /**
   * `hash="off"` leaves `location.hash` alone: the view neither reads it on
   * start nor writes it on navigation or action, for a view embedded where the
   * hash belongs to something else (a catalog's routing, the page around a
   * video). Absent (or any other value) keeps the hash as every view always had it.
   */
  declare hash: string | null;
  /**
   * Review visibility. It is closed by default and reached through the review
   * comments, activity log and questions buttons; `notes="on"` (or
   * `"comments"`) opens the side panel on the review comments on load,
   * `notes="questions"` on the page's questions, and `notes="changes"` opens
   * the activity log beside the floating menu.
   */
  declare notes: string | null;
  /**
   * `theme="light|dark"` fixes the default palette. Without it the page follows
   * `<html data-theme>`, then the OS preference; the menu toggle overrides
   * either for this reader.
   */
  declare theme: string | null;
  /**
   * `panel="open"` opens the side panel on a first visit, `panel="none"`
   * offers none; absent (`auto`), it opens when the reader opens it or an
   * element. The reader's own open or close wins on later visits.
   */
  declare panel: string | null;
  /**
   * The part of the review the side panel shows: what the page asks the
   * reader, or what they asked the agent to fix.
   */
  declare reviewSection: ReviewSection;
  /** Whether the activity log floats beside the floating menu. */
  declare logOpen: boolean;
  /** The questions the page asks (`script[data-dpk-grill]`), read apart from the base data. */
  #grill: Grill = EMPTY_GRILL;
  #grillError: string | null = null;
  /** The question unfolded in the questions panel, and the round it shows. */
  #grillOpen: string | null = null;
  #grillRound: GrillRoundSelection = 'current';
  /** The question whose own-words box takes focus after the next render. */
  #focusFreeText: string | null = null;
  /** The question last scrolled to, so the list only moves when the reader opens another. */
  #revealedQuestion: string | null = null;
  readonly #grillBadges: GrillBadgeController;
  readonly #checkBadges: CheckModeBadgeController;
  #grillPanelIntents: GrillPanelIntents = {
    open: (questionId) => this.#openQuestion(questionId),
    answer: (questionId, payload) => this.#answer(questionId, payload),
    next: (questionId) => this.#advance(questionId),
    pickRound: (round) => {
      this.#grillRound = round;
      this.#revealedQuestion = null;
      this.requestUpdate();
    },
  };
  #notesInitialized = false;
  #previewRouter = new PreviewRouter(this);
  #colorScheme = new ColorSchemeController(this, () => this.storage !== 'off' && this.storage !== 'memory');
  #claude = new ClaudeHandoffController(this);
  #dock = new HandoffDockController(this);
  #textRecovery = new TextRecoveryController(this, {
    persist: () => this.storage !== 'off' && this.storage !== 'memory',
    storageKey: () => `${this.storageKey ?? defaultStorageKey(this.#persistedName)}:unsent-text`,
  });
  /** The latest "Show" still waiting for its target; earlier ones give up. */
  #showing: symbol | null = null;
  #notices = new ChangeNoticeController(this, {
    persist: () => this.storage !== 'off' && this.storage !== 'memory',
    storageKey: () => this.storageKey ?? defaultStorageKey(this.definition.name),
    inside: (path) =>
      path.some(
        (node) => node instanceof Element && (node.id === NOTICE_LIST_ID || node.classList.contains('dpk-bell')),
      ),
    show: (entry) => void this.#showChange(entry),
    // A page's content draws no shell, so it cannot show notices of its own.
    ignored: () => this.#boardId !== null,
    // The log may arrive after the draft starts (streaming HTML).
    read: (log) => this.#controller?.setAddressed(log.addressed ?? EMPTY_ADDRESSED),
  });
  readonly #noticeIntents: NoticeIntents = {
    toggleList: () => this.#notices.toggleList(),
    openList: () => this.#notices.send({ kind: 'open-list' }),
    show: (key) => this.#notices.show(key),
    dismiss: (key) => this.#notices.send({ kind: 'close-toast', key }),
    readAll: () => this.#notices.send({ kind: 'read-all' }),
    pause: (hold) => this.#notices.pause(hold),
    resume: (hold) => this.#notices.resume(hold),
  };
  /**
   * Check Mode: reader-only, never part of the draft (`./check-mode.ts`).
   * Reuses the change log already parsed by `#notices` to tell a checked
   * target apart from one changed since.
   */
  #checkMode = new CheckModeController(this, {
    persist: () => this.storage !== 'off' && this.storage !== 'memory',
    storageKey: () => this.storageKey ?? defaultStorageKey(this.definition.name),
    log: () => this.#notices.log,
  });
  /**
   * The reader's element comment mode: on while they pick elements of the page
   * and write a comment on each. Ephemeral view state, never part of the draft.
   */
  #elementCommentOn = false;
  /** Confirms before Check Mode's "off" clears every mark; see `./confirm-dialog/controller.ts`. */
  readonly #confirmDialog = new ConfirmDialogController(this);
  readonly #popovers = new PopoverController(this);
  /** The right-click menu: attaches its own `contextmenu` listener on this element, see `./context-menu/controller.ts`. */
  readonly #contextMenu = new ContextMenuController(this, {
    state: () => this.controller.derivation.state,
    messages: () => contextMenuMessages(this.locale),
    // A page content leaves the menu to the element that owns the page's chrome.
    enabled: () => this.#boardId === null,
  });
  /** The category the settings dialog shows; the one `openSettings` asked for until the reader picks another. */
  #settingsSection: string = SETTINGS_DISPLAY_SECTION;
  /** Whether the settings dialog is open. Viewing state, never part of the draft. */
  #settingsOpen = false;
  readonly #undoRedoIntents: UndoRedoIntents = {
    undo: () => this.controller.undo(),
    redo: () => this.controller.redo(),
  };
  /**
   * The reader's spot for the floating menu, kept per content. It is this
   * reader's view state: never part of the draft, and forgotten with the page
   * when the page keeps its state in memory or turns storage off.
   */
  readonly #floatingMenu = new FloatingMenuController(this, {
    surface: () => this.renderRoot.querySelector<HTMLElement>('.dpk-floating-menu'),
    area: () => this.#menuArea(),
    persistKey: () => (this.storage === 'off' || this.storage === 'memory' ? null : this.#persistedName),
  });
  constructor() {
    super();
    this.logOpen = false;
    // A hover card the CSS draws for a button beside the window's edge is
    // measured here and nudged back inside: the stylesheet decides where it
    // goes, and this only keeps it in view.
    new HoverCardController(this);
    new LogPopoverController(this, {
      surface: () => this.renderRoot.querySelector<HTMLElement>(`#${LOG_ID}`),
      anchor: () => this.renderRoot.querySelector('.dpk-floating-menu'),
      trigger: () => this.renderRoot.querySelector('.dpk-review-toggle[data-section="changes"]'),
      open: () => this.logOpen,
      close: () => {
        this.logOpen = false;
      },
    });
    // Badges are derived from the DOM (the author's markup, and the shadow roots
    // a diagram renders into), so they are collected once the render that
    // draws their marks has landed: during it, the marks are the last render's.
    // A board's marks are the page's, collected by the page.
    this.#grillBadges = new GrillBadgeController(this, {
      active: () => this.#grill.questions.length > 0,
      bindings: () =>
        this.#boardId !== null || !this.#controller
          ? []
          : collectBadges(
              this,
              this.#grill,
              this.derivation.answers,
              this.notesOpen && this.#review?.host.section === 'questions'
                ? openQuestionOf(this.#grill, this.#grillOpen)
                : null,
              (mark, token) => this.grillRefsOf(mark, token),
            ),
      open: (questionId) => this.#openQuestion(questionId),
      labelOf: (binding) => coreMessages(this.locale).grillOpen(`${binding.ref} · ${binding.title}`),
      gutterOf: (target) => this.contains(target) && this.#badgeRegionOf(target) === 'main',
    });
    this.#checkBadges = new CheckModeBadgeController(this, {
      active: () => this.#checkMode.enabled,
      bindings: () =>
        this.#boardId !== null ? [] : collectCheckBindings(this, this.#checkMode.state, this.#notices.log),
      onToggle: (ref) => this.#checkMode.toggle(ref),
      labelOf: (status) => {
        const messages = coreMessages(this.locale);
        return status === 'checked'
          ? messages.checkModeChecked
          : status === 'stale'
            ? messages.checkModeStale
            : messages.checkModeUnchecked;
      },
    });
  }

  /**
   * The template in one language. Called again whenever the locale changes:
   * on connect, and when the reader picks a language in the floating menu.
   */
  protected abstract definitionFor(locale: Locale): ViewDefinition<S>;

  readonly #roundSelect = new SelectController(this);
  #localeChoice = new LocaleChoiceController(
    this,
    () => this.storage !== 'off' && this.storage !== 'memory',
    () => this.#boardId === null,
    () => {
      this.#controller?.setTemplate(this.definition);
      this.#controller?.setGrill({ grill: this.#grill, locale: this.locale });
    },
  );
  /** The page's text-submit key: read and persisted by the page, followed by every element that shows it. */
  #textSubmitChoice = new TextSubmitChoiceController(
    this,
    () => this.storage !== 'off' && this.storage !== 'memory',
    () => this.#boardId === null,
  );
  #textSubmit = new TextSubmitKeyController(this);
  #definition: { readonly locale: Locale; readonly value: ViewDefinition<S> } | undefined;

  #controller: DraftController<S> | undefined;
  #navigation: Navigation = EMPTY_NAVIGATION;
  /** The comment the review rail's composer is writing, and the words it is about. */
  #pendingComment: { readonly target: string; readonly quote: string | null } | null = null;
  readonly #listeners = new Set<(snapshot: ViewSnapshot<S>) => void>();
  /**
   * The base JSON: read on start, re-read when the element gains or is given a
   * different one, and the single source of the banner that reports it
   * ([`base-data.ts`](shell/base-data.ts)).
   */
  readonly #baseData = new BaseDataController<S>({
    host: this,
    name: () => `<${this.tagName.toLowerCase()}>`,
    script: () => this.scriptOf(BASE_SELECTOR),
    parse: (input) => this.definition.parseBase(input),
    empty: () => this.definition.emptyBase(),
    optional: () => this.baseOptional(),
    onChange: (read) => this.#onBaseRead(read),
  });
  #unsubscribe: (() => void) | undefined;
  #targetObserver: MutationObserver | undefined;
  #providers: readonly Element[] = [];
  /** What this root announced last, so a snapshot that did not move announces nothing. */
  #componentSignature = '';
  #resolveReady: (() => void) | undefined;
  #readyPromise: Promise<void> = new Promise<void>((resolve) => {
    this.#resolveReady = resolve;
  });
  #resolveStarted: (() => void) | undefined;
  readonly #startedPromise: Promise<void> = new Promise<void>((resolve) => {
    this.#resolveStarted = resolve;
  });
  #api: ViewApi<S> | undefined;
  /**
   * The id this template has as a board of `<dpk-page>`, or `null` when it is
   * the page root itself. A board renders its regions and nothing of the
   * shell; its draft, hash and review belong to the page.
   */
  #boardId: string | null = null;
  /** The locale the board's controller was last given, so a pick on the page reaches it. */
  #boardLocale: Locale | undefined;
  /** Undo/redo shortcuts belong to the page as a whole, not to any one board; created once. */
  #undoRedoKeyboardReady = false;
  /**
   * The side panel of a standalone view: its author's sections (`slot="panel"`,
   * the supplements, and the deprecated `slot="aside"`) in the order written,
   * and the detail its boards hand it. A
   * page's content has none: the page owns the panel.
   */
  readonly #panel = new PanelOwner(this, {
    persistKey: () => this.persistKey,
    mode: () => (this.ownsPanel ? parsePanelMode(this.panel) : 'none'),
    locale: () => this.locale,
    sections: () =>
      this.ownsPanel
        ? Array.from(this.children).filter(
            (child) =>
              (child.localName === 'dpk-panel-section' && child.getAttribute('slot') === 'panel') ||
              child.getAttribute('slot') === SUPPLEMENT_SLOT ||
              child.getAttribute('slot') === 'aside',
          )
        : [],
  });

  // ---------------------------------------------------------------- lifecycle

  /** The reader's pick from the floating menu, else the closest `lang`. */
  get locale(): Locale {
    return this.#boardHost()?.locale() ?? this.#localeChoice.locale;
  }

  /**
   * Where the reader's own view state of this element is kept — the side
   * panel, the width of a column, the spot of the menu: the document's
   * `storage-key`, else the content's own. `null` while the reader keeps that
   * state in memory or turns storage off, so it lasts this page load only.
   */
  protected get persistKey(): string | null {
    if (this.storage === 'off' || this.storage === 'memory') return null;
    return this.storageKey ?? defaultStorageKey(this.definition.name);
  }

  get definition(): ViewDefinition<S> {
    const locale = this.locale;
    if (this.#definition?.locale !== locale) {
      this.#definition = {
        locale,
        value: withNodeTargets(this.definitionFor(locale), coreMessages(locale)),
      };
    }
    return this.#definition.value;
  }

  /**
   * `definition`, extended with what this board's own components registered
   * and the questions it asks — the same extension the controller derives
   * with internally. A page delegates to a board's targets through this one,
   * not the raw `definition`, or a component-registered target (`element:…`)
   * would never match and read as `target-missing` forever. Falls back to
   * the raw definition before the controller exists (a board may render once
   * before its draft starts).
   */
  get liveDefinition(): ViewDefinition<S> {
    return this.#controller?.definition ?? this.definition;
  }

  // ---------------------------------------------------------------- panel

  /**
   * Whether this element owns a side panel: a standalone view does; a page's
   * content leaves it to its page, and the app to its pages.
   */
  protected get ownsPanel(): boolean {
    return this.#boardId === null;
  }

  /** The boards inside reach the panel through this (see `panelHostOf`). */
  get [PANEL_HOST](): PanelHost | null {
    return this.ownsPanel ? this.#panel : null;
  }

  /** Whether the side panel is open. Setting it opens or closes it, as the reader would. */
  get panelOpen(): boolean {
    return this.#panel.isOpen;
  }

  set panelOpen(open: boolean) {
    this.#panel.setOpen(open);
  }

  /** The name of the section the panel shows (`detail` for the selected element's detail). */
  get panelSection(): string {
    return this.#panel.section;
  }

  /** Opens the side panel, on `section` when given. */
  openPanel(section?: string): void {
    this.#panel.open(section);
  }

  closePanel(): void {
    this.#panel.setOpen(false);
  }

  /** The panel this view's selection's detail goes to (its own, or its page's), once found. */
  #detailHost: PanelHost | null = null;
  #withdrawDetail: (() => void) | null = null;
  /** The key of the detail the panel was last handed, to tell a new selection from a re-render. */
  #detailKey: string | null = null;
  #openDetail = false;

  /** Whether this view shows its selection's detail in the side panel. */
  protected get providesPanelDetail(): boolean {
    return false;
  }

  /** The detail the side panel shows for this view's selection, or `null` when nothing is selected. */
  protected renderPanelDetail(_context: ViewRenderContext<S>): PanelDetail | null {
    return null;
  }

  /**
   * How a newly selected element reaches the panel: `open` for a view whose
   * selection is only ever the reader's explicit pick (a click, a link).
   */
  protected get panelDetailIntent(): DetailIntent {
    return 'select';
  }

  /** Opens the panel on the selection's detail after the next render, even when the selection stays the same. */
  protected openPanelDetail(): void {
    this.#openDetail = true;
    this.requestUpdate();
  }

  /** Hands the panel the detail of this render: a new element with its intent, the same one as a refresh. */
  #syncPanelDetail(): void {
    const host =
      this.providesPanelDetail && this.#controller ? (this.ownsPanel ? this.#panel : panelHostOf(this)) : null;
    if (host !== this.#detailHost) {
      this.#withdrawDetail?.();
      this.#detailHost = host;
      this.#withdrawDetail = host?.provideDetail(this) ?? null;
      this.#detailKey = null;
    }
    if (host === null) return;
    const detail = this.renderPanelDetail(this.#renderContext());
    const key = detail?.key ?? null;
    const open = this.#openDetail;
    this.#openDetail = false;
    if (key === this.#detailKey && !open) {
      host.showDetail(this, detail, 'refresh');
      return;
    }
    this.#detailKey = key;
    host.showDetail(this, detail, open ? 'open' : this.panelDetailIntent);
  }

  /** The panel the chrome's review and section launchers use: its own, or (for the app) the page shown's. */
  protected settingsPanelHost(): PanelHost | null {
    return this.ownsPanel ? this.#panel : null;
  }

  /** Whether the settings dialog is open. */
  protected get settingsShown(): boolean {
    return this.#settingsOpen;
  }

  /** The panel this element's review is handed to, and the last open state and section it drew the menu for. */
  #review: { readonly host: PanelHost; readonly withdraw: () => void; seen: string } | null = null;
  /** The review was asked open (the `notes` attribute, a comment request) before the panel could show it. */
  #reviewOpenPending = false;

  /** Whether the side panel shows a part of the review. */
  get notesOpen(): boolean {
    const host = this.#review?.host;
    return host !== undefined && host.isOpen && isReviewSection(host.section);
  }

  set notesOpen(open: boolean) {
    if (open) {
      this.#reviewOpenPending = true;
      this.requestUpdate();
      return;
    }
    this.#reviewOpenPending = false;
    if (this.notesOpen) this.#review?.host.close();
  }

  /** Hands the panel this element's review (the chrome's owner only), and redraws it while it shows. */
  #syncReview(): void {
    const host = this.#boardId === null && this.#controller ? this.settingsPanelHost() : null;
    const current = this.#review;
    if (current?.host !== host) {
      current?.withdraw();
      this.#review = host === null ? null : this.#provideReview(host);
    }
    if (host === null) return;
    if (this.#reviewOpenPending) {
      this.#reviewOpenPending = false;
      host.open(this.#reviewSection);
    } else if (this.notesOpen) host.invalidate(this);
  }

  #provideReview(host: PanelHost): { readonly host: PanelHost; readonly withdraw: () => void; seen: string } {
    const review = (): readonly ReviewTab[] => this.#reviewTabs();
    const withdrawReview = host.provideReview(this, {
      get sections(): readonly ReviewTab[] {
        return review();
      },
      render: (section) => this.#renderReviewSection(section),
    });
    const entry = {
      host,
      seen: '',
      withdraw: () => {
        unsubscribe();
        withdrawReview();
      },
    };
    // The menu's review buttons show which part the panel is open on.
    const unsubscribe = host.subscribe(() => {
      const seen = `${host.isOpen}:${host.section}`;
      if (seen === entry.seen) return;
      entry.seen = seen;
      this.requestUpdate();
    });
    return entry;
  }

  /** The review's sections the panel lists: the comments, and the questions while the page asks any. */
  #reviewTabs(): readonly ReviewTab[] {
    const messages = coreMessages(this.locale);
    const { commentCount } = this.reviewCounts(this.#renderContext());
    const counts = answerCounts(this.#grill, this.derivation.answers);
    return [
      { name: 'comments', label: messages.reviewComments, badge: countOf(commentCount) },
      ...(counts.total === 0
        ? []
        : [{ name: 'questions' as const, label: messages.grill, badge: `${counts.answered}/${counts.total}` }]),
    ];
  }

  #renderReviewSection(section: ReviewSectionName): TemplateResult {
    const context = this.#renderContext();
    if (section === 'questions')
      return html`<dpk-internal-layout-review
        .content=${this.#renderQuestions(context.actions.length)}
      ></dpk-internal-layout-review>`;
    return this.renderReviewPanel(context, section, { headless: true });
  }

  /** The standalone view's body, with its side panel beside the main column. */
  #renderPanelFrame(body: TemplateResult): TemplateResult {
    if (!this.ownsPanel) return body;
    return html`<dpk-internal-layout-panel class="dpk-panel-frame" .owner=${this.#panel}>
      ${body}
      <slot name="panel" slot="sections"></slot>
      <slot name=${SUPPLEMENT_SLOT} slot="sections"></slot>
      <slot name="aside" slot="sections"></slot>
    </dpk-internal-layout-panel>`;
  }

  override connectedCallback(): void {
    // The shell is drawn with the layouts; whichever entry loaded the template, they are there.
    defineLayoutElements();
    defineReadingStyles();
    this.#boardId = pageNameOf(this);
    this.toggleAttribute('data-dpk-page-content', this.#boardId !== null);
    if (this.#boardId === null && !this.#undoRedoKeyboardReady) {
      this.#undoRedoKeyboardReady = true;
      new UndoRedoKeyboardController(this, this.#undoRedoIntents);
    }
    super.connectedCallback();
    this.dataset['template'] = this.definition.name;
    if (!this.#notesInitialized) {
      this.#notesInitialized = true;
      this.notesOpen =
        this.notes === 'on' || this.notes === 'open' || this.notes === 'comments' || this.notes === 'questions';
      this.reviewSection = this.notes === 'questions' ? 'questions' : 'comments';
      this.logOpen = this.notes === 'changes';
    }
    this.#start();
    if (this.#boardId === null && this.hashMode !== 'off') window.addEventListener('hashchange', this.#onHashChange);
    this.addEventListener('click', this.#onClick);
    this.addEventListener('dpk-comment-targets-change', this.#refreshCommentTargets);
    this.addEventListener('dpk-comment-request', this.#onCommentRequest);
    this.addEventListener('dpk-comment-submit', this.#onCommentSubmit);
    this.addEventListener(ELEMENT_COMMENT_STATE_EVENT, this.#onElementCommentState);
    this.addEventListener('dpk-element-action', this.#onElementAction);
    if (this.#boardId === null) this.addEventListener('dpk-board-rendered', this.#onBoardRendered);
    this.#targetObserver ??= new MutationObserver(this.#refreshCommentTargets);
    this.#refreshCommentTargets();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // The controller is object-owned, not DOM-owned: facade subscriptions keep
    // working while detached. Only external DOM resources are released here —
    // and a shared draft's session, unless the element was only moved.
    queueMicrotask(() => {
      if (!this.isConnected) this.#controller?.close();
    });
    window.removeEventListener('hashchange', this.#onHashChange);
    this.#review?.withdraw();
    this.#review = null;
    this.#withdrawDetail?.();
    this.#withdrawDetail = null;
    this.#detailHost = null;
    this.removeEventListener('click', this.#onClick);
    this.#baseData.disconnect();
    this.#targetObserver?.disconnect();
    this.removeEventListener('dpk-comment-targets-change', this.#refreshCommentTargets);
    this.removeEventListener('dpk-comment-request', this.#onCommentRequest);
    this.removeEventListener('dpk-comment-submit', this.#onCommentSubmit);
    this.removeEventListener('dpk-element-action', this.#onElementAction);
    this.removeEventListener('dpk-board-rendered', this.#onBoardRendered);
  }

  /**
   * Base data and preview markup are child nodes, and a parser may upgrade the
   * element before appending them. Wait one microtask in that case, then fall
   * back to `emptyBase()` so a genuinely empty element still renders.
   */
  #start(attempt = 0): void {
    if (this.#controller) {
      this.#controller.reopen();
      this.#subscribe();
      return;
    }
    // A page's content may be defined (and so upgrade) before <dpk-page> is:
    // wait for its page, so the page's delivery promise exists when the content
    // decides what its `api.ready` waits for.
    const page = this.parentElement;
    if (page?.localName === 'dpk-page' && customElements.get('dpk-page') === undefined) {
      void customElements.whenDefined('dpk-page').then(() => this.#start(attempt));
      return;
    }
    if (this.childNodes.length === 0 && attempt < 2) {
      queueMicrotask(() => this.#start(attempt + 1));
      return;
    }
    const pending = this.pendingStart();
    if (pending !== null) {
      void pending.then(() => this.#start(attempt));
      return;
    }
    this.#initialize();
  }

  #subscribe(): void {
    if (this.#unsubscribe) return;
    this.#unsubscribe = this.#controller?.subscribe(() => this.#onControllerChange());
  }

  protected override willUpdate(): void {
    const host = this.#boardHost();
    // Reflected on the host so `color-scheme` (and so every `light-dark()`
    // token) cascades into nested components and slotted light DOM.
    this.dataset['theme'] = host?.theme() ?? this.#colorScheme.resolve(parseColorScheme(this.theme));
    // A board follows the page's language, picked in the page's floating menu.
    if (host !== null && this.#controller && this.#boardLocale !== host.locale()) {
      this.#boardLocale = host.locale();
      this.#controller.setTemplate(this.definition);
    }
    // Before the render, so the panel this element owns draws the detail and the review in the same update.
    this.#syncPanelDetail();
    this.#syncReview();
  }

  protected override updated(): void {
    this.#routePreviews();
    this.#placeNoticeList();
    this.#settleQuestions();
    this.#publishMenuClearance();
    // A board draws its marks in its own render, after the page's: the page re-reads them then.
    if (this.#boardId !== null) this.dispatchEvent(new Event('dpk-board-rendered', { bubbles: true, composed: true }));
  }

  #onBoardRendered = (event: Event): void => {
    if (event.target === this) return;
    event.stopPropagation();
    this.#grillBadges.refresh();
    this.#checkBadges.refresh();
  };

  /**
   * Publishes the room the floating menu takes at the right edge, so the shell's
   * toasts and the content's own top-right controls (a stage's maximize, a
   * panel's close) step aside instead of sitting under it. The variable
   * inherits into the shadow root and into the page's light DOM alike.
   */
  #publishMenuClearance(): void {
    // Only the element that draws the menu (the shell) publishes its room; a
    // page's content sits inside that shell and must not overwrite what it inherited.
    if (this.#boardId !== null) return;
    const menu = this.renderRoot.querySelector<HTMLElement>('.dpk-floating-menu');
    const width = menu?.getBoundingClientRect().width ?? 0;
    const clearance = menuClearanceOf(this.#floatingMenu.placement.spot, width);
    const value = `${clearance}px`;
    if (this.style.getPropertyValue('--dpk-floating-menu-clearance') !== value) {
      this.style.setProperty('--dpk-floating-menu-clearance', value);
    }
  }

  // ------------------------------------------------------------------ public

  get api(): ViewApi<S> {
    this.#api ??= this.#createApi();
    return this.#api;
  }

  /**
   * Resolves once this element has read its own base and owns its controller,
   * which is what a page needs before it can hand the element its part of the
   * draft. `api.ready` resolves later for a page's content: after that hand-off
   * (see `docs/page.md#events`).
   */
  get started(): Promise<void> {
    return this.#startedPromise;
  }

  get controller(): DraftController<S> {
    if (!this.#controller) throw new Error(`<${this.tagName.toLowerCase()}> is not initialized yet`);
    return this.#controller;
  }

  /** What this element's components registered, or `null` before it started. */
  get componentSnapshot(): ComponentSnapshot | null {
    return this.#controller?.componentSnapshot ?? null;
  }

  get derivation() {
    return this.controller.derivation;
  }

  get navigation(): Navigation {
    return this.#boardId === null ? this.#navigation : this.#effectiveNavigation();
  }

  /** The id this template has as a board of `<dpk-page>`, or `null` on its own. */
  get board(): string | null {
    return this.#boardId;
  }

  /**
   * Whether this template draws its own sidebar column right now. A page's
   * rail reads this on its active board to decide whether to show a fold
   * toggle for it.
   */
  get hasOwnSidebar(): boolean {
    return this.renderRoot.querySelector('.dpk-sidebar') !== null;
  }

  /** The side this template's own sidebar sits on, or `null` when it draws none. */
  get sidebarFoldSide(): SidebarSide | null {
    return this.hasOwnSidebar ? this.sidebarLayout.side : null;
  }

  /** Whether this template's own sidebar is folded away right now; `null` when it has none to fold. */
  get sidebarFolded(): boolean | null {
    const side = this.sidebarFoldSide;
    if (side === null) return null;
    return (
      this.renderRoot.querySelector<DpkInternalLayoutSidebar>('dpk-internal-layout-sidebar')?.foldedOn(side) ?? null
    );
  }

  /**
   * Folds or unfolds this template's own sidebar — the control a page's rail
   * uses on the board it shows, besides the fold button the sidebar already
   * draws on its own edge. A no-op when the template has no sidebar to fold.
   */
  toggleSidebarFold(): void {
    const side = this.sidebarFoldSide;
    if (side === null) return;
    this.renderRoot.querySelector<DpkInternalLayoutSidebar>('dpk-internal-layout-sidebar')?.toggleFold(side);
    this.requestUpdate();
  }

  dispatch(input: ActionInput): DispatchOutcome {
    if (this.#boardId !== null) return this.#onPage((host) => host.dispatch(this.#toPage(input)));
    const outcome = this.controller.dispatch(input);
    if (outcome.ok) this.#textRecovery.settle([input.payload, input.note]);
    if (!outcome.ok) {
      this.requestUpdate();
      this.dispatchEvent(
        new CustomEvent('dpk-error', {
          detail: { issues: outcome.issues },
          bubbles: true,
          composed: true,
        }),
      );
      this.#notify();
    }
    return outcome;
  }

  dispatchBatch(inputs: readonly ActionInput[]): BatchDispatchOutcome {
    if (this.#boardId !== null)
      return this.#onPage((host) => host.dispatchBatch(inputs.map((input) => this.#toPage(input))));
    const outcome = this.controller.dispatchBatch(inputs);
    if (outcome.ok) this.#textRecovery.settle(inputs.flatMap((input) => [input.payload, input.note]));
    if (!outcome.ok) {
      this.requestUpdate();
      this.dispatchEvent(
        new CustomEvent('dpk-error', { detail: { issues: outcome.issues }, bubbles: true, composed: true }),
      );
      this.#notify();
    }
    return outcome;
  }

  /** Rewrites a posted comment's body; a rejected edit is reported like a rejected dispatch. */
  editComment(id: string, body: string): DispatchOutcome {
    if (this.#boardId !== null) return this.#onPage((host) => host.editComment(id, body));
    const outcome = this.controller.editComment(id, body);
    if (outcome.ok) this.#textRecovery.settle([body]);
    if (!outcome.ok) {
      this.requestUpdate();
      this.dispatchEvent(
        new CustomEvent('dpk-error', { detail: { issues: outcome.issues }, bubbles: true, composed: true }),
      );
      this.#notify();
    }
    return outcome;
  }

  removeAction(id: string): void {
    if (this.#boardId !== null) this.#boardHost()?.removeAction(id);
    else this.controller.removeAction(id);
  }

  /** Asks the reader a yes/no question in the shell's own dialog; `false` when they cancel or dismiss it. */
  protected confirm(options: ConfirmDialogOptions): Promise<boolean> {
    return this.#confirmDialog.ask(options);
  }

  /**
   * The review's Clear: a shared draft loses other readers' changes too, so
   * the reader is asked first. What is cleared is what they saw when asked.
   */
  async #clearFromReview(): Promise<void> {
    if (this.#boardId !== null || this.controller.sync === null) {
      this.clearActions();
      return;
    }
    const clear = this.controller.prepareClear();
    const messages = coreMessages(this.locale);
    const confirmed = await this.#confirmDialog.ask({
      title: messages.clearSharedTitle,
      body: messages.clearSharedBody,
      confirmLabel: messages.clearSharedOk,
      cancelLabel: messages.clearSharedCancel,
      tone: 'danger',
    });
    if (confirmed) clear();
  }

  /** On a board, clears the board's own part of the page's draft. */
  clearActions(): void {
    if (this.#boardId === null) {
      this.controller.clearActions();
      return;
    }
    const host = this.#boardHost();
    for (const action of this.controller.actions) host?.removeAction(action.id);
  }

  navigate(patch: NavigationPatch, options: { replace?: boolean } = {}): void {
    if (this.#boardId !== null) {
      this.#boardHost()?.navigate(this.#pagePatch(patch), options);
      return;
    }
    const before = formatHash(this.#effectiveNavigation());
    this.#navigation = patchNavigation(this.#navigation, patch, this.definition.navigationHierarchy);
    this.#canonicalizeNavigation(options.replace ?? false);
    const after = formatHash(this.#effectiveNavigation());
    this.requestUpdate();
    if (before === after) return;
    this.#notify();
    this.dispatchEvent(
      new CustomEvent('dpk-navigate', {
        detail: { navigation: this.#navigation },
        bubbles: true,
        composed: true,
      }),
    );
  }

  hashFor(patch: NavigationPatch): string {
    const host = this.#boardHost();
    if (host !== null) return host.hashFor(this.#pagePatch(patch));
    const effective = this.#effectiveNavigation();
    return formatHash(
      this.definition.resolveNavigation(
        this.derivation.state,
        patchNavigation(effective, patch, this.definition.navigationHierarchy),
      ),
    );
  }

  /**
   * Opens the review rail's composer on `target`. `quote` is what the reader
   * selected on the page, so a comment on words keeps them with it.
   */
  requestComment(target: string | ActionTarget, options: { readonly quote?: string } = {}): void {
    if (this.#boardId !== null) {
      this.#boardHost()?.requestComment(targetRef(this.#toPageTarget(target, 'page')), options);
      return;
    }
    const quote = options.quote?.trim() ?? '';
    this.#pendingComment = {
      target: typeof target === 'string' ? target : targetRef(target),
      quote: quote === '' ? null : quote,
    };
    this.notesOpen = true;
    this.reviewSection = 'comments';
    this.requestUpdate();
  }

  /**
   * What the floating menu's element comment toggle drives. A page root drives
   * its own overlay; a content that has its own UI comment mode (the prototype
   * view) takes the mode over, so both toggles drive that one mode there.
   */
  get elementCommentSurface(): ElementCommentSurface | null {
    return this.#boardId === null ? this : null;
  }

  get elementCommentOn(): boolean {
    return this.#elementCommentOn;
  }

  setElementCommentOn(on: boolean): void {
    if (on === this.#elementCommentOn) return;
    this.#elementCommentOn = on;
    this.requestUpdate();
  }

  /**
   * The template's own settings sections, bound to this element's current read
   * of its own state — what a host that shows another element's settings reads
   * (`<dpk-app>` draws its active page content's sections, and only that
   * content knows its own state). Without its draft started, none: there is no
   * state to describe yet.
   */
  get settingsSections(): readonly BoundSettingsSection[] {
    if (!this.#controller) return [];
    const context = this.#renderContext();
    return this.#bindSettingsSections(this.renderSettingsSections(context));
  }

  /**
   * Opens the settings dialog on the category `sectionId` (the first one by
   * default: the kit's `display` section, or `appearance` when the template
   * has no switches): the entry point a template, a board or the shell's own
   * chrome uses instead of reaching for the gear. Opening is viewing state,
   * never a change of the draft.
   *
   * A board has no chrome of its own: it asks the element that owns the page
   * (the `<dpk-app>`, or the page root it renders in) to open its settings, so
   * one dialog shows what the reader is looking at.
   */
  openSettings(sectionId: string = SETTINGS_DISPLAY_SECTION): void {
    const root = this.#settingsRoot();
    if (root === null) return;
    if (root !== this) {
      root.openSettings(sectionId);
      return;
    }
    this.#settingsSection = sectionId;
    this.#settingsOpen = true;
    this.requestUpdate();
  }

  /** Closes the settings dialog; the focus goes back to what opened it. */
  #closeSettings(): void {
    if (!this.#settingsOpen) return;
    this.#settingsOpen = false;
    this.requestUpdate();
  }

  /** Layout hook. The base provides the page's chrome (the title bar, the floating menu) and its body regions. */
  protected abstract renderRegions(context: ViewRenderContext<S>): ShellRegions;

  /**
   * The sections the settings offer after the kit's own `display` and
   * `appearance` sections, in reading order (`SettingsSection`). Each is a
   * category in the settings dialog's list, and one is shown at a time.
   * `openSettings(id)` opens the dialog on one of them.
   */
  protected renderSettingsSections(_context: ViewRenderContext<S>): readonly SettingsSection<S>[] {
    return [];
  }

  /**
   * The template's switches (`ViewDefinition.settings`), and the change that
   * flips one, as the settings' `display` section shows them. `null`
   * when the template has none. A host that shows another element's settings
   * (the app, showing its active page) overrides it.
   */
  protected settingsSwitches(context: ViewRenderContext<S>): SettingsSwitches | null {
    const settings = this.definition.settings?.(context.state);
    if (settings === undefined || settings.items.length === 0) return null;
    return { settings, flip: (input) => void this.dispatch(input) };
  }

  /**
   * The gear's intents, wherever the gear is drawn: it opens the settings
   * dialog on its first category. A host that draws its own gear (the app,
   * over the active page) reuses them, so both gears behave alike.
   */
  protected get settingsTriggerIntents(): SettingsTriggerIntents {
    return {
      open: this.settingsShown,
      toggle: () => {
        if (this.settingsShown) {
          this.#closeSettings();
          return;
        }
        this.openSettings();
      },
    };
  }

  /**
   * Inside a Claude Artifact that declared `comments` (and `db` for long
   * reviews), the review can go straight to the Claude session instead of
   * through the clipboard. `false` everywhere else.
   */
  protected get canSendToClaude(): boolean {
    return this.#claude.available;
  }

  /** Posts the brief as a comment sent to Claude, pinned to this element. */
  protected sendToClaude(): Promise<HandoffOutcome> {
    return this.#claude.send({
      brief: this.api.exportBrief(),
      draft: serializeDraft(this.derivation.actions),
      anchor: this,
    });
  }

  protected renderReviewPanel(
    context: ViewRenderContext<S>,
    section: 'comments' | 'changes',
    { headless }: { readonly headless: boolean },
  ): TemplateResult {
    return html`<dpk-comment-panel
      ?headless=${headless}
      .definition=${this.controller.definition}
      .state=${context.state}
      .navigation=${context.navigation}
      .derivation=${this.derivation}
      .issues=${this.controller.lastIssues}
      .exportBrief=${() => this.api.exportBrief()}
      .sendToClaude=${this.canSendToClaude ? () => this.sendToClaude() : undefined}
      .pendingTarget=${this.#pendingComment?.target ?? null}
      .pendingQuote=${this.#pendingComment?.quote ?? null}
      .section=${section}
      .onDelete=${(id: string) => this.removeAction(id)}
      .onEditComment=${(id: string, body: string) => this.editComment(id, body)}
      .onClear=${() => void this.#clearFromReview()}
      .canShowTarget=${this.#canShowTarget()}
      .onShowTarget=${(ref: string) => void this.#showDraftTarget(ref)}
      .authorOf=${this.controller.sync === null ? undefined : (id: string) => this.controller.authorOf(id)?.name}
      .canEditComment=${this.controller.sync === null ? undefined : (id: string) => this.controller.isOwnAction(id)}
      .onComment=${(target: string, body: string, quote?: string) => {
        const outcome = this.dispatch({
          type: COMMENT_ACTION,
          target,
          payload: quote === undefined ? { body } : { body, quote },
        });
        if (outcome.ok) this.#pendingComment = null;
        return outcome;
      }}
    ></dpk-comment-panel>`;
  }

  protected renderChrome(context: ViewRenderContext<S>, regions: ShellRegions): TemplateResult {
    if (this.#boardId !== null) return this.#renderBoardChrome(regions);
    const draftCount = context.actions.length;
    const { changeCount, commentCount } = this.reviewCounts(context);
    return html`
      <dpk-internal-layout-app class="dpk-shell">
        ${this.#renderPanelFrame(
          this.#renderBody(regions, this.hasTitleBar ? this.#renderTitleBar(context, regions) : nothing),
        )}
        ${this.#renderFooter(regions)}
        <div slot="overlay" class="dpk-overlay" data-dpk-pick="chrome">
          ${this.#renderMenu(changeCount, commentCount)} ${this.#renderLog(context)}
          ${this.#renderHandoffDock(draftCount)} ${this.#renderNoticeList()} ${this.#renderNoticeToasts()}
          ${this.#confirmDialog.render()}
        </div>
      </dpk-internal-layout-app>
    `;
  }

  /**
   * The head of the main column: the page's title and the template's own
   * header controls. It scrolls with the page; the reader's controls are in
   * the floating menu.
   */
  #renderTitleBar(context: ViewRenderContext<S>, regions: ShellRegions): TemplateResult {
    const title = this.renderTitle(context);
    const slotted = this.querySelector(':scope > [slot="header"]') !== null;
    const header = regions.header !== undefined && regions.header !== nothing;
    return html`<div class="dpk-title-bar" data-dpk-pick="content" ?hidden=${title === nothing && !header && !slotted}>
      ${title}
      <div class="dpk-header-slot">
        ${regions.header ?? nothing}
        <slot name="header"></slot>
      </div>
    </div>`;
  }

  /**
   * The page's title at the head of the main column. A chrome owner that
   * names the document elsewhere (the app, at the head of its pages) draws
   * none here.
   */
  protected renderTitle(context: ViewRenderContext<S>): TemplateResult | typeof nothing {
    // A long title ellipsizes; its `title` attribute has it whole.
    const title = this.definition.title(context.state);
    return html`<span class="dpk-brand" aria-hidden="true">${brandMark()}</span>
      <div class="dpk-title"><h1 title=${title}>${title}</h1></div>`;
  }

  /**
   * A page content: the template's own header controls in a bar, then its
   * sidebar, main column and footer. The page's title, the floating menu
   * (with the settings) and the review are the page's.
   */
  #renderBoardChrome(regions: ShellRegions): TemplateResult {
    // The page names itself; a bar stays only for the template's own header.
    const bar =
      (regions.header !== undefined && regions.header !== nothing) ||
      this.querySelector(':scope > [slot="header"]') !== null;
    return html`
      <dpk-internal-layout-app class="dpk-shell" data-board>
        <div slot="header" class="dpk-board-bar" ?hidden=${!bar}>
          <div class="dpk-header-slot">
            ${regions.header ?? nothing}
            <slot name="header"></slot>
          </div>
        </div>
        ${this.#renderBody(regions)} ${this.#renderFooter(regions)}
      </dpk-internal-layout-app>
    `;
  }

  /**
   * The screen's one floating menu, and where the reader left it. It holds the
   * page's own controls, so it is drawn by the element that owns the chrome and
   * never by a page content inside it.
   */
  #renderMenu(changeCount: number, commentCount: number): TemplateResult {
    const messages = coreMessages(this.locale);
    return renderFloatingMenu(
      messages,
      this.#floatingMenu.placement,
      {
        undoRedo: renderUndoRedo(this.controller.canUndo, this.controller.canRedo, messages, this.#undoRedoIntents),
        review: this.#renderReviewToggles(changeCount, commentCount),
        checkMode: this.#renderCheckModeToggle(),
        elementComment: this.#renderElementCommentToggle(),
        notices: this.pageControlsInSidebar ? nothing : this.#renderNoticeBell(),
        panel: this.#renderPanelTools(messages),
        view: this.#renderViewTools(),
      },
      { grip: this.#floatingMenu.grip },
      this.#floatingMenu.dragging,
    );
  }

  /**
   * The side panel's sections the components and the author add, behind one
   * button while the page has a panel, and the settings gear unless the
   * page's sidebar holds it.
   */
  #renderPanelTools(messages: CoreMessages): TemplateResult | typeof nothing {
    const host = this.settingsPanelHost();
    const gear = this.pageControlsInSidebar ? nothing : renderSettingsTrigger(messages, this.settingsTriggerIntents);
    if (host === null) return gear;
    return html`<dpk-internal-layout-panel-launchers
        compact
        .host=${host}
        .locale=${this.locale}
      ></dpk-internal-layout-panel-launchers>
      ${gear}`;
  }

  /** Where sharing the draft stands, and the theme unless the page's sidebar holds it. */
  #renderViewTools(): TemplateResult | typeof nothing {
    const sync = this.#renderSyncStatus();
    if (this.pageControlsInSidebar) return sync;
    return html`${sync} ${this.#renderThemeToggle()}`;
  }

  /**
   * Whether the main column starts with the title bar (the title and
   * `slot="header"`). A root whose author writes the whole page has none.
   */
  protected get hasTitleBar(): boolean {
    return true;
  }

  /**
   * Whether the page's own sidebar holds the notices, the settings gear and
   * the theme (see `renderPageControls`) instead of the floating menu.
   */
  protected get pageControlsInSidebar(): boolean {
    return false;
  }

  /** The notices, the settings gear and the theme, for a sidebar that holds them. */
  protected renderPageControls(): TemplateResult {
    return html`${this.#renderNoticeBell()}
    ${renderSettingsTrigger(coreMessages(this.locale), this.settingsTriggerIntents)} ${this.#renderThemeToggle()}`;
  }

  /** The room the floating menu may use: the whole screen. */
  #menuArea(): MenuArea {
    const width = window.innerWidth || document.documentElement.clientWidth;
    const height = window.innerHeight || document.documentElement.clientHeight;
    return { left: 0, top: 0, width, height };
  }

  #renderBody(regions: ShellRegions, head: TemplateResult | typeof nothing = nothing): TemplateResult {
    const messages = coreMessages(this.locale);
    const sidebarHidden = regions.sidebarHidden === true || (!regions.sidebar && !this.hasSidebarContent());
    const layout = this.sidebarLayout;
    const otherSide = layout.side === 'left' ? 'right' : 'left';
    const fill = this.mainLayout === 'fill';
    const persistKey = this.storage === 'off' || this.storage === 'memory' ? null : this.#persistedName;
    const panes = {
      [layout.side]: {
        width: layout.defaultWidth,
        resizable: layout.resizable !== false,
        collapsible: layout.collapsible !== false,
        narrow: layout.narrow ?? 'drawer',
        persistKey,
      },
      [otherSide]: DEFAULT_SIDEBAR_PANE,
    };
    return html`<dpk-internal-layout-sidebar
      class="dpk-body"
      .left=${panes['left']}
      .right=${panes['right']}
      main=${fill ? 'fill' : 'scroll'}
    >
      ${regions.rail === undefined || regions.rail === nothing ? nothing : html`<div slot="rail">${regions.rail}</div>`}
      ${
        sidebarHidden
          ? nothing
          : html`<div slot=${layout.side} class="dpk-sidebar" data-dpk-pick="content">
              ${regions.sidebar ?? nothing}
              <slot name="sidebar"></slot>
            </div>`
      }
      <main class="dpk-main">
        <div class="dpk-main-body" data-dpk-pick="content" ?data-fill=${fill}>
          ${head}
          ${
            this.#baseData.error
              ? html`<div class="dpk-banner" role="alert">
                  <strong>${messages.baseDataError}</strong>
                  <code>${this.#baseData.error}</code>
                </div>`
              : nothing
          }
          ${
            this.#grillError === null
              ? nothing
              : html`<div class="dpk-banner" role="alert">
                  <strong>${messages.grillError}</strong>
                  <code>${this.#grillError}</code>
                </div>`
          }
          ${
            this.#notices.error === null
              ? nothing
              : html`<div class="dpk-banner" role="alert">
                  <strong>${messages.changesError}</strong>
                  <code>${this.#notices.error}</code>
                </div>`
          }
          ${regions.main ?? nothing}
          <slot name="main"></slot>
          <section class="dpk-orphans" ?hidden=${this.#previewRouter.orphans === 0}>
            <p class="dpk-label">previews without metadata</p>
            <slot name="preview"></slot>
          </section>
        </div>
      </main>
    </dpk-internal-layout-sidebar>`;
  }

  #renderFooter(regions: ShellRegions): TemplateResult | typeof nothing {
    return regions.footer || this.hasFooterContent()
      ? html`<footer slot="footer" class="dpk-footer" data-dpk-pick="content">
          ${regions.footer ?? nothing}
          <slot name="footer"></slot>
        </footer>`
      : nothing;
  }

  /**
   * One review button: pressed when its section is the one open, showing its
   * count as a badge. An `undefined` badge means the section has nothing to count.
   * The activity log opens in its own window beside the menu; the other
   * sections open in the side panel.
   */
  #renderReviewToggle(
    section: ReviewSection | 'changes',
    label: string,
    icon: TemplateResult,
    badge: string | null | undefined,
  ): TemplateResult {
    const pressed = section === 'changes' ? this.logOpen : this.notesOpen && this.#review?.host.section === section;
    return html`<button
      class="dpk-chrome-action dpk-review-toggle"
      type="button"
      data-section=${section}
      aria-controls=${section === 'changes' ? LOG_ID : nothing}
      aria-pressed=${pressed ? 'true' : 'false'}
      aria-label=${badge === undefined ? label : `${label} (${badge ?? 0})`}
      data-tooltip=${label}
      @click=${() => {
        if (section === 'changes') {
          this.logOpen = !pressed;
          return;
        }
        this.reviewSection = section;
        this.notesOpen = !pressed;
      }}
    >
      ${icon} ${badge === null || badge === undefined ? nothing : html`<span class="dpk-review-badge">${badge}</span>`}
    </button>`;
  }

  /**
   * Each part of the review has its own button, in the order the menu reads:
   * the review comments for the agent (what the reader most often came to
   * write), the changes made on the page, then the questions the page asks
   * (only while it asks any). Pressing the one shown closes it; another
   * switches the side panel over.
   */
  #renderReviewToggles(changeCount: number, commentCount: number): TemplateResult {
    const messages = coreMessages(this.locale);
    const counts = answerCounts(this.#grill, this.derivation.answers);
    return html`<div class="dpk-review-toggles" role="group" aria-label=${messages.review}>
      ${this.#renderReviewToggle('comments', messages.reviewComments, iconComment(), countOf(commentCount))}
      ${this.#renderReviewToggle(
        'changes',
        messages.reviewChanges,
        iconHistory(),
        this.controller.countsChanges ? countOf(changeCount) : undefined,
      )}
      ${
        counts.total === 0
          ? nothing
          : this.#renderReviewToggle('questions', messages.grill, iconQuestion(), `${counts.answered}/${counts.total}`)
      }
    </div>`;
  }

  /**
   * The counts the review toggles show: changes, answers and comments all
   * share one draft, so the menu tells them apart here.
   */
  protected reviewCounts(context: ViewRenderContext<S>): { changeCount: number; commentCount: number } {
    const draftCount = context.actions.length;
    const commentCount = context.actions.filter((action) => action.type === COMMENT_ACTION).length;
    // An answer is shown with its question, unless it no longer fits one.
    const stale = new Set(this.derivation.stale.map((entry) => entry.action.id));
    const answerCount = context.actions.filter((action) => isAnswerAction(action) && !stale.has(action.id)).length;
    return { changeCount: draftCount - commentCount - answerCount, commentCount };
  }

  /**
   * The activity log, kept in the tree while closed: the popover only shows
   * and hides it, over the page.
   */
  #renderLog(context: ViewRenderContext<S>): TemplateResult {
    return html`<div
      id=${LOG_ID}
      class="dpk-log"
      popover="manual"
      role="dialog"
      aria-label=${coreMessages(this.locale).reviewChanges}
    >
      ${this.renderReviewPanel(context, 'changes', { headless: false })}
    </div>`;
  }

  /** Questions only show while the page asks some; otherwise their part falls back to the comments. */
  get #reviewSection(): ReviewSection {
    return this.reviewSection === 'questions' && this.#grill.questions.length === 0 ? 'comments' : this.reviewSection;
  }

  /** The questions the page asks, with the hand-off at their foot: the comment panel's own is out of sight. */
  #renderQuestions(draftCount: number): TemplateResult {
    const messages = coreMessages(this.locale);
    const vm = presentGrillPanel(messages, this.#grill, this.derivation.answers, {
      open: this.#grillOpen,
      round: this.#grillRound,
    });
    const dock = this.#presentDock(draftCount, false);
    return renderGrillPanel(
      messages,
      vm,
      this.#grillPanelIntents,
      dock ? html`<footer class="dpk-grill-footer">${this.#renderHandoffActions(dock)}</footer>` : nothing,
      this.#roundSelect,
      this.#textSubmit.label,
    );
  }

  /** Opens the questions on one of them, from its badge, a change notice or the list itself. */
  #openQuestion(questionId: string): void {
    this.notesOpen = true;
    this.reviewSection = 'questions';
    this.#grillRound = 'current';
    this.#grillOpen = questionId;
    this.#revealedQuestion = null;
    this.requestUpdate();
  }

  #answer(questionId: string, payload: AnswerPayload): void {
    const outcome = this.dispatch(answerGrill(questionId, payload));
    if (!outcome.ok) return;
    // A choice is a decision: record it and move on to the next open question.
    if (payload.kind === 'option') this.#advance(questionId);
    // Words are still being written; the caret stays until the text-submit key.
    else if (payload.kind === 'free' && payload.text === '') this.#focusFreeText = questionId;
  }

  /** Opens the next unanswered question, if there is one. */
  #advance(questionId: string): void {
    const next = nextOpenQuestion(this.#grill, this.derivation.answers, questionId);
    if (next === null) return;
    this.#grillOpen = next;
    this.requestUpdate();
  }

  /** Keeps the open question in view in the list, and focuses the own-words box just chosen. */
  #settleQuestions(): void {
    if (!this.notesOpen || this.#review?.host.section !== 'questions') return;
    const focus = this.#focusFreeText;
    this.#focusFreeText = null;
    if (focus !== null) this.renderRoot.querySelector<HTMLTextAreaElement>(`[data-free-text="${focus}"]`)?.focus();
    const open = openQuestionOf(this.#grill, this.#grillOpen);
    if (this.#grillRound !== 'current' || open === null || open === this.#revealedQuestion) return;
    this.#revealedQuestion = open;
    const card = this.renderRoot.querySelector(`.dpk-grill [data-question="${open}"]`);
    const list = card?.closest('.dpk-grill-list');
    if (card && list) revealWithin(list, card);
  }

  /**
   * Where a mark's badge goes: in the sidebar's own column for a mark in it,
   * since the sidebar scrolls on its own, and in the main column otherwise.
   * Only the author's own markup in the main column takes the gutter — a
   * corner badge there would cover the line it marks.
   */
  #badgeRegionOf(target: Element): BadgeRegion {
    const sidebar = this.renderRoot.querySelector('.dpk-sidebar');
    let node: Element | null = target;
    while (node !== null && node !== this) {
      if (node === sidebar) return 'sidebar';
      const root = node.getRootNode();
      node = node.assignedSlot ?? node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    }
    return 'main';
  }

  /**
   * The bell lives in the floating menu; its list hangs off the bell in the top
   * layer, so it is drawn beside the menu rather than inside it: the menu is a
   * blurred surface, which would make it the list's containing block.
   */
  #renderNoticeBell(): TemplateResult | typeof nothing {
    const vm = this.#notices.view;
    return vm ? renderNoticeBell(vm, coreMessages(this.locale), this.#noticeIntents) : nothing;
  }

  #renderNoticeList(): TemplateResult | typeof nothing {
    const vm = this.#notices.view;
    return vm ? renderNoticeList(vm, coreMessages(this.locale), this.#noticeIntents) : nothing;
  }

  #renderNoticeToasts(): TemplateResult | typeof nothing {
    const vm = this.#notices.view;
    return vm ? renderNoticeToasts(vm, coreMessages(this.locale), this.#noticeIntents) : nothing;
  }

  /** The open change list hangs off the bell in the top layer. */
  #placeNoticeList(): void {
    const list = this.renderRoot.querySelector<HTMLElement>(`#${NOTICE_LIST_ID}`);
    const bell = this.renderRoot.querySelector('.dpk-bell');
    if (!list || !bell || isPopoverOpen(list)) return;
    this.#popovers.open(
      list,
      bell,
      {
        width: NOTICE_LIST_SIZE.width,
        height: Math.min(NOTICE_LIST_SIZE.height, window.innerHeight - 96),
      },
      this.pageControlsInSidebar ? { placement: 'right-end' } : undefined,
    );
  }

  /** Goes where the change is seen, then points at the element it is about. */
  async #showChange(entry: ChangeEntry): Promise<void> {
    const state = this.derivation.state;
    const target =
      entry.target === null
        ? null
        : (this.definition.canonicalTarget?.(state, parseTargetRef(entry.target)) ?? parseTargetRef(entry.target));
    const jump = jumpOf({ ...entry, target: target && targetRef(target) }, (candidate) =>
      this.definition.navigationFor ? this.definition.navigationFor(state, candidate) : null,
    );
    if (!jump) return;
    // A later "Show" supersedes this one while it waits for the target to render.
    const request = Symbol('show');
    this.#showing = request;
    if (jump.navigate) this.navigate(jump.navigate);
    if (target === null) return;
    await this.#pointAt(target, request);
  }

  /**
   * Takes the reader to a target the review names, the way a change's “Show”
   * does: the navigation the template has for it, then the element. A review
   * comment's card calls this, so both ways of moving to a target are one.
   */
  async #showDraftTarget(ref: string): Promise<void> {
    const state = this.derivation.state;
    const target = this.#canonicalTarget(ref);
    // A later move supersedes this one while it waits for the target to render.
    const request = Symbol('show');
    this.#showing = request;
    const navigate = this.definition.navigationFor?.(state, target);
    if (navigate) this.navigate(navigate);
    await this.#pointAt(target, request);
  }

  /** The target a draft ref names, with its page resolved by the template that owns both. */
  #canonicalTarget(ref: string): ActionTarget {
    const state = this.derivation.state;
    return this.definition.canonicalTarget?.(state, parseTargetRef(ref)) ?? parseTargetRef(ref);
  }

  /**
   * The ref the elements themselves carry for a target: a page's targets are
   * stored with its `@<page>` and marked on the page without it.
   */
  #markedRef(target: ActionTarget): string {
    return pageLocalRef(targetRef(target));
  }

  /** The element a draft target names, or `null` while the page has none: a node by its locator, the rest by its mark. */
  #elementOf(target: ActionTarget, ref: string): Element | null {
    return target.type === NODE_TARGET_TYPE
      ? findNodeTarget(document, pageLocalTarget(target).id)
      : findTarget(this, ref);
  }

  /**
   * Which draft targets the review can move to: one this page marks or locates
   * is shown, a whole page or a target the template no longer has has nowhere
   * to go.
   */
  #canShowTarget(): (ref: string) => boolean {
    const marked = markedTargetRefs(this);
    return (ref: string) => {
      const target = this.#canonicalTarget(ref);
      return target.type === NODE_TARGET_TYPE
        ? this.#elementOf(target, this.#markedRef(target)) !== null
        : marked.has(this.#markedRef(target));
    };
  }

  /** Shows what hides the target, then scrolls to it and glows. */
  async #pointAt(target: ActionTarget, request: symbol): Promise<void> {
    if (target.type === GRILL_TARGET_TYPE) this.#openQuestion(target.id);
    else this.showTarget(target);
    const ref = this.#markedRef(target);
    // The component that hides the target, once asked; asked once per element it shows.
    let asked: Element | null = null;
    // The target renders once the navigation and the components below settle.
    for (let frame = 0; frame < REVEAL_FRAMES; frame += 1) {
      await this.updateComplete;
      await nextFrame();
      if (this.#showing !== request) return;
      const element = this.#elementOf(target, ref);
      if (element === null) continue;
      // A pane, a tab or a fold that keeps the target out of sight shows it first.
      if (!isShown(element) && asked !== element) {
        asked = element;
        await askToShow(element, ref);
        if (this.#showing !== request) return;
      }
      if (!isShown(element)) continue;
      revealTarget(this, element);
      highlightTarget(element);
      return;
    }
  }

  /**
   * Brings a target on screen where navigation cannot: a tab the template keeps
   * to itself, a folded section, a canvas viewport. Runs after the template's
   * `navigationFor` patch is applied, before the element is looked for.
   */
  protected showTarget(_target: ActionTarget): void {}

  /** Send or copy the draft without opening the rail; the rail has the same buttons when it is open. */
  #renderHandoffDock(draftCount: number): TemplateResult | typeof nothing {
    const vm = this.#presentDock(draftCount, this.notesOpen || this.logOpen);
    if (!vm) return nothing;
    const messages = coreMessages(this.locale);
    return html`<div class="dpk-dock" role="group" aria-label=${messages.handoffLabel}>
      ${this.#renderHandoffActions(vm)}
    </div>`;
  }

  #presentDock(draftCount: number, railOpen: boolean): DockViewModel | null {
    return presentDock(
      { actions: draftCount, railOpen, sendable: this.canSendToClaude, locale: this.locale },
      this.#dock.state,
    );
  }

  /** The send and copy buttons, floating over the page or at the foot of the questions. */
  #renderHandoffActions(vm: DockViewModel): TemplateResult {
    const messages = coreMessages(this.locale);
    return html`${vm.note ? html`<p class="dpk-dock-note" role="alert">${vm.note}</p>` : nothing}
      <div class="dpk-dock-actions">
        ${
          vm.send
            ? html`<button
                class="dpk-btn dpk-btn--accent"
                type="button"
                ?disabled=${vm.send.disabled}
                @click=${() => void this.#dock.send(() => this.sendToClaude())}
              >
                ${vm.send.label}
              </button>`
            : nothing
        }
        <button
          class=${vm.send ? 'dpk-btn' : 'dpk-btn dpk-btn--accent'}
          type="button"
          data-status=${vm.copy.status}
          title=${messages.handoffCopyTitle}
          @click=${() => void this.#dock.copy(() => this.api.exportBrief())}
        >
          ${vm.copy.label}
        </button>
      </div>`;
  }

  /**
   * Turning Check Mode on takes effect at once. Turning it off would clear
   * every mark, so it asks first (`#confirmDialog`) — see `./check-mode.ts`.
   * With nothing checked there is nothing to lose, so it skips the dialog
   * and exits at once (`hasCheckedTargets`).
   */
  #renderCheckModeToggle(): TemplateResult {
    const on = this.#checkMode.enabled;
    const messages = coreMessages(this.locale);
    const label = on ? messages.checkModeOn : messages.checkModeOff;
    return html`<button
      class="dpk-chrome-action dpk-check-toggle"
      type="button"
      data-active=${on ? 'true' : 'false'}
      aria-pressed=${on ? 'true' : 'false'}
      aria-label=${label}
      data-tooltip=${label}
      @click=${() => void this.#toggleCheckMode()}
    >
      ${iconChecklist()}
    </button>`;
  }

  async #toggleCheckMode(): Promise<void> {
    if (!this.#checkMode.enabled) {
      // One of the two modes at a time: both of them own what a click on the page means.
      this.#elementCommentSurface?.setElementCommentOn(false);
      this.#checkMode.setEnabled(true);
      return;
    }
    await this.#turnCheckModeOff();
  }

  /** Turns Check Mode off, confirming first while there are marks to clear; `true` once it is off. */
  async #turnCheckModeOff(): Promise<boolean> {
    if (!this.#checkMode.enabled) return true;
    if (!hasCheckedTargets(this.#checkMode.state)) {
      this.#checkMode.setEnabled(false);
      return true;
    }
    const messages = coreMessages(this.locale);
    const confirmed = await this.#confirmDialog.ask({
      title: messages.checkModeConfirmTitle,
      body: messages.checkModeConfirmBody,
      confirmLabel: messages.checkModeConfirmOk,
      cancelLabel: messages.checkModeConfirmCancel,
      tone: 'danger',
    });
    if (confirmed) this.#checkMode.setEnabled(false);
    return confirmed;
  }

  /**
   * Element comment mode's toggle, beside Check Mode's: the reader picks an
   * element of the page and writes a review comment on it. Only one of the two
   * modes is on at a time.
   */
  #renderElementCommentToggle(): TemplateResult | typeof nothing {
    const surface = this.#elementCommentSurface;
    if (surface === null) return nothing;
    const on = surface.elementCommentOn;
    const messages = coreMessages(this.locale);
    const label = on ? messages.elementCommentOn : messages.elementCommentOff;
    return html`<button
      class="dpk-chrome-action dpk-element-comment-toggle"
      type="button"
      data-active=${on ? 'true' : 'false'}
      aria-pressed=${on ? 'true' : 'false'}
      aria-label=${label}
      data-tooltip=${label}
      @click=${() => void this.#toggleElementComment()}
    >
      ${iconPointer()}
    </button>`;
  }

  get #elementCommentSurface(): ElementCommentSurface | null {
    return this.elementCommentSurface;
  }

  async #toggleElementComment(): Promise<void> {
    const surface = this.#elementCommentSurface;
    if (surface === null) return;
    if (surface.elementCommentOn) {
      surface.setElementCommentOn(false);
      return;
    }
    if (!(await this.#turnCheckModeOff())) return;
    surface.setElementCommentOn(true);
  }

  /**
   * The overlay that picks elements and anchors the composer on the picked
   * one. It draws nothing while it is off, and a content with its own mode
   * (the prototype view) never turns it on.
   */
  #renderElementComment(): TemplateResult | typeof nothing {
    if (this.#boardId !== null) return nothing;
    return html`<dpk-internal-element-comment-overlay
      .active=${this.#elementCommentOn}
      .comments=${this.derivation.comments}
      .locale=${this.locale}
      .labelOf=${(target: ActionTarget, element: Element) => this.#commentLabel(target, element)}
      .onComment=${(target: string, body: string, element: Element) => this.#postComment(target, body, element)}
      @dpk-element-comment-exit=${() => this.setElementCommentOn(false)}
    ></dpk-internal-element-comment-overlay>`;
  }

  /**
   * A comment posted from the element comment mode: a review comment on what
   * was picked, carrying what identifies that element — the words it reads as
   * and its tag — so the review card and the brief say what the reader meant.
   * A target inside a page is stored with that page
   * (`element:card/x@kanban`), the same way the review panel's own targets are,
   * so the app routes it to the page it belongs to.
   */
  #postComment(target: string, body: string, element: Element): boolean {
    const page = pageAround(element);
    const resolved = toTarget(target, 'page');
    const scoped =
      page === null || page.name === null || page.host === null
        ? resolved
        : resolvePageTarget(resolved, page.name, page.host.pageNames());
    const picked = pickedElement(element);
    const payload = {
      body,
      ...(picked.quote === undefined ? {} : { quote: picked.quote }),
      element: { tag: picked.tag },
    };
    return this.dispatch({ type: COMMENT_ACTION, target: targetRef(scoped), payload }).ok;
  }

  /**
   * What a comment target is called in the composer: the template's own label
   * for its targets, and the locator's for an element of the page. A target the
   * chrome owner cannot name itself (a board's item, inside a page) is named by
   * the element it was picked on, so the composer never shows a raw ref.
   */
  #commentLabel(target: ActionTarget, element: Element): string {
    const messages = coreMessages(this.locale);
    if (target.type === NODE_TARGET_TYPE) return nodeTargetLabel(target, messages);
    const options = this.liveDefinition.commentTargets(this.derivation.state, this.#navigation);
    // A target stored inside a page carries its page as `@<page>`; the template's own
    // targets are named without it.
    const refs = [targetRef(target), pageLocalRef(targetRef(target))];
    const option = options.find((candidate) => refs.includes(candidate.value));
    if (option !== undefined) return option.group ? `${option.group} · ${option.label}` : option.label;
    return nodeTargetLabel({ type: NODE_TARGET_TYPE, id: nodeTargetId(locateNode(element)) }, messages);
  }

  /** Where sharing the draft stands; nothing for a draft kept in this browser. */
  #renderSyncStatus(): TemplateResult | typeof nothing {
    const sync = this.controller.sync;
    if (sync === null) return nothing;
    const label = syncStatusLabel(sync, coreMessages(this.locale));
    const detail = sync.reason === undefined ? label : `${label}: ${sync.reason}`;
    return html`<span
      class="dpk-chrome-action dpk-sync-status"
      role="status"
      data-status=${sync.status}
      aria-label=${detail}
      data-tooltip=${detail}
      ><span class="dpk-sync-dot" aria-hidden="true"></span
    ></span>`;
  }

  #renderThemeToggle(): TemplateResult {
    const dark = this.dataset['theme'] === 'dark';
    const messages = coreMessages(this.locale);
    const label = dark ? messages.useLightTheme : messages.useDarkTheme;
    return html`<button
      class="dpk-chrome-action dpk-theme-toggle"
      type="button"
      aria-label=${label}
      data-tooltip=${label}
      @click=${() => this.#colorScheme.toggle(parseColorScheme(this.theme))}
    >
      ${dark ? iconSun() : iconMoon()}
    </button>`;
  }

  protected override render(): TemplateResult | typeof nothing {
    if (!this.#controller) return nothing;
    const context = this.#renderContext();
    return html`${this.renderChrome(context, this.renderRegions(context))}${this.#renderContextMenu()}${this.#renderElementComment()}${this.#renderSettingsDialog()}`;
  }

  /** A content ended its own element comment mode (Escape): the rail's toggle follows it. */
  #onElementCommentState = (): void => {
    this.requestUpdate();
  };

  /**
   * The settings dialog of the element that owns the chrome: the kit's
   * `display` and `appearance` categories, then the template's own. Its
   * content is built only while the dialog is open, since a template may build
   * its sections from its whole state.
   */
  #renderSettingsDialog(): TemplateResult | typeof nothing {
    if (this.#boardId !== null) return nothing;
    const context = this.#settingsOpen ? this.#renderContext() : null;
    return html`<dpk-internal-layout-settings
      ?open=${context !== null}
      .locale=${this.locale}
      .display=${context === null ? null : this.settingsSwitches(context)}
      .appearance=${context === null ? null : this.#settingsAppearance()}
      .sections=${context === null ? [] : this.#dialogSettingsSections(context)}
      .active=${this.#settingsSection}
      .onPick=${(id: string) => this.#pickSettingsSection(id)}
      .onClose=${() => this.#closeSettings()}
    ></dpk-internal-layout-settings>`;
  }

  /** The reader's habits the dialog's `appearance` category shows, and what picking one does. */
  #settingsAppearance(): SettingsAppearance {
    const apple = isApplePlatform();
    return {
      pickLocale: (locale) => this.#localeChoice.pick(locale),
      scheme: this.#colorScheme.resolve(parseColorScheme(this.theme)),
      pickScheme: (next) => this.#colorScheme.pick(parseColorScheme(this.theme), next),
      textSubmit: this.#textSubmit.key,
      textSubmitKeys: TEXT_SUBMIT_KEYS,
      textSubmitLabel: (key) => textSubmitKeyLabel(key, apple),
      pickTextSubmit: (key) => this.#textSubmitChoice.pick(key),
    };
  }

  /** The page's text-submit key as the reader's keyboard names it, for a field that shows it. */
  protected get textSubmitLabel(): string {
    return this.#textSubmit.label;
  }

  /** The template's sections, each bound to the context the dialog renders them with. */
  #bindSettingsSections(sections: readonly SettingsSection<S>[]): readonly BoundSettingsSection[] {
    return sections.map((section) => ({
      id: section.id,
      label: section.label,
      render: () => section.render(this.#renderContext()),
    }));
  }

  /**
   * The dialog's sections: this element's own, then those of the boards it
   * hosts — a board placed straight in a page root has no host of its own to
   * draw them. A section already listed (an app showing its page's board) is
   * not repeated.
   */
  #dialogSettingsSections(context: ViewRenderContext<S>): readonly BoundSettingsSection[] {
    const sections = [...this.#bindSettingsSections(this.renderSettingsSections(context))];
    const ids = new Set(sections.map((section) => section.id));
    for (const element of this.querySelectorAll('*')) {
      if (!hostsSettingsSections(element) || settingsRootOf(element) !== this) continue;
      for (const section of element.settingsSections) {
        if (ids.has(section.id)) continue;
        ids.add(section.id);
        sections.push(section);
      }
    }
    return sections;
  }

  /** Shows another section of the settings; the reader's choice of what to look at, not a change. */
  #pickSettingsSection(id: string): void {
    this.#settingsSection = id;
    this.requestUpdate();
  }

  /**
   * The element that owns the page's chrome — the one whose settings a
   * board's `openSettings()` opens. Itself when it is the page root, the
   * closest enclosing view or app when it is a board, and `null` for a board
   * with no page around it.
   */
  #settingsRoot(): SettingsRoot | null {
    if (this.#boardId === null) return this;
    return settingsRootOf(this);
  }

  /** The right-click menu's surface, rendered on top of the chrome; `nothing` while it is closed. */
  #renderContextMenu(): TemplateResult | typeof nothing {
    return this.#contextMenu.render();
  }

  /**
   * Where the sidebar sits and how wide it starts. The edge facing the main
   * column resizes it; the reader's width is kept per template.
   */
  protected get sidebarLayout(): SidebarLayout {
    return DEFAULT_SIDEBAR_LAYOUT;
  }

  /**
   * How the main column holds the template's content: `flow` (default) pads
   * it and scrolls; `fill` gives it the whole column edge to edge, without
   * scrolling, for a canvas that pans inside.
   */
  protected get mainLayout(): 'flow' | 'fill' {
    return 'flow';
  }

  /** Set to `false` when the template has no sidebar at all. */
  protected hasSidebarContent(): boolean {
    return this.querySelector(':scope > [slot="sidebar"]') !== null;
  }

  /** The footer row only exists when someone slotted content into it. */
  protected hasFooterContent(): boolean {
    return this.querySelector(':scope > [slot="footer"]') !== null;
  }

  protected context(): ViewRenderContext<S> {
    return this.#renderContext();
  }

  // --------------------------------------------------------------- internals

  /** The page this board sits in, once the page is upgraded; `null` on a template of its own. */
  #boardHost(): PageHost | null {
    return this.#boardId === null ? null : pageHostOf(this);
  }

  /** The name the reader's per-template UI state is kept under; each board of a page keeps its own. */
  get #persistedName(): string {
    return this.#boardId === null ? this.definition.name : `${this.definition.name}@${this.#boardId}`;
  }

  /** Runs a draft operation on the page; refused while the page is still upgrading. */
  #onPage<O>(
    operation: (host: PageHost) => O,
  ): O | { readonly ok: false; readonly issues: readonly [ValidationIssue] } {
    const host = this.#boardHost();
    if (host === null) return { ok: false, issues: [{ path: 'board', message: 'the page is not ready yet' }] };
    const outcome = operation(host);
    this.requestUpdate();
    return outcome;
  }

  /** A target written in this board, in the page's terms: unqualified ones are this board's. */
  #toPageTarget(target: string | ActionTarget, fallbackType: string): ActionTarget {
    const host = this.#boardHost();
    const board = this.#boardId;
    const resolved = toTarget(target, fallbackType);
    return board === null || host === null ? resolved : resolvePageTarget(resolved, board, host.pageNames());
  }

  #toPage(input: ActionInput): ActionInput {
    const fallbackType = this.controller.descriptorFor(input.type)?.targetType ?? 'page';
    return { ...input, target: this.#toPageTarget(input.target, fallbackType) };
  }

  /** A navigation patch of this board, in the page's prefixed keys. */
  #pagePatch(patch: NavigationPatch): NavigationPatch {
    const host = this.#boardHost();
    const board = this.#boardId;
    if (host === null || board === null) return patch;
    return pagePatchFor(host.navigation(), board, patch, host.pageNames(), this.definition.navigationHierarchy);
  }

  #facadeSource(): ViewFacadeSource<S> {
    return {
      definition: this.definition,
      controller: () => this.controller,
      derivation: () => this.derivation,
      ready: this.#readyPromise,
      navigation: () => this.#effectiveNavigation(),
      issues: () => this.controller.lastIssues,
      dispatch: (input) => this.dispatch(input),
      dispatchBatch: (inputs) => this.dispatchBatch(inputs),
      subscribe: (listener) => {
        this.#listeners.add(listener);
        return () => {
          this.#listeners.delete(listener);
        };
      },
      editComment: (id, body) => this.editComment(id, body),
      removeAction: (id) => this.removeAction(id),
      clearActions: () => this.clearActions(),
      navigate: (patch, options) => this.navigate(patch, options),
      hashFor: (patch) => this.hashFor(patch),
      requestComment: (target) => this.requestComment(target),
      brief: (snapshot) => this.buildBrief(snapshot),
    };
  }

  #createApi(): ViewApi<S> {
    return createViewApi(this.#facadeSource(), this);
  }

  #snapshot(): ViewSnapshot<S> {
    return snapshotOf(this.#facadeSource());
  }

  #renderContext(): ViewRenderContext<S> {
    return renderContextOf(this.#facadeSource());
  }

  #effectiveNavigation(): Navigation {
    const host = this.#boardHost();
    const raw =
      this.#boardId === null ? this.#navigation : pageNavigation(host?.navigation() ?? EMPTY_NAVIGATION, this.#boardId);
    // A board may render once before its draft starts, as a template on its own does.
    if (!this.#controller) return raw;
    return this.definition.resolveNavigation(this.derivation.state, raw);
  }

  #initialize(): void {
    const base = this.#baseData.read();
    const board = this.#boardId !== null;
    // A board's questions, draft and hash are the page's.
    this.#grill = board ? EMPTY_GRILL : this.readGrill();
    this.#warnLegacyMemo();
    this.#navigation = board || this.hashMode === 'off' ? EMPTY_NAVIGATION : readNavigationFromHash();
    this.#boardLocale = this.locale;
    const storageKey = this.storageKey;
    // A host may share the draft; it is asked once, before the draft is restored.
    const sync = board
      ? undefined
      : requestDraftSync(this, {
          storageKey: storageKey ?? defaultStorageKey(this.definition.name),
          template: this.definition.name,
        });
    this.#controller = new DraftController<S>({
      definition: this.definition,
      base,
      storage: board || sync !== undefined ? null : this.#resolveStorage(),
      grill: { grill: this.#grill, locale: this.locale },
      ...(typeof storageKey === 'string' ? { storageKey } : {}),
      ...(sync === undefined ? {} : { sync }),
      // A board's draft is the page's, and the page judges it.
      settled: () => !board && this.#baseData.error === null && this.#grillError === null && this.draftSettled(),
    });
    this.#subscribe();
    // The draft drops what the change log says the author handled.
    if (!board) this.#controller.setAddressed(this.#notices.log?.addressed ?? EMPTY_ADDRESSED);
    this.#refreshCommentTargets();
    this.#canonicalizeNavigation(true);
    this.#resolveStarted?.();
    // A page's content answers `api.ready` only once the page has handed it its
    // part of the draft and the navigation to show (see `started` above).
    const delivered = pageDeliveryOf(this);
    if (delivered === null) this.#resolveReady?.();
    else void delivered.then(() => this.#resolveReady?.());
    this.#baseData.observe();
    this.requestUpdate();
  }

  #warnLegacyMemo(): void {
    if (this.querySelector(`:scope > [slot="${LEGACY_MEMO_SLOT}"]`) === null) return;
    console.warn(
      `[dev-process-kit] <${this.tagName.toLowerCase()}> no longer shows slot="${LEGACY_MEMO_SLOT}"; slot each piece as slot="${SUPPLEMENT_SLOT}" data-name="…" instead.`,
    );
  }

  #resolveStorage(): DraftStorage | null {
    if (this.storage === 'off') return null;
    if (this.storage === 'memory') return new MemoryDraftStorage();
    return defaultStorage();
  }

  /**
   * The JSON child a script of this element is read from. A page overrides it
   * to look at its own children only, past the scripts of its boards.
   */
  protected scriptOf(selector: string): Element | null {
    return this.querySelector(selector);
  }

  /**
   * Whether this element may go without a base JSON child. A page the draft
   * added has none until the agent writes it; an element whose empty base is
   * already a whole document allows it everywhere.
   */
  protected baseOptional(): boolean {
    return inDraftPage(this);
  }

  /** Waited for before the draft starts: a page waits for its boards. */
  protected pendingStart(): Promise<void> | null {
    return null;
  }

  /**
   * Whether every target the draft may name has been read, so a missing one is
   * gone and the draft drops what points at it. Read and error-free base data
   * and questions are checked already; an app also waits for its pages.
   */
  protected draftSettled(): boolean {
    return true;
  }

  /** Whether this root (never a board) owns `location.hash`; see `hash`. */
  protected get hashMode(): 'auto' | 'off' {
    return this.hash === 'off' ? 'off' : 'auto';
  }

  /** The brief handed to the agent; a page groups it by board. */
  protected buildBrief(snapshot: ViewSnapshot<S>): string {
    return buildAgentBrief(
      snapshot,
      this.controller.definition,
      FRAMEWORK_VERSION,
      this.#notices.log?.addressed ?? EMPTY_ADDRESSED,
    );
  }

  /**
   * The questions are optional: without their script the page asks nothing.
   * A page overrides it to ask its boards' questions as well.
   */
  protected readGrill(): Grill {
    this.#grillError = null;
    return this.parseGrillScript(this.scriptOf(GRILL_SELECTOR));
  }

  /** Reads one questions script; a malformed one is reported (named by `source`) and asks nothing. */
  protected parseGrillScript(script: Element | null, source?: string): Grill {
    if (!script?.textContent || script.textContent.trim().length === 0) return EMPTY_GRILL;
    try {
      return parseGrill(JSON.parse(script.textContent));
    } catch (error) {
      console.error(`[dev-process-kit] invalid questions${source === undefined ? '' : ` in ${source}`}:`, error);
      const message = error instanceof Error ? error.message : String(error);
      this.#grillError = source === undefined ? message : `${source}: ${message}`;
      return EMPTY_GRILL;
    }
  }

  /** Reads the questions again, for a page whose boards changed after it started. */
  protected refreshGrill(): void {
    if (this.#boardId !== null || !this.#controller) return;
    this.#grill = this.readGrill();
    this.#controller.setGrill({ grill: this.#grill, locale: this.locale });
    this.requestUpdate();
  }

  /** The question refs a mark's token may name, in order; a page reads a mark inside a board as that board's. */
  protected grillRefsOf(_mark: Element, token: string): readonly string[] {
    return [token];
  }

  /**
   * A base block was read after the element started: a script that arrived or
   * was filled in later, an invalid one that was fixed. The questions are
   * written alongside it, so they are read again too, and the state the
   * element shows is always the one the banner speaks about.
   */
  #onBaseRead(read: BaseRead<S>): void {
    if (this.#boardId === null) this.#grill = this.readGrill();
    this.controller.setGrill({ grill: this.#grill, locale: this.locale });
    this.controller.setBase(read.state);
    this.requestUpdate();
  }

  #notify(): void {
    const snapshot = this.#snapshot();
    for (const listener of this.#listeners) listener(snapshot);
  }

  #onControllerChange(): void {
    if (!this.isConnected) {
      this.requestUpdate();
      this.#notify();
      return;
    }
    if (this.#boardId === null) this.#canonicalizeNavigation(true);
    // Components replay their actions synchronously, so a component that just
    // dispatched one sees it applied as soon as its event returns. Their
    // results are read back once the current change has settled.
    assignElementActions(this.#providers, this.controller.actions);
    assignElementComments(this.#providers, this.controller.actions);
    queueMicrotask(this.#refreshCommentTargets);
    this.requestUpdate();
    this.#notify();
    // A board's changes are the page's, announced by the page.
    if (this.#boardId !== null) return;
    this.dispatchEvent(
      new CustomEvent('dpk-change', {
        detail: this.#snapshot(),
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Keeps the hash canonical and pointing at something that still exists. */
  #canonicalizeNavigation(replace: boolean): void {
    if (this.#boardId !== null) return;
    const effective = this.#effectiveNavigation();
    this.#navigation = effective;
    if (this.hashMode === 'off') return;
    writeNavigationToUrl(effective, replace);
  }

  #onHashChange = (): void => {
    this.#navigation = readNavigationFromHash();
    this.#canonicalizeNavigation(true);
    this.requestUpdate();
    this.#notify();
    this.dispatchEvent(
      new CustomEvent('dpk-navigate', {
        detail: { navigation: this.#navigation },
        bubbles: true,
        composed: true,
      }),
    );
  };

  #refreshCommentTargets = (): void => {
    this.#targetObserver?.disconnect();
    this.#providers = findComponentProviders(this, (root) => {
      if (this.isConnected) this.#targetObserver?.observe(root, { childList: true, subtree: true });
    });
    if (!this.#controller) return;
    assignElementActions(this.#providers, this.#controller.actions);
    assignElementComments(this.#providers, this.#controller.actions);
    const own = readComponentSnapshot(this.#providers);
    const borrowed = this.adoptedComponentProviders();
    this.#controller.setComponentSnapshot(
      borrowed.length === 0 ? own : { targets: own.targets, providers: [...own.providers, ...borrowed] },
    );
    this.#announceComponentSnapshot();
  };

  /**
   * The component providers an enclosing root reads through this element though
   * this element does not hand them actions: a page's content is its page's
   * board, so the page owns that draft. A template on its own has none.
   */
  protected adoptedComponentProviders(): ComponentSnapshot['providers'] {
    return [];
  }

  /**
   * A page's content tells its page when what its components registered moved
   * (a target appeared, an element action's result arrived), so the page can
   * read it again. Only a content announces: the page itself would hear its own
   * event and refresh in a circle.
   */
  #announceComponentSnapshot(): void {
    if (this.#boardId === null || !this.#controller) return;
    const snapshot = this.#controller.componentSnapshot;
    const signature = JSON.stringify([snapshot.targets, snapshot.providers]);
    if (signature === this.#componentSignature) return;
    this.#componentSignature = signature;
    this.dispatchEvent(new CustomEvent('dpk-comment-targets-change', { bubbles: true, composed: true }));
  }

  #onCommentRequest = (event: Event): void => {
    // Even a rejected request belongs to its nearest template, never an ancestor.
    event.stopPropagation();
    if (!(event instanceof CustomEvent) || !this.#controller) return;
    const detail: unknown = event.detail;
    if (typeof detail !== 'object' || detail === null || !('target' in detail) || typeof detail.target !== 'string')
      return;
    this.#refreshCommentTargets();
    const targets = this.controller.definition.commentTargets(this.derivation.state, this.navigation);
    if (!targets.some((target) => target.value === detail.target)) return;
    this.requestComment(detail.target);
  };

  #onCommentSubmit = (event: Event): void => {
    event.stopPropagation();
    if (!(event instanceof CustomEvent) || !event.cancelable || !this.#controller) return;
    const parsed = safeParse(componentCommentSubmissionSchema, event.detail);
    if (!parsed.success) return;
    this.#refreshCommentTargets();
    const { target, body, quote } = parsed.output;
    const targets = this.controller.definition.commentTargets(this.derivation.state, this.navigation);
    if (!targets.some((option) => option.value === target)) return;
    const outcome = this.dispatch({
      type: COMMENT_ACTION,
      target,
      payload: quote === undefined ? { body } : { body, quote },
    });
    // Cancelling acknowledges that this host accepted the local submission.
    if (outcome.ok) event.preventDefault();
  };

  /** A component records a change request against one of its registered elements. */
  #onElementAction = (event: Event): void => {
    event.stopPropagation();
    if (!(event instanceof CustomEvent) || !event.cancelable || !this.#controller) return;
    const parsed = safeParse(componentElementActionSchema, event.detail);
    if (!parsed.success) return;
    this.#refreshCommentTargets();
    const { type, target, payload } = parsed.output;
    const targets = this.controller.definition.commentTargets(this.derivation.state, this.navigation);
    if (!targets.some((option) => option.value === target)) return;
    const outcome = this.dispatch({ type, target, payload });
    if (outcome.ok) event.preventDefault();
  };

  /** `data-dpk-navigate="step=next"` and `data-dpk-comment="step:x"` sugar. */
  #onClick = (event: Event): void => {
    for (const node of event.composedPath()) {
      if (!(node instanceof Element)) continue;
      if (node === this || node.hasAttribute('data-template')) break;
      const nav = node.getAttribute('data-dpk-navigate');
      if (nav !== null) {
        event.preventDefault();
        this.navigate(parseHash(nav.includes('=') ? nav : `step=${nav}`));
        return;
      }
      const comment = node.getAttribute('data-dpk-comment');
      if (comment !== null) {
        event.preventDefault();
        this.requestComment(comment);
        return;
      }
    }
  };

  /** Assigns light-DOM previews to the frame slots the template rendered. */
  #routePreviews(): void {
    this.#previewRouter.route();
  }
}
