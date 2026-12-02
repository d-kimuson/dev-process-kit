import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { SlidesIntents } from '../intents';
import type { SlidesMessages } from '../messages';
import type { Slide } from '../model';
import type { SlidesPageView } from '../present';

import { iconClose } from '../../../core/render/icons';
import { handleTextSubmitKey } from '../../../core/text-submit-controller';
import { renderNotes } from './notes';
import { renderParkedBodies, renderSlide, renderSlideMove } from './slide';

/** Slot assignment does not cross shadow roots, so the stage is a render function of the template element. */
export const renderStage = (vm: SlidesPageView, m: SlidesMessages, intents: SlidesIntents): TemplateResult => {
  const position = vm.position;
  if (position === null) {
    return html`<div class="deck">
      <p class="dpk-empty deck-empty">${m.noSlidesBefore}<code>slides</code>${m.noSlidesAfter}</p>
    </div>`;
  }
  const { slide, index, total } = position;
  return html`
    <div class="deck">
      <div class="stage">${renderSlide(slide, index)}</div>
      <div class="dpk-toolbar deck-bar">
        ${renderSlideMove(m, {
          position: {
            index,
            total,
            hasPrevious: position.previous !== undefined,
            hasNext: position.next !== undefined,
          },
          onStep: intents.step,
          prefix: 'deck',
        })}
        <div class="deck-progress" aria-hidden="true">
          <span style=${`width:${((index + 1) / total) * 100}%`}></span>
        </div>
        <button class="dpk-btn deck-present" type="button" title=${m.fullscreenHint} @click=${intents.present}>
          ${m.present}
        </button>
      </div>
      ${renderNotes(vm, m, slide, intents)} ${renderComments(vm, m, slide, intents)} ${renderParkedBodies(vm.parkedIds)}
    </div>
  `;
};

/** The form sits under the slide and always writes to it; the list above scrolls so the form stays put. */
const renderComments = (
  vm: SlidesPageView,
  m: SlidesMessages,
  slide: Slide,
  intents: SlidesIntents,
): TemplateResult => {
  const comments = vm.comments;
  const draft = vm.draftComments.get(slide.id) ?? '';
  const canSubmit = draft.trim() !== '';
  return html`
    <section class="slide-comments" aria-label=${m.commentOnSlide}>
      ${
        comments.length === 0
          ? nothing
          : html`<ul class="slide-comment-list">
              ${repeat(
                comments,
                (comment) => comment.id,
                (comment) => html`<li>
                  <span class="slide-comment-body">${comment.body}</span>
                  <button
                    class="dpk-icon-btn slide-comment-delete"
                    type="button"
                    aria-label=${m.deleteComment}
                    title=${m.deleteComment}
                    @click=${() => intents.deleteComment(comment.id)}
                  >
                    ${iconClose()}
                  </button>
                </li>`,
              )}
            </ul>`
      }
      <div class="slide-comment-form">
        <textarea
          class="dpk-textarea slide-comment-input"
          aria-label=${m.commentOnSlide}
          placeholder=${m.commentPlaceholder}
          .value=${draft}
          @input=${(event: Event) => {
            if (event.currentTarget instanceof HTMLTextAreaElement)
              intents.draftComment(slide.id, event.currentTarget.value);
          }}
          @keydown=${(event: KeyboardEvent) => {
            if (handleTextSubmitKey(event) === 'submit' && canSubmit) intents.comment(slide.id);
          }}
        ></textarea>
        <div class="slide-comment-actions">
          <button
            class="dpk-btn dpk-btn--accent slide-comment-submit"
            type="button"
            ?disabled=${!canSubmit}
            @click=${() => intents.comment(slide.id)}
          >
            ${m.addComment}
          </button>
          <span class="slide-comment-hint">${vm.submitKey}</span>
        </div>
      </div>
    </section>
  `;
};
