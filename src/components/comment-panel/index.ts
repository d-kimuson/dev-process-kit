import { LitElement, nothing, type TemplateResult } from 'lit';

import type { HandoffOutcome } from '../../core/claude-handoff';
import type { Derivation } from '../../core/derive';
import type { DispatchOutcome, Navigation, ViewDefinition, ValidationIssue } from '../../core/types';

import { buildAgentBrief } from '../../core/export';
import { LocaleController } from '../../core/locale-controller';
import { TextSubmitKeyController } from '../../core/text-submit-controller';
import { FRAMEWORK_VERSION } from '../../core/version';
import { copyText } from '../../lib/dom/clipboard';
import { panelMessages } from './messages';
import {
  commentEditSubmission,
  commentSubmission,
  initialPanelState,
  reducePanel,
  type PanelEvent,
  type PanelIntent,
} from './model';
import { presentPanel, type PanelInputs, type PanelSection } from './present';
import { panelStyles } from './styles';
import { renderPanel } from './view';

export type CommentPanelCallbacks = {
  readonly onDelete?: (id: string) => void;
  readonly onClear?: () => void;
  readonly onComment?: (target: string, body: string, quote?: string) => DispatchOutcome;
  /** Rewrites a posted comment; without it the comments have no edit button. */
  readonly onEditComment?: (id: string, body: string) => DispatchOutcome;
  /** Moves the reader to a target a card names; without it a card's target is only a label. */
  readonly onShowTarget?: (ref: string) => void;
};

const sectionOf = (value: string | null): PanelSection => (value === 'changes' || value === 'comments' ? value : 'all');

/** Public adapter: owns state references, lifecycle and effects, not presentation rules. */
export class DpkCommentPanel extends LitElement {
  static override styles = panelStyles;
  static override properties = {
    definition: { attribute: false },
    state: { attribute: false },
    navigation: { attribute: false },
    derivation: { attribute: false },
    issues: { attribute: false },
    pendingTarget: { attribute: false },
    pendingQuote: { attribute: false },
    onDelete: { attribute: false },
    onClear: { attribute: false },
    onComment: { attribute: false },
    onEditComment: { attribute: false },
    onShowTarget: { attribute: false },
    canShowTarget: { attribute: false },
    exportBrief: { attribute: false },
    authorOf: { attribute: false },
    canEditComment: { attribute: false },
    sendToClaude: { attribute: false },
    embedded: { type: Boolean },
    headless: { type: Boolean },
    section: { type: String },
  };

  /** `changes` or `comments` shows that part of the draft alone; anything else shows both. */
  declare section: string | null;

  declare embedded: boolean;
  /** Hides the heading alone, for a host that names the section itself. */
  declare headless: boolean;
  declare definition: ViewDefinition<unknown> | null;
  declare state: unknown;
  declare navigation: Navigation;
  declare derivation: Derivation<unknown> | null;
  declare issues: readonly ValidationIssue[];
  declare pendingTarget: string | null;
  /** The words of the page the pending request is about, when the reader commented on a selection. */
  declare pendingQuote: string | null;
  declare onDelete: CommentPanelCallbacks['onDelete'];
  declare onClear: CommentPanelCallbacks['onClear'];
  declare onComment: CommentPanelCallbacks['onComment'];
  declare onEditComment: CommentPanelCallbacks['onEditComment'];
  declare onShowTarget: CommentPanelCallbacks['onShowTarget'];
  /** Which targets `onShowTarget` can take: a card names its target as a button only for those. */
  declare canShowTarget: ((ref: string) => boolean) | undefined;
  declare exportBrief: (() => string) | undefined;
  /** Who wrote an entry of a draft shared between readers; shown beside its target. */
  declare authorOf: ((id: string) => string | undefined) | undefined;
  /** Which comments `onEditComment` takes; all of them when unset. */
  declare canEditComment: ((id: string) => boolean) | undefined;
  /** Set by the template inside a Claude Artifact that can reach Claude; shows the send button. */
  declare sendToClaude: (() => Promise<HandoffOutcome>) | undefined;
  #ui = initialPanelState();
  /** Where focus goes after the next render: an editor that just opened, or the edit button it closed into. */
  #focus: { readonly kind: 'editor' | 'edit-button'; readonly id: string } | null = null;
  readonly #i18n = new LocaleController(this);
  readonly #textSubmit = new TextSubmitKeyController(this);

  constructor() {
    super();
    this.embedded = false;
    this.headless = false;
    this.definition = null;
    this.state = undefined;
    this.navigation = {};
    this.derivation = null;
    this.issues = [];
    this.pendingTarget = null;
    this.pendingQuote = null;
    this.section = null;
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if ((changed.has('pendingTarget') || changed.has('pendingQuote')) && this.pendingTarget) {
      this.#ui = reducePanel(this.#ui, { kind: 'target-requested', ref: this.pendingTarget });
      this.#ui = reducePanel(this.#ui, { kind: 'quote', quote: this.pendingQuote });
    }
  }

