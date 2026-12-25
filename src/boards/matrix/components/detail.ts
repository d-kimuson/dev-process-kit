import { css, html, LitElement, nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { MatrixMessages } from '../messages';
import type { MatrixDetailView } from '../present';

import { controls, tokens } from '../../../core/theme-styles';
import { shownFields } from '../../base/components/detail-fields';
import { renderGlyph } from '../render/matrix';
import { glyphStyles } from '../styles';

/** What the detail asks of its board: each returns whether a template recorded it. */
export type MatrixDetailActions = {
  setMark(cell: string, mark: string | null): boolean;
  move(item: string, row: string, column: string): boolean;
  add(cell: string, label: string): boolean;
  openItem(id: string): void;
};

const detailStyles = css`
  :host {
    display: grid;
    align-content: start;
    gap: 16px;
  }
  .detail-name {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: -0.01em;
    overflow-wrap: anywhere;
  }
  dl {
    display: grid;
    gap: 14px;
    margin: 0;
  }
  .detail-field {
    display: grid;
    gap: 5px;
    min-width: 0;
  }
  dd {
    margin: 0;
    color: var(--dpk-ink);
    font-size: var(--dpk-text-sm, 13px);
    line-height: 1.55;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .detail-section {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  .mark-options {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .mark-option {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border: 1px solid var(--dpk-rule);
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink);
    font: inherit;
    font-size: var(--dpk-text-sm, 13px);
    cursor: pointer;
  }
  .mark-option:hover {
    border-color: var(--dpk-rule-hover);
  }
  .mark-option[aria-pressed='true'] {
    border-color: var(--dpk-accent);
    background: var(--dpk-accent-soft);
  }
  .mark-option:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .mark-slot {
    display: inline-grid;
    place-items: center;
    width: 16px;
    height: 16px;
  }
  .move-row {
    display: grid;
    grid-template-columns: 1fr 1fr auto;
    gap: 6px;
    align-items: end;
  }
  .move-row label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  select,
  input {
    min-width: 0;
  }
  .items {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .item-link {
    width: 100%;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--dpk-radius-xs);
    background: transparent;
    color: var(--dpk-ink);
    font: inherit;
    font-size: var(--dpk-text-sm, 13px);
    text-align: start;
    cursor: pointer;
  }
  .item-link:hover {
    background: var(--dpk-paper-sunken);
  }
  .error {
    margin: 0;
    color: var(--dpk-danger);
    font-size: var(--dpk-text-xs, 12px);
  }
`;

export class DpkInternalMatrixDetail extends LitElement {
  static override styles: CSSResultGroup = [tokens, controls, glyphStyles, detailStyles];

  static override properties = {
    detail: { attribute: false },
    messages: { attribute: false },
    actions: { attribute: false },
    _failed: { state: true },
    _moveRow: { state: true },
    _moveColumn: { state: true },
  };

  declare detail: MatrixDetailView | null;
  declare messages: MatrixMessages | null;
  declare actions: MatrixDetailActions | null;
  declare _failed: boolean;
  declare _moveRow: string | null;
  declare _moveColumn: string | null;
  #shownKey: string | null = null;

  constructor() {
    super();
    this.detail = null;
    this.messages = null;
    this.actions = null;
    this._failed = false;
    this._moveRow = null;
    this._moveColumn = null;
  }

  protected override willUpdate(): void {
    const key = this.detail === null ? null : `${this.detail.key}|${this.detail.move?.row}|${this.detail.move?.column}`;
    if (key !== this.#shownKey) {
      this.#shownKey = key;
      this._failed = false;
      this._moveRow = null;
      this._moveColumn = null;
    }
  }

  #record(accepted: boolean): void {
    this._failed = !accepted;
  }

  protected override render(): TemplateResult | typeof nothing {
    const { detail, messages: m, actions } = this;
    if (detail === null || m === null || actions === null) return nothing;
    const fields = shownFields(detail.fields);
    return html`
      <h3 class="detail-name">${detail.title}</h3>
      ${
        fields.length === 0
          ? nothing
          : html`<dl>
              ${fields.map(
                (field) =>
                  html`<div class="detail-field">
                    <dt class="dpk-label">${field.label}</dt>
                    <dd>${field.value}</dd>
                  </div>`,
              )}
            </dl>`
      }
      ${detail.marks === null ? nothing : this.#renderMarks(detail.marks, m, actions)}
      ${detail.move === null ? nothing : this.#renderMove(detail.move, m, actions)}
      ${
        detail.items.length === 0
          ? nothing
          : html`<div class="detail-section">
              <span class="dpk-label">${m.itemsField}</span>
              <ul class="items">
                ${detail.items.map(
                  (item) =>
                    html`<li>
                      <button type="button" class="item-link" @click=${() => actions.openItem(item.id)}>
                        ${item.label}
                      </button>
                    </li>`,
                )}
              </ul>
            </div>`
      }
      ${detail.add === null ? nothing : this.#renderAdd(detail.add.cell, m, actions)}
      ${this._failed ? html`<p class="error" role="alert">${m.notRecorded}</p>` : nothing}
    `;
  }

  #renderMarks(
    marks: NonNullable<MatrixDetailView['marks']>,
    m: MatrixMessages,
    actions: MatrixDetailActions,
  ): TemplateResult {
    return html`<div class="detail-section" role="group" aria-label=${m.markField}>
      <span class="dpk-label">${m.markField}</span>
      <div class="mark-options">
        ${marks.options.map(
          (option) =>
            html`<button
              type="button"
              class="mark-option"
              aria-pressed=${option.id === marks.current ? 'true' : 'false'}
              @click=${() => {
                if (option.id !== marks.current) this.#record(actions.setMark(marks.cell, option.id));
              }}
            >
              <span class="mark-slot">${option.mark === null ? nothing : renderGlyph(option.mark)}</span>${option.label}
            </button>`,
        )}
      </div>
    </div>`;
  }

  #renderMove(
    move: NonNullable<MatrixDetailView['move']>,
    m: MatrixMessages,
    actions: MatrixDetailActions,
  ): TemplateResult {
    const row = this._moveRow ?? move.row;
    const column = this._moveColumn ?? move.column;
    const unchanged = row === move.row && column === move.column;
    return html`<div class="detail-section">
      <span class="dpk-label">${m.moveTo}</span>
      <div class="move-row">
        <label>
          <span class="dpk-label">${move.rowLabel}</span>
          <select
            class="dpk-select"
            .value=${row}
            @change=${(event: Event) => {
              if (event.target instanceof HTMLSelectElement) this._moveRow = event.target.value;
            }}
          >
            ${move.rows.map((option) => html`<option value=${option.id} ?selected=${option.id === row}>${option.label}</option>`)}
          </select>
        </label>
        <label>
          <span class="dpk-label">${move.columnLabel}</span>
          <select
            class="dpk-select"
            .value=${column}
            @change=${(event: Event) => {
              if (event.target instanceof HTMLSelectElement) this._moveColumn = event.target.value;
            }}
          >
            ${move.columns.map(
              (option) => html`<option value=${option.id} ?selected=${option.id === column}>${option.label}</option>`,
            )}
          </select>
        </label>
        <button
          type="button"
          class="dpk-btn"
          ?disabled=${unchanged}
          @click=${() => this.#record(actions.move(move.item, row, column))}
        >
          ${m.moveButton}
        </button>
      </div>
    </div>`;
  }

  #renderAdd(cell: string, m: MatrixMessages, actions: MatrixDetailActions): TemplateResult {
    return html`<label class="detail-section">
      <span class="dpk-label">${m.addItemLabel}</span>
      <input
        class="dpk-input"
        type="text"
        placeholder=${m.addItemPlaceholder}
        @keydown=${(event: KeyboardEvent) => {
          const input = event.target;
          if (event.isComposing || event.key !== 'Enter' || !(input instanceof HTMLInputElement)) return;
          event.preventDefault();
          const label = input.value.trim();
          if (label === '') return;
          const accepted = actions.add(cell, label);
          this.#record(accepted);
          if (accepted) input.value = '';
        }}
      />
    </label>`;
  }
}

export const defineMatrixDetail = (): void => {
  if (!customElements.get('dpk-internal-matrix-detail'))
    customElements.define('dpk-internal-matrix-detail', DpkInternalMatrixDetail);
};
