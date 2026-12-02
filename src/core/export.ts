import type { ViewSnapshot } from './shell/contracts';
import type { DraftAction, ViewDefinition } from './types';

import { COMMENT_ACTION, serializeDraft } from './action';
import { addressThrough, EMPTY_ADDRESSED, formatAddressed, parseActionId, type AddressedSet } from './addressed';
import { commentBody, commentElementTag, commentQuote } from './comment';
import { isElementAction } from './element-actions';
import { answerText, isAnswerAction, isAnswered, questionLabel } from './grill';
import { formatHash } from './navigation';
import { targetRef } from './target';

const fenced = (code: string, language = 'json'): string => {
  return `\`\`\`${language}\n${code}\n\`\`\``;
};

const actionBlock = (action: DraftAction): string => {
  return JSON.stringify(
    {
      type: action.type,
      target: action.target,
      payload: action.payload,
      ...(action.note === undefined ? {} : { note: action.note }),
    },
    null,
    2,
  );
};

/**
 * The hand-off document an agent reads after a review round. Comments and
 * structural changes share one channel on purpose, so they are
 * presented as one ordered change request.
 */
export const buildAgentBrief = <S>(
  snapshot: ViewSnapshot<S>,
  definition: ViewDefinition<S>,
  frameworkVersion: string,
  /** What the page's change log already names as handled. */
  addressed: AddressedSet = EMPTY_ADDRESSED,
): string => {
  const { actions, state } = snapshot;
  // Stale actions stay in the reader's draft (interpretive drafts) but no longer
  // fit the base, so they are reported apart instead of as pending work.
  const staleIds = new Set(snapshot.stale.map((entry) => entry.action.id));
  const pending = actions.filter((action) => !staleIds.has(action.id));
  const comments = pending.filter((action) => action.type === COMMENT_ACTION);
  const changes = pending.filter((action) => action.type !== COMMENT_ACTION && !isAnswerAction(action));
  // One line per answered question, in the order the page asks them.
  const answered = snapshot.grill.questions.filter((question) => isAnswered(question, snapshot.answers[question.id]));
  const lines: string[] = [];

  lines.push(`# Review draft — ${definition.label}`);
  lines.push('');
  lines.push(`- template: \`${definition.name}\``);
  lines.push(`- framework: \`dev-process-kit@${frameworkVersion}\``);
  lines.push(`- navigation: \`${formatHash(snapshot.navigation) || '(none)'}\``);
  lines.push(
    `- pending: ${changes.length} change(s), ${comments.length} comment(s)` +
      (answered.length > 0 ? `, ${answered.length} answer(s)` : ''),
  );
  if (snapshot.stale.length > 0) {
    lines.push(`- stale (not applicable to the current base): ${snapshot.stale.length}`);
  }
  lines.push('');
  lines.push('## How to apply');
  lines.push('');
  lines.push(
    'These are patches against the base HTML, not a command log. Apply the requested end state to the meaning model, ' +
      'keep the stable ids of surviving concepts, and keep the base JSON free of any draft envelope.',
  );
  if (changes.some(isElementAction)) {
    lines.push('');
    lines.push(
      'Changes targeting `element:<id>/…` belong to the component with that `id` (for example a diagram): ' +
        "apply them to that component's own JSON, following its documented action vocabulary.",
    );
  }
  lines.push('');

  if (comments.length > 0) {
    lines.push(`## Comments (${comments.length})`);
    lines.push('');
    for (const [index, action] of comments.entries()) {
      const description = definition.describe(action, state, snapshot.base);
      lines.push(`${index + 1}. **${description.targetLabel}** — \`${targetRef(action.target)}\``);
      // What the reader picked, so the agent reads the comment against it: the
      // element's tag, then the words it was picked for.
      const tag = commentElementTag(action);
      if (tag !== null) lines.push(`   - element: ${tag}`);
      const quote = commentQuote(action);
      if (quote !== null) lines.push(`   - quote: “${quote.replace(/\s+/g, ' ')}”`);
      lines.push(`   > ${commentBody(action).replace(/\n/g, '\n   > ')}`);
    }
    lines.push('');
  }

  if (answered.length > 0) {
    lines.push(`## Answers (${answered.length})`);
    lines.push('');
    lines.push(
      'The reader answered these questions from the `data-dpk-grill` block. Settle them in the page; ' +
        'when you ask the next round, move them into `history` with the answer as recorded.',
    );
    lines.push('');
    for (const [index, question] of answered.entries()) {
      const answer = snapshot.answers[question.id];
      const choice = answer?.kind === 'option' ? ` (option \`${answer.optionId}\`)` : '';
      lines.push(`${index + 1}. **${questionLabel(snapshot.grill, question.id)}** — \`grill:${question.id}\``);
      lines.push(`   > ${answerText(question, answer).replace(/\n/g, '\n   > ')}${choice}`);
    }
    lines.push('');
  }

  if (changes.length > 0) {
    lines.push(`## Requested changes (${changes.length})`);
    lines.push('');
    for (const [index, action] of changes.entries()) {
      const description = definition.describe(action, state, snapshot.base);
      const summary = description.summary ? ` — ${description.summary}` : '';
      lines.push(`${index + 1}. **${description.title}**${summary}`);
      lines.push(`   target: \`${targetRef(action.target)}\` (${action.target.type})`);
      lines.push(`   \`\`\`json\n   ${actionBlock(action).replace(/\n/g, '\n   ')}\n   \`\`\``);
    }
    lines.push('');
  }

  if (changes.length === 0 && comments.length === 0 && answered.length === 0) {
    lines.push('_No pending draft actions._');
    lines.push('');
  }

  if (snapshot.stale.length > 0) {
    lines.push(`## Not applicable to the current base (${snapshot.stale.length})`);
    lines.push('');
    lines.push(
      'These actions were made against an earlier base and no longer fit it. Do not apply them; ' +
        'mention them if they still matter. The reader can remove them from the review rail.',
    );
    lines.push('');
    for (const [index, { action, reason }] of snapshot.stale.entries()) {
      const description = definition.describe(action, state, snapshot.base);
      const detail = action.type === COMMENT_ACTION ? commentBody(action) : description.title;
      lines.push(`${index + 1}. \`${action.type}\` on \`${targetRef(action.target)}\` (${reason}) — ${detail}`);
    }
    lines.push('');
  }

  // Every action of the draft, stale ones too: once the page is regenerated they have been dealt with.
  if (actions.some((action) => parseActionId(action.id) !== null)) {
    const next = formatAddressed(
      addressThrough(
        addressed,
        actions.map((action) => action.id),
      ),
    );
    lines.push('## Change log: addressed');
    lines.push('');
    lines.push(
      'When you regenerate the page, set `"addressed"` at the top of its change log ' +
        '(`<script type="application/json" data-dpk-changes>`) to this value, replacing the old one:',
    );
    lines.push('');
    lines.push(fenced(next, 'text'));
    lines.push('');
    lines.push(
      'It names every draft action handled so far, this round included, as `writer:from-to` ranges; ' +
        "readers' pages drop what it names. To leave a request for a later round, split its id out of the range " +
        '(`a1:1-4,a1:6-9` leaves `a1:5`).',
    );
    lines.push('');
  }

  lines.push('## Canonical draft (JSON)');
  lines.push('');
  lines.push(fenced(serializeDraft(actions)));
  lines.push('');

  return lines.join('\n');
};
