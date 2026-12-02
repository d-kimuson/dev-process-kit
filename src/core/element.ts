import { LitElement, html, nothing, type CSSResultGroup, type PropertyDeclarations, type TemplateResult } from 'lit';
import { safeParse } from 'valibot';

import type { HandoffOutcome } from './claude-handoff';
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
import { LOCALES, type Locale } from './i18n';
import { iconChecklist, iconComment, iconHistory, iconMoon, iconQuestion, iconSun, brandMark } from './icons';
import { defineLayoutElements, type DpkInternalLayoutSidebar } from './layouts/index';
import {
  DEFAULT_SIDEBAR_LAYOUT,
  DEFAULT_SIDEBAR_PANE,
  type SidebarLayout,
  type SidebarSide,
} from './layouts/sidebar/model';
import { coreMessages, LANGUAGE_NAMES } from './messages';
import { EMPTY_NAVIGATION, formatHash, parseHash, patchNavigation } from './navigation';
import { inDraftPage, pageDeliveryOf, pageHostOf, pageNameOf, type PageHost } from './page/host';
import { pageNavigation, pagePatchFor } from './page/navigation';
import { resolvePageTarget } from './page/page-target';
import { PANEL_HOST, panelHostOf, type PanelDetail, type PanelHost } from './panel/host';
import { parsePanelMode, SETTINGS_SECTION, type DetailIntent } from './panel/model';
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
import { floatingMenuStyles, renderFloatingMenu, renderFloatingMenuSlot } from './shell/floating-menu-view';
import { collectBadges, GrillBadgeController } from './shell/grill-badges';
import {
  openQuestionOf,
  presentGrillPanel,
  renderGrillPanel,
  type GrillPanelIntents,
  type GrillRoundSelection,
} from './shell/grill-panel';
import { HandoffDockController } from './shell/handoff-dock-controller';
import { HeaderHeightController } from './shell/header-height-controller';
import { LocaleChoiceController } from './shell/locale-choice-controller';
import { readNavigationFromHash, writeNavigationToUrl } from './shell/navigation';
import { PreviewRouter } from './shell/preview-router';
import { findTarget, highlightTarget, revealTarget } from './shell/reveal';
import { ReviewPopoverController } from './shell/review-popover-controller';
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
const REVIEW_ID = 'dpk-review';

const isPopoverOpen = (element: Element): boolean => {
  try {
    return element.matches(':popover-open');
  } catch {
    return false;
  }
};

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

const countOf = (count: number): string | null => (count > 0 ? String(count) : null);

type ReviewSection = 'changes' | 'questions' | 'comments';

/** Structural: the element up the tree has its own state type, and only the settings entry point is used. */
type SettingsRoot = {
  readonly board: string | null;
  openSettings(sectionId?: string): void;
};

type BadgeRegion = 'main' | 'sidebar';

export abstract class ViewElement<S> extends LitElement {
  static override styles: CSSResultGroup = [
    chromeStyles,
    contextMenuStyles,
    dialogStyles,
    floatingMenuStyles,
    supplementStyles,
  ];

  /** Annotated so subclasses may declare their own reactive state without repeating the shell's attributes. */
  static override properties: PropertyDeclarations = {
    storageKey: { type: String, attribute: 'storage-key' },
    storage: { type: String },
    hash: { type: String },
    notes: { type: String },
    theme: { type: String },
    panel: { type: String, reflect: true },
    notesOpen: { state: true },
    reviewSection: { state: true },
  };

