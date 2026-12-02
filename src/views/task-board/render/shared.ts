import { html, nothing, type TemplateResult } from 'lit';

import type { TaskBoardIntents } from '../intents';

import { iconComment } from '../../../core/render/icons';

export const commentButton = (
  target: string,
  label: string,
  count: number,
  intents: TaskBoardIntents,
): TemplateResult => html`
  <button
    class="dpk-icon-btn board-comment"
    type="button"
    data-comment=${target}
    aria-label=${label}
    title=${label}
    @click=${() => intents.comment(target)}
  >
    ${iconComment()} ${count > 0 ? html`<span class="dpk-icon-badge">${count}</span>` : nothing}
  </button>
`;

export const sectionHead = (
  id: string,
  title: string,
  meta: string | null,
  lede: string | null = null,
): TemplateResult => html`
  <header class="board-section-head">
    <h2 id=${id}>${title}</h2>
    ${meta === null ? nothing : html`<span class="board-section-meta">${meta}</span>`}
  </header>
  ${lede === null ? nothing : html`<p class="board-lede">${lede}</p>`}
`;
