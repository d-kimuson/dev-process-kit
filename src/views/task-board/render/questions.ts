import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { TaskBoardIntents } from '../intents';
import type { TaskBoardMessages } from '../messages';
import type { QuestionViewModel, QuestionsViewModel } from '../present';

import { iconCheck } from '../../../core/render/icons';
import { commentButton, sectionHead } from './shared';

export const renderQuestions = (
  m: TaskBoardMessages,
  vm: QuestionsViewModel,
  intents: TaskBoardIntents,
): TemplateResult | typeof nothing => {
  if (vm.total === 0) return nothing;
  return html`
    <section class="board-section" data-section="questions" aria-labelledby="board-questions">
      ${sectionHead('board-questions', m.questions, m.questionsProgress(vm.resolved, vm.total))}
      ${renderGroup(m, 'blocking', m.blockingGroup, vm.blocking, intents)}
      ${renderGroup(m, 'provisional', m.provisionalGroup, vm.provisional, intents)}
    </section>
  `;
};

const renderGroup = (
  m: TaskBoardMessages,
  group: 'blocking' | 'provisional',
  title: string,
  questions: readonly QuestionViewModel[],
  intents: TaskBoardIntents,
): TemplateResult | typeof nothing =>
  questions.length === 0
    ? nothing
    : html`<div class="board-group" data-group=${group}>
        <h3 class="board-group-title">${title}</h3>
        <ol class="board-questions">
          ${repeat(
            questions,
            (question) => question.id,
            (question) => renderQuestion(m, question, intents),
          )}
        </ol>
      </div>`;

const renderQuestion = (
  m: TaskBoardMessages,
  question: QuestionViewModel,
  intents: TaskBoardIntents,
): TemplateResult => {
  const hasAssumption = question.assumption !== null;
  return html`
    <li
      class="dpk-card board-question"
      data-question=${question.id}
      data-dpk-target=${`question:${question.id}`}
      data-blocking=${String(question.blocking)}
      data-reply=${question.reply}
      data-resolved=${String(question.resolved)}
    >
      <div class="dpk-card-head board-question-head">
        <span class="board-ref">${question.ref}</span>
        <h4 class="dpk-card-title board-question-title">${question.title}</h4>
        ${
          question.resolved
            ? html`<span class="board-tag" data-tone="done">
                ${question.reply === 'approve' ? m.approvedTag : m.answeredTag}
              </span>`
            : nothing
        }
        ${commentButton(`question:${question.id}`, m.commentOn(question.ref), question.comments, intents)}
      </div>
      ${question.description === null ? nothing : html`<p class="board-question-text">${question.description}</p>`}
      ${hasAssumption ? renderAssumption(m, question, intents) : nothing}
      <textarea
        class="dpk-textarea board-answer"
        data-answer-text=${question.id}
        rows="2"
        aria-label=${m.answerOf(question.ref)}
        placeholder=${hasAssumption ? m.answerPlaceholder : m.blockingPlaceholder}
        .value=${question.draft}
        ?hidden=${hasAssumption && question.reply !== 'answer'}
        @input=${(event: Event) => {
          const area = event.currentTarget;
          if (!(area instanceof HTMLTextAreaElement)) return;
          // With no assumption to fall back on, an emptied box is no reply at all.
          intents.answer(
            question.id,
            !hasAssumption && area.value === '' ? { kind: 'clear' } : { kind: 'answer', text: area.value },
          );
        }}
      ></textarea>
    </li>
  `;
};

const renderAssumption = (
  m: TaskBoardMessages,
  question: QuestionViewModel,
  intents: TaskBoardIntents,
): TemplateResult => html`
  <div class="board-assumption">
    <span class="board-assumption-label">${question.blocking ? m.recommendation : m.assumption}</span>
    <p class="board-assumption-text">${question.assumption}</p>
  </div>
  <div class="board-reply" role="group" aria-label=${m.answerOf(question.ref)}>
    <button
      type="button"
      class="dpk-btn board-approve"
      aria-pressed=${question.reply === 'approve' ? 'true' : 'false'}
      @click=${() => intents.answer(question.id, question.reply === 'approve' ? { kind: 'clear' } : { kind: 'approve' })}
    >
      ${iconCheck()} ${question.blocking ? m.approveRecommendation : m.approveAssumption}
    </button>
    <button
      type="button"
      class="dpk-btn dpk-btn--ghost board-other"
      aria-pressed=${question.reply === 'answer' ? 'true' : 'false'}
      @click=${() =>
        question.reply === 'answer' ? intents.answer(question.id, { kind: 'clear' }) : intents.answerOther(question.id)}
    >
      ${m.answerOther}
    </button>
  </div>
`;
