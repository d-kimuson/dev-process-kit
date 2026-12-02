import { html, nothing, type TemplateResult } from 'lit';

import type { PokerIntents } from '../intents';

import { iconComment } from '../../../core/render/icons';

export const commentButton = (
  target: string,
  label: string,
  count: number,
  intents: PokerIntents,
): TemplateResult => html`
  <button
    class="dpk-icon-btn"
    type="button"
    data-comment=${target}
    aria-label=${label}
    title=${label}
    @click=${() => intents.comment(target)}
  >
    ${iconComment()} ${count > 0 ? html`<span class="dpk-icon-badge">${count}</span>` : nothing}
  </button>
`;
