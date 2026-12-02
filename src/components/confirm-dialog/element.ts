import { LitElement, type CSSResultGroup } from 'lit';

import { ConfirmDialogController, type ConfirmDialogOptions } from '../../core/confirm-dialog/controller';
import { controls, tokens } from '../../core/theme-styles';

export type { ConfirmDialogOptions } from '../../core/confirm-dialog/controller';

export class DpkConfirmDialog extends LitElement {
  static override styles: CSSResultGroup = [tokens, controls];

  readonly #dialog = new ConfirmDialogController(this);

  ask(options: ConfirmDialogOptions): Promise<boolean> {
    return this.#dialog.ask(options);
  }

  protected override render(): unknown {
    return this.#dialog.render();
  }
}
