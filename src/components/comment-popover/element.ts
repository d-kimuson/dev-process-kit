import { LitElement, css, html, type CSSResultGroup, type PropertyValues } from 'lit';

import type { CommentTargetOption } from '../../core/types';

import { COMMENT_SUBMIT_EVENT } from '../../core/events';
import { LocaleController } from '../../core/locale-controller';
import { controls, popoverSurface, tokens } from '../../core/theme-styles';
import { CommentPopoverController } from '../comment-composer/controller';
import { commentPopoverMessages } from './messages';

export class DpkCommentPopover extends LitElement {
  static override styles: CSSResultGroup = [
    tokens,
    controls,
    popoverSurface,
    css`
      :host {
        position: relative;
        display: inline-block;
      }
      .comment-error {
        margin: 0;
        font-size: 11px;
        color: var(--dpk-accent);
        animation: dpk-rise-in var(--dpk-dur-fast) var(--dpk-ease-out);
      }
    `,
  ];

  static override properties = {
    target: { type: String },
    label: { type: String },
    open: { type: Boolean, reflect: true },
  };

  declare target: string;
  declare label: string | null;
  declare open: boolean;

  readonly #i18n = new LocaleController(this);
  readonly #popover = new CommentPopoverController(this);

  constructor() {
    super();
    this.target = '';
    this.label = null;
    this.open = false;
    // A plain light-DOM listener, not a shadow-root one: it sees every click
    // that bubbles through the host, including a slotted trigger's — no
    // reliance on how a given DOM implementation retargets slotted clicks.
    this.addEventListener('click', this.#onTriggerClick);
  }

  #onTriggerClick = (): void => {
    this.open = true;
  };

  get commentTargets(): readonly CommentTargetOption[] {
    if (this.target.length === 0) return [];
    return [{ value: this.target, label: this.label ?? this.target }];
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('target')) {
      if (this.target.length === 0) this.removeAttribute('data-dpk-target');
      else this.setAttribute('data-dpk-target', this.target);
    }
    if (!changed.has('open')) return;
    if (this.open && !this.#popover.isOpen) this.#popover.open(this.target, this, this.label ?? undefined);
    else if (!this.open && this.#popover.isOpen) this.#popover.close();
  }

  protected override updated(): void {
    this.#popover.sync(this.renderRoot.querySelector<HTMLElement>('.comment-pop'));
    if (this.open !== this.#popover.isOpen) this.open = this.#popover.isOpen;
  }

  protected override render(): unknown {
    return html`<slot></slot>${this.#popover.render({
        locale: this.#i18n.locale,
        errorMessage: commentPopoverMessages(this.#i18n.locale).sendFailed,
        submit: (target, body, quote) => this.#submit(target, body, quote),
      })}`;
  }

  /** There is no board here: an enclosing template saves the comment, cancelling the event once it has. */
  #submit(target: string, body: string, quote?: string): boolean {
    return !this.dispatchEvent(
      new CustomEvent(COMMENT_SUBMIT_EVENT, {
        detail: quote === undefined ? { target, body } : { target, body, quote },
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
  }
}
