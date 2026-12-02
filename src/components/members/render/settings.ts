import { css, html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import { MEMBER_TONES, initialOf, memberToneStyle, type MemberRow, type MemberTone } from '../../../core/members';
import { iconTrash } from '../../../core/render/icons';
import { onCommit } from '../../../lib/dom/events';

/** The words the members' settings show; each content passes its own dictionary's. */
export type MemberSettingsMessages = {
  readonly nameLabel: string;
  readonly newButton: string;
  readonly emptyTitle: string;
  readonly emptyBody: string;
  /** e.g. `2 stories · 40%`. */
  readonly share: (count: number, percent: number) => string;
  readonly toneLabel: string;
  readonly toneName: (tone: MemberTone) => string;
  readonly moveUpAria: string;
  readonly moveDownAria: string;
  readonly deleteAria: string;
};

/** What editing a member does: each is the owning content's own draft action. */
export type MemberSettingsActions = {
  readonly add: () => void;
  readonly rename: (id: string, name: string) => void;
  readonly setTone: (id: string, tone: MemberTone) => void;
  /** Places the member right after `after`, or first for `null`. */
  readonly reorder: (id: string, after: string | null) => void;
  readonly remove: (id: string) => void;
};

export type MemberSettingsProps = {
  readonly messages: MemberSettingsMessages;
  readonly rows: readonly MemberRow[];
  readonly actions: MemberSettingsActions;
  /** `data-testid` of the section, so a host's test can find it inside its shadow root. */
  readonly testId: string;
};

/**
 * The members, as a content's settings show them: the people items may be
 * assigned to, in order, each with its color and how many items it holds.
 * Names, colors and order are edited here; who an item is assigned to is set
 * on its card or in its panel.
 *
 * A plain render function, not an element: the settings are drawn in the side
 * panel's shadow root, so the host element supplies the styles below and this
 * markup lands in its own root, keeping USM's chrome and the kanban's the
 * same.
 */
export const renderMemberSettings = (props: MemberSettingsProps): TemplateResult => {
  const { messages, rows, actions, testId } = props;
  const ids = rows.map((row) => row.id);
  const beforePrevious = (previousId: string | null): string | null => {
    const index = previousId === null ? -1 : ids.indexOf(previousId);
    return index <= 0 ? null : (ids[index - 1] ?? null);
  };
  return html`<section class="member-settings" data-testid=${testId}>
    ${
      rows.length === 0
        ? html`<div class="member-settings-empty">
            <h2>${messages.emptyTitle}</h2>
            <p>${messages.emptyBody}</p>
          </div>`
        : nothing
    }
    <ol class="member-settings-list">
      ${repeat(
        rows,
        (row) => row.id,
        (row) => html`<li class="member-settings-row" data-member=${row.id} style=${memberToneStyle(row.tone)}>
          <span class="member-settings-avatar" aria-hidden="true">${initialOf(row.name)}</span>
          <span class="member-settings-name">
            <dpk-inline-edit
              .value=${row.name}
              .label=${messages.nameLabel}
              @dpk-commit=${onCommit((name) => actions.rename(row.id, name))}
            ></dpk-inline-edit>
          </span>
          <span class="member-settings-share">
            <span class="member-settings-share-text">${messages.share(row.count, Math.round(row.share * 100))}</span>
            <span class="member-settings-meter" aria-hidden="true"
              ><span style=${`width:${row.share * 100}%`}></span
            ></span>
          </span>
          <span class="member-settings-tones" role="radiogroup" aria-label=${messages.toneLabel}>
            ${MEMBER_TONES.map(
              (tone) => html`<button
                class="member-settings-tone"
                type="button"
                role="radio"
                data-tone=${tone}
                style=${memberToneStyle(tone)}
                title=${messages.toneName(tone)}
                aria-label=${messages.toneName(tone)}
                aria-checked=${String(tone === row.tone)}
                @click=${() => {
                  if (tone !== row.tone) actions.setTone(row.id, tone);
                }}
              ></button>`,
            )}
          </span>
          <span class="member-settings-tools">
            <button
              class="dpk-icon-btn"
              type="button"
              aria-label=${messages.moveUpAria}
              ?disabled=${row.previousId === null}
              @click=${() => actions.reorder(row.id, beforePrevious(row.previousId))}
            >
              ↑
            </button>
            <button
              class="dpk-icon-btn"
              type="button"
              aria-label=${messages.moveDownAria}
              ?disabled=${row.nextId === null}
              @click=${() => actions.reorder(row.id, row.nextId)}
            >
              ↓
            </button>
            <button
              class="dpk-icon-btn"
              type="button"
              data-role="delete"
              aria-label=${messages.deleteAria}
              @click=${() => actions.remove(row.id)}
            >
              ${iconTrash()}
            </button>
          </span>
        </li>`,
      )}
    </ol>
    <div>
      <button class="dpk-btn dpk-btn--ghost" type="button" @click=${() => actions.add()}>${messages.newButton}</button>
    </div>
  </section>`;
};

export const memberSettingsStyles = css`
  .member-settings {
    display: grid;
    gap: 20px;
    padding: 0;
  }
  .member-settings-list {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .member-settings-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 10px 0;
  }
  .member-settings-row + .member-settings-row {
    border-top: 1px solid var(--dpk-rule);
  }
  .member-settings-name {
    flex: 1 1 120px;
    min-width: 0;
    font-size: 14px;
    font-weight: 650;
  }
  .member-settings-avatar {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--tone);
    color: var(--dpk-paper-raised);
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
  }
  .member-settings-share {
    display: grid;
    flex: 1 1 140px;
    gap: 5px;
  }
  .member-settings-share-text {
    color: var(--dpk-ink-faint);
    font-family: var(--dpk-mono);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  .member-settings-meter {
    height: 5px;
    overflow: hidden;
    border-radius: 3px;
    background: var(--dpk-paper-sunken);
  }
  .member-settings-meter > span {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--tone);
  }
  .member-settings-tones {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 5px;
  }
  .member-settings-tone {
    width: 18px;
    height: 18px;
    padding: 0;
    border: 2px solid var(--dpk-paper-raised);
    border-radius: 50%;
    background: var(--tone);
    box-shadow: 0 0 0 1px var(--dpk-rule-strong);
    cursor: pointer;
    transition: box-shadow 150ms ease;
  }
  .member-settings-tone:hover {
    box-shadow: 0 0 0 1px var(--tone);
  }
  .member-settings-tone[aria-checked='true'] {
    box-shadow: 0 0 0 2px var(--tone);
  }
  .member-settings-tone:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .member-settings-tools {
    display: inline-flex;
    gap: 2px;
    margin-left: auto;
  }
  .member-settings-tools .dpk-icon-btn {
    width: 26px;
    height: 26px;
    font-size: 13px;
  }
  .member-settings-empty {
    display: grid;
    gap: 10px;
    max-width: 620px;
    padding: 28px 24px;
    border: 1px dashed var(--dpk-rule-strong);
    border-radius: var(--dpk-radius-lg);
    background: var(--dpk-dots), var(--dpk-paper-sunken);
  }
  .member-settings-empty h2,
  .member-settings-empty p {
    margin: 0;
  }
`;
