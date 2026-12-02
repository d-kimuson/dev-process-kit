import { LitElement, html, type CSSResultGroup, type PropertyDeclarations, type TemplateResult } from 'lit';

import { DialogController } from '../../core/dialog/controller';
import { renderDialogShell, type DialogSize } from '../../core/dialog/render';
import { dialogStyles } from '../../core/dialog/styles';
import { LocaleController } from '../../core/locale-controller';
import { controls, tokens } from '../../core/theme-styles';
import { dialogMessages, type DialogMessages } from './messages';

export type { DialogCloseReason, DialogCloseDetail } from '../../core/dialog/controller';
export type { DialogSize } from '../../core/dialog/render';

export class DpkDialog extends LitElement {
  static override styles: CSSResultGroup = [tokens, controls, dialogStyles];

  static override properties: PropertyDeclarations = {
    open: { type: Boolean, reflect: true },
    label: { type: String },
    size: { type: String, reflect: true },
  };

  declare open: boolean;
  declare label: string | null;
  declare size: DialogSize | null;

  readonly #i18n = new LocaleController(this);
  readonly #dialog = new DialogController(this, {
    dialog: () => this.renderRoot.querySelector('dialog'),
    open: () => this.open,
    // Closing always goes through the engine (`DialogController.hostUpdated`),
    // which is what moves focus back and announces `dpk-dialog-close` once.
    dismiss: () => {
      this.open = false;
    },
  });
  #hasFooter = false;

  constructor() {
    super();
    this.open = false;
    this.label = null;
    this.size = 'md';
  }

  show(): void {
    this.open = true;
  }

  close(): void {
    this.open = false;
  }

  protected override render(): TemplateResult {
    const m: DialogMessages = dialogMessages(this.#i18n.locale);
    const label = this.label ?? '';
    return renderDialogShell({
      label,
      closeLabel: m.close,
      controller: this.#dialog,
      size: this.normalizedSize,
      heading: html`<slot name="heading">${label}</slot>`,
      content: html`<slot></slot>`,
      footer: html`<slot name="footer" @slotchange=${this.#onFooterChange}></slot>`,
      footerHidden: !this.#hasFooter,
    });
  }

  get normalizedSize(): DialogSize {
    return this.size === 'sm' || this.size === 'lg' ? this.size : 'md';
  }

  readonly #onFooterChange = (event: Event): void => {
    if (!(event.target instanceof HTMLSlotElement)) return;
    const has = event.target.assignedElements({ flatten: true }).length > 0;
    if (has === this.#hasFooter) return;
    this.#hasFooter = has;
    this.requestUpdate();
  };
}
