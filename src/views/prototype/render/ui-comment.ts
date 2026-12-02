import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';

import type { ComposerMessages } from '../../../components/comment-composer/messages';
import type { PrototypeMessages } from '../messages';
import type { UiCommentPin } from '../present';
import type { UiCommentIntent, UiCommentKind, UiCommentMode } from '../ui-mode';

import { presentComposer } from '../../../components/comment-composer/present';
import { renderComposer } from '../../../components/comment-composer/view';
import { iconComment } from '../../../core/render/icons';

export type UiCommentView = {
  readonly mode: UiCommentMode;
  readonly pins: readonly UiCommentPin[];
  readonly targetLabel?: string;
  readonly notes: readonly string[];
  readonly composer: ComposerMessages;
  readonly send: (intent: UiCommentIntent) => void;
  readonly submit: (body: string) => void;
};

export const renderUiCommentToggle = (
  m: PrototypeMessages,
  view: UiCommentView,
  variant: 'bar' | 'demo' = 'bar',
): TemplateResult => {
  const on = view.mode.kind !== 'off';
  const look = variant === 'demo' ? 'demo-control' : on ? 'dpk-btn dpk-btn--accent' : 'dpk-btn';
  return html`<button
    class=${`${look} ui-comment-toggle`}
    type="button"
    aria-pressed=${on ? 'true' : 'false'}
    title=${m.uiCommentHint}
    @click=${() => view.send({ kind: 'toggle' })}
  >
    ${iconComment()} ${m.uiComment}
  </button>`;
};

export const renderUiCommentHint = (m: PrototypeMessages, view: UiCommentView): TemplateResult | typeof nothing => {
  if (view.mode.kind === 'off') return nothing;
  return html`<p class="ui-comment-hint" role="status">${iconComment()} ${m.uiCommentHint}</p>`;
};

export const renderUiCommentLayer = (m: PrototypeMessages, view: UiCommentView): TemplateResult | typeof nothing => {
  if (view.mode.kind === 'off') return nothing;
  return html`<div class="ui-layer" aria-hidden="true">
    <div class="ui-catcher"></div>
    <div class="ui-box ui-hover" hidden></div>
    <div class="ui-box ui-picked" hidden></div>
    ${view.pins.map(
      (pin) =>
        html`<span
          class="ui-pin"
          hidden
          data-preview=${pin.previewId}
          data-selector=${pin.selector}
          data-url=${pin.url ?? nothing}
          title=${m.uiCommentPin(pin.number, pin.body)}
          >${pin.number}</span
        >`,
    )}
  </div>`;
};

const isKind = (value: string): value is UiCommentKind => value === 'feedback' || value === 'note';

export const renderUiComposer = (m: PrototypeMessages, view: UiCommentView): TemplateResult | typeof nothing => {
  const mode = view.mode;
  if (mode.kind !== 'composing') return nothing;
  const vm = presentComposer(mode.body, view.notes, {
    key: `ui:${mode.target.previewId}/${mode.target.selector}`,
    ...(view.targetLabel === undefined ? {} : { label: view.targetLabel }),
    choice: {
      label: m.uiCommentAs,
      value: mode.as,
      options: [
        { value: 'feedback', label: m.uiCommentFeedback, hint: m.uiCommentFeedbackHint },
        { value: 'note', label: m.uiCommentNote, hint: m.uiCommentNoteHint },
      ],
    },
    ...(mode.as === 'note' ? { submitLabel: m.uiNoteSubmit } : {}),
  });
  return html`${keyed(
    `${mode.target.previewId}/${mode.target.selector}`,
    renderComposer(view.composer, vm, (intent) => {
      if (intent.kind === 'input') view.send({ kind: 'input', body: intent.body });
      else if (intent.kind === 'comment') view.submit(intent.body);
      else if (intent.kind === 'choose') {
        if (isKind(intent.value)) view.send({ kind: 'choose', as: intent.value });
      } else view.send({ kind: 'dismiss' });
    }),
  )}`;
};
