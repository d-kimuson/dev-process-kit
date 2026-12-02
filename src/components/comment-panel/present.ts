import type { Locale } from '../../core/i18n';
import type { ActionTone, CommentTargetOption, Navigation, ViewDefinition, ValidationIssue } from '../../core/types';
import type { PanelState } from './model';

import { COMMENT_ACTION } from '../../core/action';
import { handoffFailureLabel } from '../../core/claude-handoff';
import { commentBody, commentElementTag, commentQuote } from '../../core/comment';
import { PAGE_TARGET_TYPE, type Derivation, type StaleReason } from '../../core/derive';
import { isAnswerAction } from '../../core/grill';
import { targetRef } from '../../core/target';
import { panelMessages } from './messages';

export type PanelInputs<S> = {
  readonly definition: ViewDefinition<S>;
  readonly state: S;
  readonly navigation: Navigation;
  readonly derivation: Derivation<S>;
  readonly issues: readonly ValidationIssue[];
  /** The host can hand the review to Claude (inside a Claude Artifact). */
  readonly sendable?: boolean;
  /** The language the panel renders its own text in. */
  readonly locale: Locale;
  /** The page's text-submit key as the reader's keyboard names it, named in the editor's hint. */
  readonly submitKey: string;
  /** The host takes edits of posted comments. */
  readonly editable?: boolean;
  /** Which part of the draft the panel shows; both when left out. */
  readonly section?: PanelSection;
  /** Who wrote an entry, for a draft shared between readers. */
  readonly authorOf?: (id: string) => string | undefined;
  /** Which comments the host takes edits of; all of them when left out. */
  readonly canEdit?: (id: string) => boolean;
  /** Which targets the host can move to; when left out, a card's target is only a label. */
  readonly canShow?: (ref: string) => boolean;
};

/**
 * The draft holds two kinds of request: changes the reader made on the page,
 * and review comments telling the agent what to fix. The panel can show them
 * apart; the hand-off always carries both.
 */
export type PanelSection = 'all' | 'changes' | 'comments';

export type PanelGroup = { readonly kind: 'changes' | 'comments'; readonly items: readonly PanelItem[] };

export type PanelItem = {
  readonly id: string;
  readonly title: string;
  readonly targetLabel: string;
  /** The draft's target, for moving to what the card names. */
  readonly target: string;
  /** Whether the host can take the reader there. */
  readonly canShow: boolean;
  /** Who wrote it, in a draft shared between readers. */
  readonly author: string | null;
  readonly tone: ActionTone;
  readonly text: { readonly kind: 'comment' | 'summary'; readonly body: string };
  /** The words of the page a comment is about, under its target line; none for other entries. */
  readonly quote: string | null;
  /** The tag of the element an element comment was picked on, which the words alone cannot say. */
  readonly elementTag: string | null;
  /** The line the agent receives; none for a comment, whose body is the line's substance and is shown already. */
  readonly code: string | null;
  readonly stale: StaleReason | null;
  /** Only a comment can be rewritten; `editing` holds its unsaved text. */
  readonly edit:
    | { readonly kind: 'none' | 'available' }
    | { readonly kind: 'editing'; readonly body: string; readonly canSave: boolean; readonly hint: string };
};

export type PanelViewModel = {
  readonly body: string;
  /** The words the comment is about, quoted above the composer's text box; none for a comment on a whole target. */
  readonly quote: string | null;
  readonly target: { readonly ref: string; readonly label: string };
  readonly attachment:
    | { readonly kind: 'explicit' }
    | { readonly kind: 'checkbox'; readonly checked: boolean; readonly group: string }
    | { readonly kind: 'none' };
  readonly canSubmit: boolean;
  readonly section: PanelSection;
  /** Review comments are written here, so the composer goes with them. */
  readonly composer: boolean;
  readonly groups: readonly PanelGroup[];
  /** Hand-off acts on the whole draft, whatever the section shows. */
  readonly hasDraft: boolean;
  readonly issues: readonly string[];
  readonly send: 'hidden' | 'disabled' | 'ready';
  readonly flash: string;
};

