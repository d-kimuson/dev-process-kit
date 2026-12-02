import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { UsmLabelIntents } from '../intents';
import type { LabelOverview, LabelRow } from '../label-overview';
import type { UsmMessages } from '../messages';

import { targetRef } from '../../../core/target';
import { onCommit } from '../../../lib/dom/events';
import { renderRowTools, renderShare, renderTonePicker } from './status-overview';
import { statusToneStyle } from './tone';

export const renderLabelOverview = (
  m: UsmMessages,
  overview: LabelOverview,
  intents: UsmLabelIntents,
): TemplateResult => {
  return html`
    <section class="st-overview" data-testid="usm-labels">
      ${
        overview.rows.length === 0
          ? html`<div class="empty">
              <h2>${m.noLabelsTitle}</h2>
              <p>${m.noLabelsBody}</p>
            </div>`
          : nothing
      }
      <ol class="st-list">
        ${repeat(
          overview.rows,
          (row) => row.id,
          (row) => renderLabelRow(m, row, intents),
        )}
      </ol>
      <div>
        <button class="dpk-btn dpk-btn--ghost" type="button" @click=${intents.add}>${m.newLabelButton}</button>
      </div>
    </section>
  `;
};

const renderLabelRow = (m: UsmMessages, row: LabelRow, intents: UsmLabelIntents): TemplateResult => {
  const target = { type: 'label', id: row.id };
  return html`
    <li class="st-row" data-label=${row.id} data-dpk-target=${targetRef(target)} style=${statusToneStyle(row.tone)}>
      <span class="label-swatch" aria-hidden="true"></span>
      <span class="st-name">
        <dpk-inline-edit
          .value=${row.name}
          .label=${m.labelNameLabel}
          @dpk-commit=${onCommit((name) => intents.rename(row.id, name))}
        ></dpk-inline-edit>
      </span>
      ${renderShare(m, row.storyCount, row.share)}
      ${renderTonePicker(m, row.tone, (tone) => intents.setTone(row.id, tone))}
      ${renderRowTools(m, {
        ids: intents.ids,
        row,
        deleteLabel: m.deleteLabelAria,
        reorder: (after) => intents.reorder(row.id, after),
        remove: () => intents.remove(row.id),
      })}
    </li>
  `;
};
