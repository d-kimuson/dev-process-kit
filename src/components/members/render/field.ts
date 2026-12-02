import { css, html, type TemplateResult } from 'lit';

import { initialOf, memberToneStyle, type Member } from '../../../core/members';

/** The words the assignee field shows; each content passes its own dictionary's. */
export type AssigneeFieldMessages = {
  /** The field's heading, e.g. 「担当者」. */
  readonly label: string;
  /** The link on the heading's right that opens the settings on the members. */
  readonly manage: string;
  /** The chip that clears the assignee. */
  readonly none: string;
  /** Shown instead of the chips while the content has no members yet. */
  readonly empty: string;
};

export type AssigneeFieldProps = {
  readonly messages: AssigneeFieldMessages;
  readonly members: readonly Member[];
  /** The member the item is assigned to, or `null`. */
  readonly selectedId: string | null;
  readonly pick: (memberId: string | null) => void;
  readonly manage: () => void;
};

/**
 * Who a card or a story is assigned to: a radio group of chips — "none" plus
 * one per member — and, on the heading's right, the link to the settings that
 * keeps the members. Shared by the contents that have assignees, so the field
 * reads and behaves the same in the map's panel and the kanban's.
 */
export const renderAssigneeField = (props: AssigneeFieldProps): TemplateResult => {
  const { messages, members, selectedId, pick, manage } = props;
  return html`<section class="member-field" data-testid="assignee-field">
    <div class="member-field-head">
      <span class="member-field-label">${messages.label}</span>
      <button class="member-manage" type="button" @click=${() => manage()}>${messages.manage}</button>
    </div>
    ${
      members.length === 0
        ? html`<p class="member-empty">${messages.empty}</p>`
        : html`<div class="member-chips" role="radiogroup" aria-label=${messages.label}>
            <button
              class="member-chip"
              type="button"
              role="radio"
              data-assignee=""
              aria-checked=${String(selectedId === null)}
              @click=${() => {
                if (selectedId !== null) pick(null);
              }}
            >
              ${messages.none}
            </button>
            ${members.map(
              (member) => html`<button
                class="member-chip"
                type="button"
                role="radio"
                data-assignee=${member.id}
                aria-checked=${String(member.id === selectedId)}
                style=${memberToneStyle(member.tone)}
                @click=${() => {
                  if (member.id !== selectedId) pick(member.id);
                }}
              >
                <span class="member-chip-avatar" aria-hidden="true">${initialOf(member.name)}</span>${member.name}
              </button>`,
            )}
          </div>`
    }
  </section>`;
};

export const assigneeFieldStyles = css`
  .member-field {
    display: grid;
    gap: 7px;
    min-width: 0;
  }
  .member-field-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .member-field-label {
    color: var(--dpk-ink-faint);
    font-family: var(--dpk-mono);
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .member-manage {
    margin-left: auto;
    padding: 0;
    border: 0;
    background: none;
    color: var(--dpk-ink-faint);
    font: inherit;
    font-size: 11.5px;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }
  .member-manage:hover {
    color: var(--dpk-ink);
  }
  .member-manage:focus-visible {
    outline: none;
    border-radius: var(--dpk-radius-xs);
    box-shadow: var(--dpk-focus);
  }
  .member-empty {
    margin: 0;
    color: var(--dpk-ink-faint);
    font-size: 12px;
  }
  .member-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }
  .member-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px 3px 4px;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: 999px;
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink-soft);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition:
      border-color 140ms var(--dpk-ease),
      background 140ms var(--dpk-ease),
      color 140ms var(--dpk-ease);
  }
  .member-chip[data-assignee=''] {
    padding-left: 10px;
  }
  .member-chip:hover {
    border-color: color-mix(in oklab, var(--tone, var(--dpk-blue)) 45%, var(--dpk-rule-strong));
  }
  .member-chip:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .member-chip[aria-checked='true'] {
    border-color: color-mix(in oklab, var(--tone, var(--dpk-blue)) 55%, transparent);
    background: color-mix(in oklab, var(--tone, var(--dpk-blue)) 12%, var(--dpk-paper-raised));
    color: var(--dpk-ink);
  }
  .member-chip-avatar {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--tone, var(--dpk-blue));
    color: var(--dpk-paper-raised);
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
  }
`;