const labelOf = (option: CommentTargetOption): string =>
  option.group ? `${option.group} · ${option.label}` : option.label;

/** No DOM or callbacks: all domain-dependent presentation ends at this boundary. */
export const presentPanel = <S>(inputs: PanelInputs<S>, ui: PanelState): PanelViewModel => {
  const { definition, state, navigation, derivation } = inputs;
  const m = panelMessages(inputs.locale);
  const current = definition.currentTarget?.(state, navigation) ?? null;
  const attachment = ui.attachment;
  const option =
    attachment.kind === 'explicit'
      ? definition.commentTargets(state, navigation).find((target) => target.value === attachment.ref)
      : null;
  const target =
    attachment.kind === 'explicit'
      ? { ref: attachment.ref, label: option ? labelOf(option) : attachment.ref }
      : attachment.kind === 'current' && current
        ? { ref: current.value, label: labelOf(current) }
        : {
            ref: targetRef(definition.wholeTarget ?? { type: PAGE_TARGET_TYPE, id: definition.name }),
            label: m.wholePage,
          };
  const stale = new Map(derivation.stale.map((entry) => [entry.action.id, entry.reason]));
  const section = inputs.section ?? 'all';
  // Answers to the page's questions are shown with the questions; one that no
  // longer fits them is listed here, where the reader can remove it.
  const listed = derivation.actions.filter((action) => !isAnswerAction(action) || stale.has(action.id));
  const items = listed.map((action): PanelItem & { readonly kind: PanelGroup['kind'] } => {
    const description = definition.describe(action, state, derivation.base);
    const comment = action.type === COMMENT_ACTION;
    return {
      kind: comment ? 'comments' : 'changes',
      id: action.id,
      title: comment ? m.comment : description.title,
      targetLabel: description.targetLabel,
      target: targetRef(action.target),
      canShow: inputs.canShow?.(targetRef(action.target)) === true,
      author: inputs.authorOf?.(action.id) ?? null,
      tone: comment ? 'comment' : description.tone,
      text: {
        kind: comment ? 'comment' : 'summary',
        body: comment ? commentBody(action) : (description.summary ?? ''),
      },
      quote: comment ? commentQuote(action) : null,
      elementTag: comment ? commentElementTag(action) : null,
      code: comment ? null : definition.serialize(action),
      stale: stale.get(action.id) ?? null,
      edit:
        !comment || inputs.editable !== true || inputs.canEdit?.(action.id) === false
          ? { kind: 'none' }
          : ui.editing?.id === action.id
            ? {
                kind: 'editing',
                body: ui.editing.body,
                canSave: ui.editing.body.trim().length > 0,
                hint: m.editHint(inputs.submitKey),
              }
            : { kind: 'available' },
    };
  });
  return {
    body: ui.body,
    quote: ui.quote,
    target,
    attachment:
      attachment.kind === 'explicit'
        ? { kind: 'explicit' }
        : current
          ? { kind: 'checkbox', checked: attachment.kind === 'current', group: current.group ?? '' }
          : { kind: 'none' },
    canSubmit: ui.body.trim().length > 0,
    section,
    composer: section !== 'changes',
    groups: (['comments', 'changes'] as const)
      .filter((kind) => section === 'all' || section === kind)
      .map((kind) => ({ kind, items: items.filter((item) => item.kind === kind) })),
    hasDraft: derivation.actions.length > 0,
    issues: inputs.issues.map((issue) => `${issue.path ? `${issue.path}: ` : ''}${issue.message}`),
    send:
      inputs.sendable !== true
        ? 'hidden'
        : derivation.actions.length === 0 || ui.send.kind === 'pending'
          ? 'disabled'
          : 'ready',
    flash:
      ui.send.kind === 'sent'
        ? m.sent
        : ui.send.kind === 'failed'
          ? handoffFailureLabel(ui.send.reason, inputs.locale)
          : ui.copy.kind === 'copied'
            ? m.copied
            : ui.copy.kind === 'failed'
              ? m.copyFailed
              : '',
  };
};