  /** `storage-key="..."` overrides the default LocalStorage key. */
  declare storageKey: string | null;
  /** `storage="off"` disables persistence entirely. */
  declare storage: string | null;
  /** `hash="off"` leaves `location.hash` alone, for a view embedded where the hash belongs to something else. */
  declare hash: string | null;
  /** Closed by default; `notes="on"` (or `"comments"`) opens it on the review comments, `notes="changes"` on the changes, `notes="questions"` on the questions. */
  declare notes: string | null;
  /** `theme="light|dark"` fixes the default palette; the reader's header toggle overrides it. */
  declare theme: string | null;
  /** `panel="open"` opens the side panel on a first visit, `panel="none"` offers none; the reader's own open or close wins on later visits. */
  declare panel: string | null;
  declare notesOpen: boolean;
  declare reviewSection: ReviewSection;
  #grill: Grill = EMPTY_GRILL;
  #grillError: string | null = null;
  #grillOpen: string | null = null;
  #grillRound: GrillRoundSelection = 'current';
  #focusFreeText: string | null = null;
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
  #showing: object | null = null;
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
  /** Check Mode: reader-only, never part of the draft; reuses the change log `#notices` already parsed. */
  #checkMode = new CheckModeController(this, {
    persist: () => this.storage !== 'off' && this.storage !== 'memory',
    storageKey: () => this.storageKey ?? defaultStorageKey(this.definition.name),
    log: () => this.#notices.log,
  });
  /** Confirms before Check Mode's "off" clears every mark. */
  readonly #confirmDialog = new ConfirmDialogController(this);
  readonly #popovers = new PopoverController(this);
  /** The right-click menu; it attaches its own `contextmenu` listener on this element. */
  readonly #contextMenu = new ContextMenuController(this, {
    state: () => this.controller.derivation.state,
    messages: () => contextMenuMessages(this.locale),
  });
  /** The settings section the panel shows; the kit's display section until the reader picks another. */
  #settingsSection: string = SETTINGS_DISPLAY_SECTION;
  readonly #undoRedoIntents: UndoRedoIntents = {
    undo: () => this.controller.undo(),
    redo: () => this.controller.redo(),
  };
  /** The reader's spot for the floating menu, kept per content: view state, never part of the draft. */
  readonly #floatingMenu = new FloatingMenuController(this, {
    surface: () => this.renderRoot.querySelector<HTMLElement>('.dpk-floating-menu'),
    header: () => this.renderRoot.querySelector<HTMLElement>('.dpk-menu-slot'),
    area: () => this.#menuArea(),
    persistKey: () => (this.storage === 'off' || this.storage === 'memory' ? null : this.#persistedName),
  });
  constructor() {
    super();
    new ReviewPopoverController(this, {
      surface: () => this.renderRoot.querySelector<HTMLElement>(`#${REVIEW_ID}`),
      anchor: () => this.renderRoot.querySelector('.dpk-floating-menu'),
      trigger: () => this.renderRoot.querySelector('.dpk-review-toggles'),
      open: () => this.notesOpen,
      close: () => {
        this.notesOpen = false;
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
              this.notesOpen && this.reviewSection === 'questions'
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
    // A board renders no header of its own: its panels stay clear of the
    // screen's, inherited from the page root through the flattened tree.
    new HeaderHeightController(this, () =>
      this.#boardId === null ? this.renderRoot.querySelector<HTMLElement>('.dpk-header') : null,
    );
  }

  /** The template in one language; called again whenever the locale changes. */
  protected abstract definitionFor(locale: Locale): ViewDefinition<S>;

  readonly #langSelect = new SelectController(this);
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
  #textSubmitChoice = new TextSubmitChoiceController(
    this,
    () => this.storage !== 'off' && this.storage !== 'memory',
    () => this.#boardId === null,
  );
  #textSubmit = new TextSubmitKeyController(this);
  #definition: { readonly locale: Locale; readonly value: ViewDefinition<S> } | undefined;

  #controller: DraftController<S> | undefined;
  #navigation: Navigation = EMPTY_NAVIGATION;
  #pendingCommentTarget: string | null = null;
  readonly #listeners = new Set<(snapshot: ViewSnapshot<S>) => void>();
  /** The base JSON: read on start, re-read when the element gains or is given a different one. */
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
  /** The id this template has as a board of `<dpk-page>`, or `null` when it is the page root; a board's draft, hash and review belong to the page. */
  #boardId: string | null = null;
  #boardLocale: Locale | undefined;
  /** Undo/redo shortcuts belong to the page as a whole, not to any one board; created once. */
  #undoRedoKeyboardReady = false;
  /** A standalone view's side panel: its author's `slot="panel"` sections and what its boards hand it; a page's content has none. */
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

  /** The reader's pick from the header, else the closest `lang`. */
  get locale(): Locale {
    return this.#boardHost()?.locale() ?? this.#localeChoice.locale;
  }

  /** `null` while the reader keeps that state in memory or turns storage off, so it lasts this page load only. */
  protected get persistKey(): string | null {
    if (this.storage === 'off' || this.storage === 'memory') return null;
    return this.storageKey ?? defaultStorageKey(this.definition.name);
  }

  get definition(): ViewDefinition<S> {
    const locale = this.locale;
    if (this.#definition?.locale !== locale) this.#definition = { locale, value: this.definitionFor(locale) };
    return this.#definition.value;
  }

  /** A page resolves a board's targets through this, not `definition`, or an `element:…` target reads as `target-missing` forever. */
  get liveDefinition(): ViewDefinition<S> {
    return this.#controller?.definition ?? this.definition;
  }

  /** A standalone view owns a side panel; a page's content leaves it to its page, and the app to its pages. */
  protected get ownsPanel(): boolean {
    return this.#boardId === null;
  }

  /** The boards inside reach the panel through this. */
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

  openPanel(section?: string): void {
    this.#panel.open(section);
  }

  closePanel(): void {
    this.#panel.setOpen(false);
  }

  #detailHost: PanelHost | null = null;
  #withdrawDetail: (() => void) | null = null;
  /** The key of the detail the panel was last handed, to tell a new selection from a re-render. */
  #detailKey: string | null = null;
  #openDetail = false;

  protected get providesPanelDetail(): boolean {
    return false;
  }

  protected renderPanelDetail(_context: ViewRenderContext<S>): PanelDetail | null {
    return null;
  }

  /** `open` for a view whose selection is only ever the reader's explicit pick (a click, a link). */
  protected get panelDetailIntent(): DetailIntent {
    return 'select';
  }

  /** Opens the panel on the selection's detail after the next render, even when the selection stays the same. */
  protected openPanelDetail(): void {
    this.#openDetail = true;
    this.requestUpdate();
  }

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

  protected settingsPanelHost(): PanelHost | null {
    return this.ownsPanel ? this.#panel : null;
  }

  #settings: { readonly host: PanelHost; readonly locale: Locale; readonly withdraw: () => void } | null = null;

  protected get settingsShown(): boolean {
    const host = this.#settings?.host;
    return host !== undefined && host.isOpen && host.section === SETTINGS_SECTION;
  }

  #syncSettings(): void {
    const host = this.#boardId === null && this.#controller ? this.settingsPanelHost() : null;
    const locale = this.locale;
    const current = this.#settings;
    if (current !== null && current.host === host && current.locale === locale) {
      if (this.settingsShown) host.invalidate(this);
      return;
    }
    current?.withdraw();
    this.#settings =
      host === null
        ? null
        : {
            host,
            locale,
            withdraw: host.provideSettings(this, {
              label: coreMessages(locale).settings,
              render: () => this.#renderSettingsPanel(),
            }),
          };
  }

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
        this.notes === 'on' ||
        this.notes === 'open' ||
        this.notes === 'comments' ||
        this.notes === 'changes' ||
        this.notes === 'questions';
      this.reviewSection = this.notes === 'changes' || this.notes === 'questions' ? this.notes : 'comments';
    }
    this.#start();
    if (this.#boardId === null && this.hashMode !== 'off') window.addEventListener('hashchange', this.#onHashChange);
    this.addEventListener('click', this.#onClick);
    this.addEventListener('dpk-comment-targets-change', this.#refreshCommentTargets);
    this.addEventListener('dpk-comment-request', this.#onCommentRequest);
    this.addEventListener('dpk-comment-submit', this.#onCommentSubmit);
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
    this.#settings?.withdraw();
    this.#settings = null;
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

  /** A parser may upgrade the element before appending its child nodes: wait one microtask, then fall back to `emptyBase()` so a genuinely empty element still renders. */
  #start(attempt = 0): void {
    if (this.#controller) {
      this.#controller.reopen();
      this.#subscribe();
      return;
    }
    // A page's content may upgrade before <dpk-page> is: wait for its page, so the page's
    // delivery promise exists when the content decides what its `api.ready` waits for.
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
    // A board follows the page's language, picked in the page's header.
    if (host !== null && this.#controller && this.#boardLocale !== host.locale()) {
      this.#boardLocale = host.locale();
      this.#controller.setTemplate(this.definition);
    }
    // Before the render, so the panel this element owns draws the detail and the settings in the same update.
    this.#syncPanelDetail();
    this.#syncSettings();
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

  /** Publishes the room the floating menu takes at the right edge, so toasts and the content's own top-right controls step aside instead of sitting under it. */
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

  get api(): ViewApi<S> {
    this.#api ??= this.#createApi();
    return this.#api;
  }

  /** Resolves once this element has read its own base and owns its controller. `api.ready` resolves later for a page's content: after the page hands it its part of the draft. */
  get started(): Promise<void> {
    return this.#startedPromise;
  }

  get controller(): DraftController<S> {
    if (!this.#controller) throw new Error(`<${this.tagName.toLowerCase()}> is not initialized yet`);
    return this.#controller;
  }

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

  /** Whether this template draws its own sidebar column right now; a page's rail reads this on its active board. */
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

  /** A no-op when the template has no sidebar to fold. */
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

  /** The review's Clear: a shared draft loses other readers' changes too, so the reader is asked first. */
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

  requestComment(target: string | ActionTarget): void {
    if (this.#boardId !== null) {
      this.#boardHost()?.requestComment(targetRef(this.#toPageTarget(target, 'page')));
      return;
    }
    this.#pendingCommentTarget = typeof target === 'string' ? target : targetRef(target);
    this.notesOpen = true;
    this.reviewSection = 'comments';
    this.requestUpdate();
  }

  /** Without its draft started, none: there is no state to describe yet. */
  get settingsSections(): readonly BoundSettingsSection[] {
    if (!this.#controller) return [];
    const context = this.#renderContext();
    return this.#bindSettingsSections(this.renderSettingsSections(context));
  }

  /** A board has no chrome of its own: it asks the element that owns the page to open its settings, so one panel shows what the reader is looking at. */
  openSettings(sectionId: string = SETTINGS_DISPLAY_SECTION): void {
    const root = this.#settingsRoot();
    if (root === null || root === this) {
      this.#settingsSection = sectionId;
      this.#syncSettings();
      const host = this.#settings?.host;
      host?.invalidate(this);
      host?.open(SETTINGS_SECTION, { focus: true });
      return;
    }
    root.openSettings(sectionId);
  }

  protected abstract renderRegions(context: ViewRenderContext<S>): ShellRegions;

  /** The sections after the kit's own `display` and `appearance`, in reading order; one shows at a time. */
  protected renderSettingsSections(_context: ViewRenderContext<S>): readonly SettingsSection<S>[] {
    return [];
  }

  /** `null` when the template has no switches; a host that shows another element's settings overrides it. */
  protected settingsSwitches(context: ViewRenderContext<S>): SettingsSwitches | null {
    const settings = this.definition.settings?.(context.state);
    if (settings === undefined || settings.items.length === 0) return null;
    return { settings, flip: (input) => void this.dispatch(input) };
  }

  /** It opens the panel on the settings, and closes the panel again while it shows them. */
  protected get settingsTriggerIntents(): SettingsTriggerIntents {
    return {
      open: this.settingsShown,
      toggle: () => {
        if (this.settingsShown) {
          this.#settings?.host.close();
          return;
        }
        this.openSettings();
      },
    };
  }

  /** Inside a Claude Artifact that declared `comments` (and `db` for long reviews); `false` everywhere else. */
  protected get canSendToClaude(): boolean {
    return this.#claude.available;
  }

  protected sendToClaude(): Promise<HandoffOutcome> {
    return this.#claude.send({
      brief: this.api.exportBrief(),
      draft: serializeDraft(this.derivation.actions),
      anchor: this,
    });
  }

  protected renderReviewPanel(context: ViewRenderContext<S>): TemplateResult {
    return html`<dpk-comment-panel
      .definition=${this.controller.definition}
      .state=${context.state}
      .navigation=${context.navigation}
      .derivation=${this.derivation}
      .issues=${this.controller.lastIssues}
      .exportBrief=${() => this.api.exportBrief()}
      .sendToClaude=${this.canSendToClaude ? () => this.sendToClaude() : undefined}
      .pendingTarget=${this.#pendingCommentTarget}
      .section=${this.#reviewSection === 'questions' ? null : this.#reviewSection}
      .onDelete=${(id: string) => this.removeAction(id)}
      .onEditComment=${(id: string, body: string) => this.editComment(id, body)}
      .onClear=${() => void this.#clearFromReview()}
      .authorOf=${this.controller.sync === null ? undefined : (id: string) => this.controller.authorOf(id)?.name}
      .canEditComment=${this.controller.sync === null ? undefined : (id: string) => this.controller.isOwnAction(id)}
      .onComment=${(target: string, body: string) => {
        const outcome = this.dispatch({ type: COMMENT_ACTION, target, payload: { body } });
        if (outcome.ok) this.#pendingCommentTarget = null;
        return outcome;
      }}
    ></dpk-comment-panel>`;
  }

  protected renderChrome(context: ViewRenderContext<S>, regions: ShellRegions): TemplateResult {
    if (this.#boardId !== null) return this.#renderBoardChrome(regions);
    const draftCount = context.actions.length;
    const { changeCount, commentCount } = this.reviewCounts(context);
    // The header ellipsizes a long title; its `title` attribute has it whole.
    const title = this.definition.title(context.state);
    const messages = coreMessages(this.locale);
    return html`
      <dpk-internal-layout-app class="dpk-shell">
        <header slot="header" class="dpk-header">
          <span class="dpk-brand" aria-hidden="true">${brandMark()}</span>
          ${this.renderHeaderLead(context)}
          <div class="dpk-title">
            <h1 title=${title}>${title}</h1>
          </div>
          <div class="dpk-header-slot">
            ${regions.header ?? nothing}
            <slot name="header"></slot>
          </div>
          ${this.#renderSyncStatus()}
          <div class="dpk-header-tools">${this.#renderLanguageSelect()} ${this.#renderThemeToggle()}</div>
          <dpk-internal-layout-panel-launchers
            .host=${this.settingsPanelHost()}
            .locale=${this.locale}
          ></dpk-internal-layout-panel-launchers>
          ${renderSettingsTrigger(messages, this.settingsTriggerIntents)}
          ${renderFloatingMenuSlot(messages, this.#floatingMenu.placement, { toHeader: this.#floatingMenu.toHeader })}
        </header>
        ${this.#renderPanelFrame(this.#renderBody(regions))} ${this.#renderFooter(regions)}
        <div slot="overlay" class="dpk-overlay">
          ${this.#renderMenu(changeCount, commentCount)} ${this.#renderReviewPopover(context)}
          ${this.#renderHandoffDock(draftCount)} ${this.#renderNoticeList()} ${this.#renderNoticeToasts()}
          ${this.#confirmDialog.render()}
        </div>
      </dpk-internal-layout-app>
    `;
  }

  /** Only a chrome owner with things to switch between has anything there: the app's page switcher. */
  protected renderHeaderLead(_context: ViewRenderContext<S>): TemplateResult | typeof nothing {
    return nothing;
  }

  /** The template's own header controls in a bar, then its sidebar, main column and footer; the header, floating menu and review are the page's. */
  #renderBoardChrome(regions: ShellRegions): TemplateResult {
    // The page's header names the page and holds its settings; a bar stays only for the template's own header.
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

  /** The screen's one floating menu: drawn by the element that owns the chrome, never by a page content inside it. */
  #renderMenu(changeCount: number, commentCount: number): TemplateResult {
    const messages = coreMessages(this.locale);
    return renderFloatingMenu(
      messages,
      this.#floatingMenu.placement,
      {
        undoRedo: renderUndoRedo(this.controller.canUndo, this.controller.canRedo, messages, this.#undoRedoIntents),
        review: this.#renderReviewToggles(changeCount, commentCount),
        checkMode: this.#renderCheckModeToggle(),
        notices: this.#renderNoticeBell(),
      },
      { grip: this.#floatingMenu.grip },
      this.#floatingMenu.dragging,
    );
  }

  /** The screen less the header's own row, so a menu docked to the top edge never covers the header's controls. */
  #menuArea(): MenuArea {
    const width = window.innerWidth || document.documentElement.clientWidth;
    const height = window.innerHeight || document.documentElement.clientHeight;
    const header = this.renderRoot.querySelector<HTMLElement>('.dpk-header');
    const top = Math.min(header?.getBoundingClientRect().height ?? 0, height);
    return { left: 0, top, width, height: height - top };
  }

  #renderBody(regions: ShellRegions): TemplateResult {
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
          : html`<div slot=${layout.side} class="dpk-sidebar">
              ${regions.sidebar ?? nothing}
              <slot name="sidebar"></slot>
            </div>`
      }
      <main class="dpk-main">
        <div class="dpk-main-body" ?data-fill=${fill}>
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
      ? html`<footer slot="footer" class="dpk-footer">
          ${regions.footer ?? nothing}
          <slot name="footer"></slot>
        </footer>`
      : nothing;
  }

  /** An `undefined` badge means the section has nothing to count. */
  #renderReviewToggle(
    section: ReviewSection,
    label: string,
    icon: TemplateResult,
    badge: string | null | undefined,
  ): TemplateResult {
    const pressed = this.notesOpen && this.#reviewSection === section;
    return html`<button
      class="dpk-chrome-action dpk-review-toggle"
      type="button"
      data-section=${section}
      aria-controls=${REVIEW_ID}
      aria-pressed=${pressed ? 'true' : 'false'}
      aria-label=${badge === undefined ? label : `${label} (${badge ?? 0})`}
      data-tooltip=${label}
      @click=${() => {
        this.notesOpen = !pressed;
        this.reviewSection = section;
      }}
    >
      ${icon} ${badge === null || badge === undefined ? nothing : html`<span class="dpk-review-badge">${badge}</span>`}
    </button>`;
  }

  /** Pressing the button shown closes the review; another switches it over. */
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

  /** Changes, answers and comments all share one draft, so the menu tells them apart here. */
  protected reviewCounts(context: ViewRenderContext<S>): { changeCount: number; commentCount: number } {
    const draftCount = context.actions.length;
    const commentCount = context.actions.filter((action) => action.type === COMMENT_ACTION).length;
    // An answer is shown with its question, unless it no longer fits one.
    const stale = new Set(this.derivation.stale.map((entry) => entry.action.id));
    const answerCount = context.actions.filter((action) => isAnswerAction(action) && !stale.has(action.id)).length;
    return { changeCount: draftCount - commentCount - answerCount, commentCount };
  }

  /** Kept in the tree while closed, so a comment half written survives closing it. */
  #renderReviewPopover(context: ViewRenderContext<S>): TemplateResult {
    const messages = coreMessages(this.locale);
    const section = this.#reviewSection;
    const label =
      section === 'changes'
        ? messages.reviewChanges
        : section === 'questions'
          ? messages.grill
          : messages.reviewComments;
    return html`<div
      id=${REVIEW_ID}
      class="dpk-review"
      popover="manual"
      role="dialog"
      aria-label=${label}
      data-section=${section}
    >
      ${section === 'questions' ? this.#renderQuestions(context.actions.length) : nothing}
      ${this.renderReviewPanel(context)}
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

  #advance(questionId: string): void {
    const next = nextOpenQuestion(this.#grill, this.derivation.answers, questionId);
    if (next === null) return;
    this.#grillOpen = next;
    this.requestUpdate();
  }

  #settleQuestions(): void {
    if (!this.notesOpen || this.#reviewSection !== 'questions') return;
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

  /** In the sidebar's own column for a mark in it, since the sidebar scrolls on its own; a corner badge in the main column would cover the line it marks. */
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

  /** Its list is drawn beside the menu rather than inside it: the menu is a blurred surface, which would make it the list's containing block. */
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

  #placeNoticeList(): void {
    const list = this.renderRoot.querySelector<HTMLElement>(`#${NOTICE_LIST_ID}`);
    const bell = this.renderRoot.querySelector('.dpk-bell');
    if (!list || !bell || isPopoverOpen(list)) return;
    this.#popovers.open(list, bell, {
      width: NOTICE_LIST_SIZE.width,
      height: Math.min(NOTICE_LIST_SIZE.height, window.innerHeight - 96),
    });
  }

  async #showChange(entry: ChangeEntry): Promise<void> {
    // A later "Show" supersedes this one while it waits for the target to render.
    const request = {};
    this.#showing = request;
    const state = this.derivation.state;
    const target =
      entry.target === null
        ? null
        : (this.definition.canonicalTarget?.(state, parseTargetRef(entry.target)) ?? parseTargetRef(entry.target));
    const jump = jumpOf({ ...entry, target: target && targetRef(target) }, (candidate) =>
      this.definition.navigationFor ? this.definition.navigationFor(state, candidate) : null,
    );
    if (!jump) return;
    if (jump.navigate) this.navigate(jump.navigate);
    if (target === null) return;
    if (target.type === GRILL_TARGET_TYPE) this.#openQuestion(target.id);
    else this.showTarget(target);
    const ref = targetRef(target);
    // The target renders once the navigation and the components below settle.
    for (let frame = 0; frame < REVEAL_FRAMES; frame += 1) {
      await this.updateComplete;
      await nextFrame();
      if (this.#showing !== request) return;
      const element = findTarget(this, ref);
      if (element === null || element.getClientRects().length === 0) continue;
      revealTarget(this, element);
      highlightTarget(element);
      return;
    }
  }

  /** Runs after the template's `navigationFor` patch is applied, before the element is looked for. */
  protected showTarget(_target: ActionTarget): void {}

  #renderHandoffDock(draftCount: number): TemplateResult | typeof nothing {
    const vm = this.#presentDock(draftCount, this.notesOpen);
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

  #renderLanguageSelect(): TemplateResult {
    const locale = this.locale;
    const label = coreMessages(locale).language;
    return this.#langSelect.render({
      options: LOCALES.map((candidate) => ({ value: candidate, label: LANGUAGE_NAMES[candidate] })),
      value: locale,
      onChange: (value) => {
        const picked = LOCALES.find((candidate) => candidate === value);
        if (picked !== undefined) this.#localeChoice.pick(picked);
      },
      ariaLabel: label,
      className: 'dpk-lang-select',
    });
  }

  /** Turning it off would clear every mark, so it asks first (`#confirmDialog`); with nothing checked it skips the dialog and exits at once. */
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
      this.#checkMode.setEnabled(true);
      return;
    }
    if (!hasCheckedTargets(this.#checkMode.state)) {
      this.#checkMode.setEnabled(false);
      return;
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
  }

  #renderSyncStatus(): TemplateResult | typeof nothing {
    const sync = this.controller.sync;
    if (sync === null) return nothing;
    const label = syncStatusLabel(sync, coreMessages(this.locale));
    return html`<span
      class="dpk-sync-status"
      role="status"
      data-status=${sync.status}
      title=${sync.reason === undefined ? label : `${label}: ${sync.reason}`}
      >${label}</span
    >`;
  }

  #renderThemeToggle(): TemplateResult {
    const dark = this.dataset['theme'] === 'dark';
    const messages = coreMessages(this.locale);
    const label = dark ? messages.useLightTheme : messages.useDarkTheme;
    return html`<button
      class="dpk-theme-toggle"
      type="button"
      aria-label=${label}
      title=${label}
      @click=${() => this.#colorScheme.toggle(parseColorScheme(this.theme))}
    >
      ${dark ? iconSun() : iconMoon()}
    </button>`;
  }

  protected override render(): TemplateResult | typeof nothing {
    if (!this.#controller) return nothing;
    const context = this.#renderContext();
    return html`${this.renderChrome(context, this.renderRegions(context))}${this.#renderContextMenu()}`;
  }

  /** Built only while the panel shows them, since a template may build its sections from its whole state. */
  #renderSettingsPanel(): TemplateResult {
    const context = this.#renderContext();
    const apple = isApplePlatform();
    const appearance: SettingsAppearance = {
      pickLocale: (locale) => this.#localeChoice.pick(locale),
      scheme: this.#colorScheme.resolve(parseColorScheme(this.theme)),
      pickScheme: (next) => this.#colorScheme.pick(parseColorScheme(this.theme), next),
      textSubmit: this.#textSubmit.key,
      textSubmitKeys: TEXT_SUBMIT_KEYS,
      textSubmitLabel: (key) => textSubmitKeyLabel(key, apple),
      pickTextSubmit: (key) => this.#textSubmitChoice.pick(key),
    };
    return html`<dpk-internal-layout-settings
      .locale=${this.locale}
      .display=${this.settingsSwitches(context)}
      .appearance=${appearance}
      .sections=${this.#bindSettingsSections(this.renderSettingsSections(context))}
      .active=${this.#settingsSection}
      .onPick=${(id: string) => this.#pickSettingsSection(id)}
    ></dpk-internal-layout-settings>`;
  }

  protected get textSubmitLabel(): string {
    return this.#textSubmit.label;
  }

  #bindSettingsSections(sections: readonly SettingsSection<S>[]): readonly BoundSettingsSection[] {
    return sections.map((section) => ({
      id: section.id,
      label: section.label,
      render: () => section.render(this.#renderContext()),
    }));
  }

  #pickSettingsSection(id: string): void {
    this.#settingsSection = id;
    this.#settings?.host.invalidate(this);
  }

  /** Itself when it is the page root, the closest enclosing view or app when it is a board, `null` for a board with no page around it. */
  #settingsRoot(): SettingsRoot | null {
    if (this.#boardId === null) return this;
    let node: Node | null = this.parentNode;
    while (node !== null) {
      if (node instanceof ViewElement && node.board === null) return node;
      node = node.parentNode;
    }
    return null;
  }

  #renderContextMenu(): TemplateResult | typeof nothing {
    return this.#contextMenu.render();
  }

  /** The edge facing the main column resizes it; the reader's width is kept per template. */
  protected get sidebarLayout(): SidebarLayout {
    return DEFAULT_SIDEBAR_LAYOUT;
  }

  /** `flow` (default) pads it and scrolls; `fill` gives it the whole column edge to edge, without scrolling, for a canvas that pans inside. */
  protected get mainLayout(): 'flow' | 'fill' {
    return 'flow';
  }

  protected hasSidebarContent(): boolean {
    return this.querySelector(':scope > [slot="sidebar"]') !== null;
  }

  protected hasFooterContent(): boolean {
    return this.querySelector(':scope > [slot="footer"]') !== null;
  }

  protected context(): ViewRenderContext<S> {
    return this.#renderContext();
  }

  /** The page this board sits in, once the page is upgraded; `null` on a template of its own. */
  #boardHost(): PageHost | null {
    return this.#boardId === null ? null : pageHostOf(this);
  }

  /** Each board of a page keeps its own. */
  get #persistedName(): string {
    return this.#boardId === null ? this.definition.name : `${this.definition.name}@${this.#boardId}`;
  }

  #onPage<O>(
    operation: (host: PageHost) => O,
  ): O | { readonly ok: false; readonly issues: readonly [ValidationIssue] } {
    const host = this.#boardHost();
    if (host === null) return { ok: false, issues: [{ path: 'board', message: 'the page is not ready yet' }] };
    const outcome = operation(host);
    this.requestUpdate();
    return outcome;
  }

  /** Unqualified targets are this board's. */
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
    // A page's content answers `api.ready` only once the page has handed it its part of the draft.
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

  /** A page overrides it to look at its own children only, past the scripts of its boards. */
  protected scriptOf(selector: string): Element | null {
    return this.querySelector(selector);
  }

  /** A page the draft added has none until the agent writes it. */
  protected baseOptional(): boolean {
    return inDraftPage(this);
  }

  /** Waited for before the draft starts: a page waits for its boards. */
  protected pendingStart(): Promise<void> | null {
    return null;
  }

  /** A page waits for its boards and an app for its pages. */
  protected draftSettled(): boolean {
    return true;
  }

  /** Whether this root (never a board) owns `location.hash`; see `hash`. */
  protected get hashMode(): 'auto' | 'off' {
    return this.hash === 'off' ? 'off' : 'auto';
  }

  protected buildBrief(snapshot: ViewSnapshot<S>): string {
    return buildAgentBrief(
      snapshot,
      this.controller.definition,
      FRAMEWORK_VERSION,
      this.#notices.log?.addressed ?? EMPTY_ADDRESSED,
    );
  }

  /** Without their script the page asks nothing; a page overrides it to ask its boards' questions as well. */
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

  protected refreshGrill(): void {
    if (this.#boardId !== null || !this.#controller) return;
    this.#grill = this.readGrill();
    this.#controller.setGrill({ grill: this.#grill, locale: this.locale });
    this.requestUpdate();
  }

  /** A page reads a mark inside a board as that board's. */
  protected grillRefsOf(_mark: Element, token: string): readonly string[] {
    return [token];
  }

  /** The questions are written alongside it, so they are read again too, and the state shown is always the one the banner speaks about. */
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
    // Components replay their actions synchronously, so a component that just dispatched one
    // sees it applied as soon as its event returns. Their results are read back after.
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

  /** A page's content is its page's board, so the page owns that draft. */
  protected adoptedComponentProviders(): ComponentSnapshot['providers'] {
    return [];
  }

  /** Only a content announces: the page itself would hear its own event and refresh in a circle. */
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
    const { target, body } = parsed.output;
    const targets = this.controller.definition.commentTargets(this.derivation.state, this.navigation);
    if (!targets.some((option) => option.value === target)) return;
    const outcome = this.dispatch({ type: COMMENT_ACTION, target, payload: { body } });
    // Cancelling acknowledges that this host accepted the local submission.
    if (outcome.ok) event.preventDefault();
  };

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

  #routePreviews(): void {
    this.#previewRouter.route();
  }
}
