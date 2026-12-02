import { html, type TemplateResult } from 'lit';

import type { SlidesMessages } from '../messages';
import type { Slide } from '../model';

import { handleTextSubmitKey } from '../../../core/text-submit-controller';

export type NotesOptions = {
  /** The unsent text of this slide's notes, or the slide's own notes when nothing is pending. */
  readonly textFor: (slide: Slide) => string;
  readonly onDraft: (slide: Slide, text: string) => void;
  readonly onSave: (slideId: string) => void;
  readonly submitKey: string;
};

/** Notes submit explicitly; `data-dpk-text-key` brings back text the reader has not sent yet. */
export const renderNotes = (m: SlidesMessages, slide: Slide, options: NotesOptions): TemplateResult => {
  const text = options.textFor(slide);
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
        if (event.currentTarget instanceof HTMLTextAreaElement) options.onDraft(slide, event.currentTarget.value);
      }}
      @keydown=${(event: KeyboardEvent) => {
        if (handleTextSubmitKey(event) === 'submit' && canSave) options.onSave(slide.id);
      }}
    ></textarea>
    <div class="slide-notes-actions">
      <span class="slide-notes-submit-hint">${options.submitKey}</span>
      <button
        class="dpk-btn dpk-btn--accent slide-notes-save"
        type="button"
        ?disabled=${!canSave}
        @click=${() => options.onSave(slide.id)}
      >
        ${m.saveNotes}
      </button>
    </div>
  </section>`;
};
