import { html, type TemplateResult } from 'lit';

import type { SlidesIntents } from '../intents';
import type { SlidesMessages } from '../messages';
import type { Slide } from '../model';
import type { SlidesPageView } from '../present';

import { handleTextSubmitKey } from '../../../core/text-submit-controller';

/** Notes submit explicitly; `data-dpk-text-key` brings back text the reader has not sent yet. */
export const renderNotes = (
  vm: SlidesPageView,
  m: SlidesMessages,
  slide: Slide,
  intents: SlidesIntents,
): TemplateResult => {
  const text = vm.draftNotes.get(slide.id) ?? slide.notes;
  const canSave = text.trim() !== slide.notes;
  return html`<section class="slide-notes" aria-label=${m.speakerNotes}>
    <div class="slide-notes-head">
      <span class="dpk-label">${m.speakerNotes}</span>
      <span class="slide-notes-hint">${m.speakerNotesHint}</span>
    </div>
    <textarea
      class="dpk-textarea slide-notes-input"
      data-dpk-text-key=${`slide:${slide.id}`}
      aria-label=${m.speakerNotes}
      placeholder=${m.speakerNotesPlaceholder}
      .value=${text}
      @input=${(event: Event) => {
        if (event.currentTarget instanceof HTMLTextAreaElement) intents.draftNotes(slide, event.currentTarget.value);
      }}
      @keydown=${(event: KeyboardEvent) => {
        if (handleTextSubmitKey(event) === 'submit' && canSave) intents.saveNotes(slide.id, text);
      }}
    ></textarea>
    <div class="slide-notes-actions">
      <span class="slide-notes-submit-hint">${vm.submitKey}</span>
      <button
        class="dpk-btn dpk-btn--accent slide-notes-save"
        type="button"
        ?disabled=${!canSave}
        @click=${() => intents.saveNotes(slide.id, text)}
      >
        ${m.saveNotes}
      </button>
    </div>
  </section>`;
};