  protected override updated(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('pendingTarget') && this.pendingTarget && this.isConnected) {
      this.renderRoot.querySelector('textarea')?.focus();
    }
    const focus = this.#focus;
    if (focus) {
      this.#focus = null;
      const item = [...this.renderRoot.querySelectorAll<HTMLElement>('.item')].find(
        (element) => element.dataset['id'] === focus.id,
      );
      item?.querySelector<HTMLElement>(focus.kind === 'editor' ? '.item-editor textarea' : '.item-edit')?.focus();
    }
  }

  #inputs(): PanelInputs<unknown> | null {
    if (!this.definition || !this.derivation) return null;
    return {
      definition: this.definition,
      state: this.state,
      navigation: this.navigation,
      derivation: this.derivation,
      issues: this.issues,
      sendable: this.sendToClaude !== undefined,
      editable: this.onEditComment !== undefined,
      locale: this.#i18n.locale,
      submitKey: this.#textSubmit.label,
      section: sectionOf(this.section),
      ...(this.authorOf === undefined ? {} : { authorOf: this.authorOf }),
      ...(this.canEditComment === undefined ? {} : { canEdit: this.canEditComment }),
      ...(this.canShowTarget === undefined ? {} : { canShow: this.canShowTarget }),
    };
  }

  protected override render(): TemplateResult | typeof nothing {
    const inputs = this.#inputs();
    return inputs
      ? renderPanel(panelMessages(this.#i18n.locale), presentPanel(inputs, this.#ui), this.#send, {
          embedded: this.embedded,
          headless: this.headless,
        })
      : nothing;
  }

  #update(event: PanelEvent): void {
    this.#ui = reducePanel(this.#ui, event);
    this.requestUpdate();
  }

  #send = (intent: PanelIntent): void => {
    switch (intent.kind) {
      case 'show':
        this.onShowTarget?.(intent.ref);
        return;
      case 'delete':
        this.onDelete?.(intent.id);
        return;
      case 'clear':
        this.onClear?.();
        return;
      case 'copy':
        void this.#copy();
        return;
      case 'send':
        void this.#sendToClaude();
        return;
      case 'edit-start':
        this.#focus = { kind: 'editor', id: intent.id };
        this.#update(intent);
        return;
      case 'edit-cancel': {
        const editing = this.#ui.editing;
        if (editing) this.#focus = { kind: 'edit-button', id: editing.id };
        this.#update(intent);
        return;
      }
      case 'edit-save': {
        const edit = commentEditSubmission(this.#ui);
        if (!edit || !this.onEditComment) return;
        // A rejected edit keeps the editor and its text, like a rejected comment.
        if (!this.onEditComment(edit.id, edit.body).ok) return;
        this.#focus = { kind: 'edit-button', id: edit.id };
        this.#update({ kind: 'edited' });
        return;
      }
      case 'submit': {
        const inputs = this.#inputs();
        if (!inputs || !this.onComment) return;
        const submission = commentSubmission(this.#ui, presentPanel(inputs, this.#ui).target.ref);
        if (!submission) return;
        const outcome =
          submission.quote === undefined
            ? this.onComment(submission.target, submission.body)
            : this.onComment(submission.target, submission.body, submission.quote);
        if (!outcome.ok) return;
        this.#update({ kind: 'submitted' });
        return;
      }
      default:
        this.#update(intent);
    }
  };

  async #sendToClaude(): Promise<void> {
    const send = this.sendToClaude;
    if (!send || this.#ui.send.kind === 'pending') return;
    this.#update({ kind: 'send-started' });
    const request = this.#ui.sendRequest;
    const outcome = await send().catch((): HandoffOutcome => ({ ok: false, reason: 'error' }));
    if (this.isConnected) this.#update({ kind: 'send-finished', request, outcome });
  }

  /** The brief carries the canonical draft JSON too, so it is the one thing to copy. */
  async #copy(): Promise<void> {
    const inputs = this.#inputs();
    if (!inputs) return;
    this.#update({ kind: 'copy-started' });
    const request = this.#ui.copyRequest;
    try {
      const text =
        this.exportBrief?.() ??
        buildAgentBrief(
          {
            ...inputs.derivation,
            navigation: inputs.navigation,
            issues: inputs.issues,
          },
          inputs.definition,
          FRAMEWORK_VERSION,
        );
      const ok = await copyText(text);
      if (this.isConnected) this.#update({ kind: 'copy-finished', request, ok });
    } catch {
      if (this.isConnected) this.#update({ kind: 'copy-finished', request, ok: false });
    }
  }
}

export type { ActionInput } from '../../core/types';
export const defineCommentPanel = (): void => {
  if (!customElements.get('dpk-comment-panel')) customElements.define('dpk-comment-panel', DpkCommentPanel);
};
