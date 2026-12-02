import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { SlidesIntents } from '../intents';
import type { SlidesMessages } from '../messages';
import type { SlidesPageView } from '../present';

export const renderOutline = (vm: SlidesPageView, m: SlidesMessages, intents: SlidesIntents): TemplateResult => {
  const current = vm.current;
  return html`
    <nav class="outline" aria-label=${m.outline}>
      <div class="outline-head">
        <span class="dpk-label">${m.outline}</span>
        <span class="dpk-label">${vm.outline.length}</span>
      </div>
      <ol class="dpk-navlist outline-list">
        ${repeat(
          vm.outline,
          (slide) => slide.id,
          (slide, index) => {
            const isCurrent = slide.id === current;
            const notes = slide.commentCount;
            return html`
              <li class="outline-row" data-current=${String(isCurrent)} data-layout=${slide.layout}>
                <a href=${intents.href(slide.id)} aria-current=${isCurrent ? 'page' : nothing}>
                  <span class="outline-index">${String(index + 1).padStart(2, '0')}</span>
                  <span class="outline-title">${slide.title}</span>
                  ${notes > 0 ? html`<span class="outline-note">${notes}</span>` : nothing}
                </a>
              </li>
            `;
          },
        )}
      </ol>
    </nav>
  `;
};
