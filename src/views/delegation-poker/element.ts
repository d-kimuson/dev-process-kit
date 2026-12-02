import { html } from 'lit';

import type { Locale } from '../../core/i18n';
import type { ShellRegions, ViewRenderContext } from '../../core/shell/contracts';
import type { DelegationPokerState } from './model';

import { ViewElement } from '../../core/element';
import { SelectControllerRegistry } from '../../core/select/controller';
import { delegationPokerDefinitionFor } from './definition';
import { skipConfirmPreference, type SkipConfirmPreference } from './dom/confirm-preference';
import { delegationPokerIntents, type PendingPlay, type PokerIntents } from './intents';
import { delegationPokerMessages } from './messages';
import { parsePlayMode } from './mode';
import { presentPokerPage, type PokerPageView } from './present';
import { renderBoard, renderEmpty, renderSummary } from './render/board';
import { renderConfirm, type ConfirmHandlers } from './render/confirm';
import { delegationPokerStyles } from './styles';

type Context = ViewRenderContext<DelegationPokerState>;

export type DelegationPokerSurface = {
  readonly vm: PokerPageView;
  readonly intents: PokerIntents;
};

/**
 * `<dpk-view-delegation-poker>` — the element keeps only what `mode="strict"` needs on top of the
 * board: the card awaiting confirmation, and the reader's opt-out.
 */
export class DpkViewDelegationPoker extends ViewElement<DelegationPokerState, DelegationPokerSurface> {
  static override styles = [ViewElement.styles, delegationPokerStyles];

  static override properties = {
    mode: { type: String },
    pending: { state: true },
    skipConfirm: { state: true },
  };

  /** `mode="strict"` makes a played card final; anything else is `lax`. */
  declare mode: string | null;
  declare private pending: PendingPlay | null;
  declare private skipConfirm: boolean;

  #preference: SkipConfirmPreference | null = null;
  /** Set when the dialog opens or closes, consumed by the next `updated()`. */
  #focus: 'dialog' | { readonly decisionId: string; readonly level: number } | null = null;
  /** One agree select per decision row, since each row needs its own stable open/active state. */
  readonly #agreeSelects = new SelectControllerRegistry(this);

  constructor() {
    super();
    this.mode = null;
    this.pending = null;
    this.skipConfirm = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#preference = skipConfirmPreference(this.storage !== 'off' && this.storage !== 'memory');
    this.skipConfirm = this.#preference.read();
  }

  protected override definitionFor(locale: Locale) {
    return delegationPokerDefinitionFor(locale);
  }

  protected override renderSurface(context: Context): DelegationPokerSurface {
    const m = delegationPokerMessages(this.locale);
    const intents = this.#intents(context);
    return {
      vm: presentPokerPage(m, context.state, parsePlayMode(this.mode), context.commentCount),
      intents,
    };
  }

  protected override renderRegions({ vm, intents }: DelegationPokerSurface): ShellRegions {
    const props = { vm, intents, m: delegationPokerMessages(this.locale), agreeSelects: this.#agreeSelects };
    const body = vm.board.rows.length === 0 ? renderEmpty(props) : renderBoard(props);
    return {
      header: renderSummary(props),
      main: html`${body}${renderConfirm(props.m, this.pending, this.#confirmHandlers(intents))}`,
    };
  }

  protected override updated(): void {
    super.updated();
    const focus = this.#focus;
    if (focus === null) return;
    this.#focus = null;
    if (focus === 'dialog') {
      this.renderRoot.querySelector<HTMLButtonElement>('[data-testid="confirm-play-ok"]')?.focus();
      return;
    }
    this.renderRoot
      .querySelector<HTMLButtonElement>(`[data-decision="${focus.decisionId}"] .cell-play[data-level="${focus.level}"]`)
      ?.focus();
  }

  #intents(context: Context): PokerIntents {
    return delegationPokerIntents(
      context,
      delegationPokerMessages(this.locale),
      parsePlayMode(this.mode),
      this.skipConfirm,
      {
        confirm: (pending) => {
          this.pending = pending;
          this.#focus = 'dialog';
        },
      },
    );
  }

  #confirmHandlers(intents: PokerIntents): ConfirmHandlers {
    const close = (pending: PendingPlay): void => {
      this.pending = null;
      this.#focus = { decisionId: pending.decisionId, level: pending.level };
    };
    return {
      toggleSkip: (skip) => {
        if (this.pending !== null) this.pending = { ...this.pending, skip };
      },
      confirm: () => {
        const pending = this.pending;
        if (pending === null) return;
        if (pending.skip) {
          this.#preference?.remember();
          this.skipConfirm = true;
        }
        intents.applyPlay(pending.decisionId, pending.level);
        close(pending);
      },
      cancel: () => {
        if (this.pending !== null) close(this.pending);
      },
    };
  }
}

export const defineDelegationPokerElement = (): void => {
  if (!customElements.get('dpk-view-delegation-poker'))
    customElements.define('dpk-view-delegation-poker', DpkViewDelegationPoker);
};
