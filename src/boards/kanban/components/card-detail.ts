import { css, html, LitElement, nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { KanbanMessages } from '../messages';

import { cardAtom } from '../../../components/atoms/render/card';
import { linkIcon, linkStyles } from '../../../components/atoms/render/link';
import {
  dependencyPickerStyles,
  renderDependencyPicker,
  type DependencyChoiceView,
  type DependencyPicker,
  type DependencySearch,
} from '../../../components/dependencies/render/picker';
import { assigneeFieldStyles, renderAssigneeField } from '../../../components/members/render/field';
import { iconClose } from '../../../core/render/icons';
import { controls, tokens } from '../../../core/theme-styles';
import { onCommit } from '../../../lib/dom/events';
import { describeLink } from '../../../lib/link-label';
import {
  ADD_CARD_LINK,
  ADD_CARD_TAG,
  REMOVE_CARD_LINK,
  REMOVE_CARD_TAG,
  SET_CARD_ASSIGNEE,
  SET_CARD_DESCRIPTION,
  SET_CARD_TITLE,
  cardKey,
  dependencyChoices,
  dependentsOf,
  findCard,
  isCardFinished,
  type KanbanCard,
  type KanbanData,
} from '../model';

/** What the detail asks of its board: each returns whether a template recorded it. */
export type CardDetailActions = {
  edit(type: string, payload: Readonly<Record<string, unknown>>): boolean;
  move(column: string): boolean;
  /** Opens the page's settings on the members, where the assignees are kept. */
  openMembers(): void;
  /** Moves the panel to another card, when a dependency row is pressed. */
  open(cardId: string): void;
  /**
   * Puts an edge on or takes it off, seen from this card: `blocker` is a card
   * this one waits on, `dependent` is one that waits on this. Adding a
   * dependent is the same edge recorded against the other card.
   */
  edge(side: 'blocker' | 'dependent', otherId: string, on: boolean): boolean;
};

const detailStyles = css`
  :host {
    display: grid;
    align-content: start;
    gap: 18px;
  }
  .kanban-detail-title {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: -0.01em;
  }
  .kanban-detail-title dpk-inline-edit,
  .kanban-detail-field > dpk-inline-edit {
    display: block;
    margin: 0 -4px;
  }
  .kanban-detail-field {
    display: grid;
    gap: 7px;
    min-width: 0;
  }
  .kanban-statuses {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .kanban-status {
    padding: 4px 11px;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: 999px;
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink-soft);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .kanban-status[aria-pressed='true'] {
    border-color: color-mix(in srgb, var(--dpk-blue) 55%, transparent);
    background: var(--dpk-blue-soft);
    color: var(--dpk-blue);
  }
  .kanban-status:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .kanban-tag-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .kanban-tag {
    gap: 2px;
    padding-right: 2px;
  }
  .kanban-tag-remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: inherit;
    cursor: pointer;
    opacity: 0.7;
  }
  .kanban-tag-remove:hover,
  .kanban-tag-remove:focus-visible {
    background: color-mix(in srgb, var(--dpk-ink) 8%, transparent);
    opacity: 1;
    outline: none;
  }
  .kanban-tag-remove svg {
    width: 11px;
    height: 11px;
  }
  .kanban-tag-add {
    flex: 1 1 110px;
    min-width: 90px;
    font-size: 12px;
  }
  .kanban-link-list {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .kanban-link-list li {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    border: 1px solid var(--dpk-rule);
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-paper-sunken);
  }
  .kanban-link {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 6px 8px;
    color: var(--dpk-ink-soft);
    font-family: var(--dpk-mono);
    font-size: 11.5px;
    font-weight: 600;
    text-decoration: none;
  }
  .kanban-link span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .kanban-link:hover span {
    text-decoration: underline;
  }
  .kanban-link svg {
    flex: none;
    width: 12px;
    height: 12px;
  }
  .kanban-link-remove {
    flex: none;
    width: 24px;
    height: 24px;
    margin-right: 4px;
  }
  .kanban-link-add {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .kanban-link-add [data-role='link-url'] {
    flex: 1 1 100%;
    font-size: 12px;
  }
  .kanban-link-add [data-role='link-label'] {
    flex: 1 1 120px;
    font-size: 12px;
  }
  .kanban-link-add .dpk-btn {
    flex: none;
  }
  .kanban-detail-note {
    margin: 0;
    color: var(--dpk-ink-faint);
    font-size: 11.5px;
  }
  .kanban-dep-side {
    display: grid;
    gap: 5px;
    min-width: 0;
  }
  .kanban-dep-side h4 {
    margin: 0;
    color: var(--dpk-ink-soft);
    font-size: 11.5px;
    font-weight: 650;
  }
  .kanban-dep-empty {
    margin: 0;
    color: var(--dpk-ink-faint);
    font-size: 12px;
  }
  .kanban-dep-list {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .kanban-dep-list li {
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }
  .kanban-dep-name {
    display: flex;
    flex: 1 1 auto;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    padding: 3px 6px;
    border: 0;
    border-radius: var(--dpk-radius-xs);
    background: none;
    color: var(--dpk-ink);
    font: inherit;
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
  }
  .kanban-dep-name:hover {
    background: var(--dpk-paper-sunken);
  }
  .kanban-dep-name:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .kanban-dep-key {
    flex: none;
    color: var(--dpk-ink-faint);
    font-family: var(--dpk-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
  }
  .kanban-dep-name > span:last-child {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .kanban-dep-list li[data-finished='true'] .kanban-dep-name {
    color: var(--dpk-ink-faint);
  }
  .kanban-error {
    margin: 0;
    padding: 4px 7px;
    border-radius: var(--dpk-radius-xs);
    background: var(--dpk-accent-soft);
    color: var(--dpk-accent);
    font-size: 11.5px;
    line-height: 1.4;
  }
`;

/**
 * A card's detail, drawn in the side panel: its title, status, assignee,
 * tags, description and links, each edited in place through the board's
 * element actions. The panel keys it on the card, so what is half typed here
 * never moves to another card.
 */
export class DpkInternalKanbanCardDetail extends LitElement {
  static override styles: CSSResultGroup = [
    tokens,
    controls,
    cardAtom,
    linkStyles,
    assigneeFieldStyles,
    dependencyPickerStyles,
    detailStyles,
  ];

  static override properties = {
    card: { attribute: false },
    data: { attribute: false },
    messages: { attribute: false },
    actions: { attribute: false },
    failed: { state: true },
    search: { state: true },
  };

  declare card: KanbanCard | null;
  declare data: KanbanData | null;
  declare messages: KanbanMessages | null;
  declare actions: CardDetailActions | null;
  /** An edit from here that no template recorded. */
  declare failed: boolean;
  /** What is typed into the dependency picker whose list is open; one is open at most. */
  declare search: DependencySearch | null;

  constructor() {
    super();
    this.card = null;
    this.data = null;
    this.messages = null;
    this.actions = null;
    this.failed = false;
    this.search = null;
  }

  #edit(type: string, payload: Readonly<Record<string, unknown>>): boolean {
    const accepted = this.actions?.edit(type, payload) ?? false;
    this.failed = !accepted;
    return accepted;
  }

  #move(column: string): void {
    this.failed = !(this.actions?.move(column) ?? false);
  }

  #onTagKey(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    const tag = input.value.trim();
    if (tag === '') return;
    if (this.#edit(ADD_CARD_TAG, { tag })) input.value = '';
  }

  #onAddLink(event: Event): void {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    const url = form.querySelector<HTMLInputElement>('[data-role="link-url"]')?.value.trim() ?? '';
    const label = form.querySelector<HTMLInputElement>('[data-role="link-label"]')?.value.trim() ?? '';
    if (url === '') return;
    if (this.#edit(ADD_CARD_LINK, label === '' ? { url } : { url, label })) form.reset();
  }

  #renderAssignee(card: KanbanCard, data: KanbanData, m: KanbanMessages): TemplateResult {
    return html`<section class="kanban-detail-field">
      ${renderAssigneeField({
        messages: {
          label: m.cardAssigneeLabel,
          manage: m.manageMembers,
          none: m.noAssignee,
          empty: m.cardNoMembers,
        },
        members: data.members,
        selectedId: card.assigneeId,
        pick: (memberId) => this.#edit(SET_CARD_ASSIGNEE, { memberId }),
        manage: () => this.actions?.openMembers(),
      })}
      ${card.assignee === null ? nothing : html`<p class="kanban-detail-note">${m.legacyAssignee(card.assignee)}</p>`}
    </section>`;
  }

  /** What the card waits on and what waits on it, each edited from here, like the USM panel's. */
  #renderDependencies(card: KanbanCard, data: KanbanData, m: KanbanMessages): TemplateResult {
    const picker: DependencyPicker = {
      search: this.search,
      set: (search) => (this.search = search),
    };
    const choicesFor =
      (side: 'blocker' | 'dependent') =>
      (query: string): readonly DependencyChoiceView[] =>
        dependencyChoices(data, card.id, side, query).map(({ card: other, place }) => ({
          id: other.id,
          label: other.title,
          place: [cardKey(other), ...place],
        }));
    const edge = (side: 'blocker' | 'dependent', otherId: string, on: boolean): void => {
      this.failed = !(this.actions?.edge(side, otherId, on) ?? false);
    };
    const row = (other: KanbanCard, side: 'blocker' | 'dependent'): TemplateResult =>
      html`<li
        data-blocker=${side === 'blocker' ? other.id : nothing}
        data-dependent=${side === 'dependent' ? other.id : nothing}
        data-finished=${String(isCardFinished(data, other))}
      >
        <button class="kanban-dep-name" type="button" @click=${() => this.actions?.open(other.id)}>
          <span class="kanban-dep-key">${cardKey(other)}</span><span>${other.title}</span>
        </button>
        <button
          class="dpk-icon-btn"
          type="button"
          data-role="remove"
          aria-label=${side === 'blocker' ? m.removeBlockerAria(other.title) : m.removeDependentAria(other.title)}
          @click=${() => edge(side, other.id, false)}
        >
          ${iconClose()}
        </button>
      </li>`;
    const blockers = card.blockedBy.flatMap((id) => {
      const other = findCard(data, id);
      return other === undefined ? [] : [other];
    });
    const dependents = dependentsOf(data, card.id);
    return html`<section class="kanban-detail-field kanban-deps">
      <span class="dpk-label">${m.cardDependenciesLabel}</span>
      <div class="kanban-dep-side">
        <h4>${m.cardBlockersLabel}</h4>
        ${
          blockers.length === 0
            ? html`<p class="kanban-dep-empty">${m.cardNoBlockers}</p>`
            : html`<ul class="kanban-dep-list">
                ${blockers.map((other) => row(other, 'blocker'))}
              </ul>`
        }
        ${renderDependencyPicker({
          side: 'blocker',
          label: m.addBlockerPlaceholder,
          noMatch: m.noDependencyMatch,
          choicesFor: choicesFor('blocker'),
          state: picker,
          pick: (id) => edge('blocker', id, true),
        })}
      </div>
      <div class="kanban-dep-side">
        <h4>${m.cardDependentsLabel}</h4>
        ${
          dependents.length === 0
            ? html`<p class="kanban-dep-empty">${m.cardNoDependents}</p>`
            : html`<ul class="kanban-dep-list">
                ${dependents.map((other) => row(other, 'dependent'))}
              </ul>`
        }
        ${renderDependencyPicker({
          side: 'dependent',
          label: m.addDependentPlaceholder,
          noMatch: m.noDependencyMatch,
          choicesFor: choicesFor('dependent'),
          state: picker,
          pick: (id) => edge('dependent', id, true),
        })}
      </div>
    </section>`;
  }

  /**
   * The picker's choices show while its field has the focus; once the focus
   * left, the search goes with it. The highlighted choice is kept in sight as
   * the arrow keys move it.
   */
  protected override updated(): void {
    if (this.search === null) return;
    const field = this.shadowRoot?.activeElement ?? null;
    if (!field?.matches('.dep-search')) {
      this.search = null;
      return;
    }
    const active = field.getAttribute('aria-activedescendant');
    if (active) this.renderRoot.querySelector(`#${CSS.escape(active)}`)?.scrollIntoView?.({ block: 'nearest' });
  }

  protected override render(): TemplateResult | typeof nothing {
    const card = this.card;
    const data = this.data;
    const m = this.messages;
    if (card === null || data === null || m === null) return nothing;
    return html`
      <div class="kanban-detail-title">
        <dpk-inline-edit
          wrap
          .value=${card.title}
          .label=${m.cardTitleLabel}
          @dpk-commit=${onCommit((title) => this.#edit(SET_CARD_TITLE, { title }))}
        ></dpk-inline-edit>
      </div>
      <section class="kanban-detail-field">
        <span class="dpk-label">${m.cardStatusLabel}</span>
        <div class="kanban-statuses">
          ${data.columns.map(
            (column) => html`<button
              class="kanban-status"
              type="button"
              aria-pressed=${String(column.id === card.column)}
              @click=${() => this.#move(column.id)}
            >
              ${column.label}
            </button>`,
          )}
        </div>
      </section>
      ${this.#renderAssignee(card, data, m)} ${this.#renderDependencies(card, data, m)}
      <section class="kanban-detail-field">
        <span class="dpk-label">${m.cardTagsLabel}</span>
        <div class="kanban-tag-row">
          ${card.tags.map(
            (tag) => html`<span class="dpk-pill kanban-tag"
              >${tag}<button
                type="button"
                class="kanban-tag-remove"
                aria-label=${m.removeTagAria(tag)}
                @click=${() => this.#edit(REMOVE_CARD_TAG, { tag })}
              >
                ${iconClose()}
              </button></span
            >`,
          )}
          <input
            class="dpk-input kanban-tag-add"
            aria-label=${m.cardTagsPlaceholder}
            placeholder=${m.cardTagsPlaceholder}
            @keydown=${(event: KeyboardEvent) => this.#onTagKey(event)}
          />
        </div>
      </section>
      <section class="kanban-detail-field">
        <span class="dpk-label">${m.cardDescriptionLabel}</span>
        <dpk-inline-edit
          multiline
          markdown
          .value=${card.description ?? ''}
          .label=${m.cardDescriptionLabel}
          .placeholder=${m.cardDescriptionPlaceholder}
          @dpk-commit=${onCommit((description) => this.#edit(SET_CARD_DESCRIPTION, { description }))}
        ></dpk-inline-edit>
      </section>
      <section class="kanban-detail-field">
        <span class="dpk-label">${m.cardLinksLabel}</span>
        ${
          card.links.length === 0
            ? nothing
            : html`<ul class="kanban-link-list">
                ${card.links.map((link) => {
                  const described = describeLink(link.url);
                  return html`<li>
                    <a class="kanban-link" href=${link.url} target="_blank" rel="noopener noreferrer"
                      >${linkIcon(described.kind)}<span>${link.label ?? described.text}</span></a
                    >
                    <button
                      type="button"
                      class="dpk-icon-btn kanban-link-remove"
                      aria-label=${m.removeLinkAria(link.url)}
                      @click=${() => this.#edit(REMOVE_CARD_LINK, { url: link.url })}
                    >
                      ${iconClose()}
                    </button>
                  </li>`;
                })}
              </ul>`
        }
        <form class="kanban-link-add" @submit=${(event: Event) => this.#onAddLink(event)}>
          <input
            class="dpk-input"
            data-role="link-url"
            type="url"
            inputmode="url"
            autocomplete="off"
            aria-label=${m.cardLinkUrlPlaceholder}
            placeholder=${m.cardLinkUrlPlaceholder}
          />
          <input
            class="dpk-input"
            data-role="link-label"
            autocomplete="off"
            aria-label=${m.cardLinkLabelPlaceholder}
            placeholder=${m.cardLinkLabelPlaceholder}
          />
          <button class="dpk-btn" type="submit">${m.addLinkButton}</button>
        </form>
      </section>
      ${this.failed ? html`<p class="kanban-error" role="alert">${m.notRecorded}</p>` : nothing}
    `;
  }
}

export const defineKanbanCardDetail = (): void => {
  if (!customElements.get('dpk-internal-kanban-card-detail'))
    customElements.define('dpk-internal-kanban-card-detail', DpkInternalKanbanCardDetail);
};
