import { html, nothing, type TemplateResult } from 'lit';

import type { ViewRenderContext } from '../../../core/shell/contracts';
import type { SlideStep } from '../interactions';
import type { SlidesMessages } from '../messages';
import type { SlidesState } from '../model';

import { iconClose } from '../../../core/icons';
import { slidePosition } from '../present';
import { renderFullscreenButton, renderParkedBodies, renderSlide, renderSlideMove } from './slide';

export type PresentationOptions = {
  /** Whether the browser lets this page go full screen on top of presentation. */
  readonly canFullscreen: boolean;
  readonly onStep: (step: SlideStep) => void;
  readonly onExit: () => void;
  readonly onFullscreen: () => void;
};

/**
 * Presentation is a surface this element owns, not the browser's full screen, so it works where
 * `requestFullscreen` is refused. The top layer comes from `popover="manual"`.
 */
export const renderPresentation = (
  context: ViewRenderContext<SlidesState>,
  m: SlidesMessages,
  options: PresentationOptions,
): TemplateResult | typeof nothing => {
  const position = slidePosition(context.state, context.navigation);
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
          onStep: options.onStep,
          prefix: 'presentation',
        })}
        ${renderFullscreenButton(m, options.canFullscreen, options.onFullscreen, 'deck-fullscreen')}
        <button class="dpk-btn presentation-exit" type="button" @click=${options.onExit}>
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
      ${renderParkedBodies(context.state, slide.id)}
    </div>
  `;
};
