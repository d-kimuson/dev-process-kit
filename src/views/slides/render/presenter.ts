import { html, nothing, type TemplateResult } from 'lit';

import type { SlidesIntents } from '../intents';
import type { SlidesMessages } from '../messages';
import type { SlidesPageView } from '../present';

import { iconClose } from '../../../core/render/icons';
import { renderFullscreenButton, renderParkedBodies, renderSlide, renderSlideMove } from './slide';

/**
 * Presentation is a surface this element owns, not the browser's full screen, so it works where
 * `requestFullscreen` is refused. The top layer comes from `popover="manual"`.
 */
export const renderPresentation = (
  vm: SlidesPageView,
  m: SlidesMessages,
  intents: SlidesIntents,
): TemplateResult | typeof nothing => {
  const position = vm.position;
  if (position === null) return nothing;
  const { slide, index, total } = position;
  const notes = slide.notes.trim();
  return html`
    <div
      class="presentation"
      popover="manual"
      role="dialog"
      aria-modal="true"
      aria-label=${m.presentation}
      tabindex="-1"
    >
      <div class="presentation-stage">${renderSlide(slide, index)}</div>
      <div class="presentation-bar" role="group" aria-label=${m.presentation}>
        ${renderSlideMove(m, {
          position: {
            index,
            total,
            hasPrevious: position.previous !== undefined,
            hasNext: position.next !== undefined,
          },
          onStep: intents.step,
          prefix: 'presentation',
        })}
        ${renderFullscreenButton(m, vm.canFullscreen, intents.fullscreen, 'deck-fullscreen')}
        <button class="dpk-btn presentation-exit" type="button" @click=${intents.exit}>
          ${iconClose()} ${m.exitPresentation}
        </button>
      </div>
      ${
        notes === ''
          ? nothing
          : html`<aside class="presentation-notes" aria-label=${m.speakerNotes}>
              <p class="dpk-label">${m.speakerNotes}</p>
              <p class="presentation-notes-body">${notes}</p>
            </aside>`
      }
      ${renderParkedBodies(vm.parkedIds)}
    </div>
  `;
};
