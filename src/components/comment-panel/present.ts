import type { Locale } from '../../core/i18n';
import type { ActionTone, CommentTargetOption, Navigation, ViewDefinition, ValidationIssue } from '../../core/types';
import type { PanelState } from './model';

import { COMMENT_ACTION } from '../../core/action';
import { handoffFailureLabel } from '../../core/claude-handoff';
import { commentBody, commentElementTag, commentQuote } from '../../core/comment';
import { PAGE_TARGET_TYPE, type Derivation, type StaleReason } from '../../core/derive';
import { isAnswerAction } from '../../core/grill';
import { pageLocalRef, splitPage } from '../../core/page/page-target';
import { parseTargetRef, targetRef } from '../../core/target';
import { panelMessages } from './messages';

export type PanelInputs<S> = {
  readonly definition: ViewDefinition<S>;
  readonly state: S;
  readonly navigation: Navigation;
  readonly derivation: Derivation<S>;
  readonly issues: readonly ValidationIssue[];
  readonly sendable?: boolean;
  readonly locale: Locale;
  readonly submitKey: string;
  readonly editable?: boolean;
  readonly section?: PanelSection;
  readonly authorOf?: (id: string) => string | undefined;
  readonly canEdit?: (id: string) => boolean;
  /** Which targets the host can move to; when left out, a card's target is only a label. */
  readonly canShow?: (ref: string) => boolean;
};

export type PanelSection = 'all' | 'changes' | 'comments';

export type PanelGroup = { readonly kind: 'changes' | 'comments'; readonly items: readonly PanelItem[] };

export type PanelItem = {
  readonly id: string;
  readonly title: string;
  /** The whole label of the target, for the tooltip and for a host that has room for it. */
  readonly targetLabel: string;
  /** The label as one line of a card shows it, giving up its leading context when it is long. */
  readonly targetLine: string;
  /** The draft's target, for moving to what the card names. */
  readonly target: string;
  /** Whether the host can take the reader there. */
  readonly canShow: boolean;
  readonly author: string | null;
  readonly tone: ActionTone;
  readonly text: { readonly kind: 'comment' | 'summary'; readonly body: string };
  /** The words of the page a comment is about, under its target line; none for other entries. */
  readonly quote: string | null;
  /** The tag of the element an element comment was picked on, which the words alone cannot say. */
  readonly elementTag: string | null;
  readonly code: string | null;
  readonly stale: StaleReason | null;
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
    | {
        readonly kind: 'toggle';
        readonly target: 'current' | 'whole';
        readonly checked: boolean;
        readonly label: string;
      }
    | { readonly kind: 'none' };
  readonly canSubmit: boolean;
  readonly section: PanelSection;
  readonly composer: boolean;
  readonly groups: readonly PanelGroup[];
  readonly hasDraft: boolean;
  readonly canClear: boolean;
  readonly clearLabel: string;
  readonly issues: readonly string[];
  readonly send: 'hidden' | 'disabled' | 'ready';
  readonly flash: string;
};

const labelOf = (option: CommentTargetOption): string =>
  option.group ? `${option.group} · ${option.label}` : option.label;

/** What one line of a card's target holds before it gives up its leading context. */
const TARGET_LINE_CHARS = 48;

/**
 * A comment card names where it was left on one line, and a long label is cut
 * at its start: the context it opens with (the page, the section) goes before
 * the part that names the target itself, so a comment on a diff line keeps the
 * file and the line number in view. The whole label stays in the tooltip.
 */
const oneLine = (label: string): string => {
  if (label.length <= TARGET_LINE_CHARS) return label;
  const parts = label.split(' · ');
  while (parts.length > 1 && parts.join(' · ').length > TARGET_LINE_CHARS) parts.shift();
  return parts.join(' · ');
};

type ResolvedTarget = { readonly ref: string; readonly label: string };

/**
 * What the composer leaves the note on when the reader names nothing: the page
 * they are looking at. A content with no pages of its own is one, so it names
 * itself; an app names the page it shows, and offers the whole document apart.
 */
const pageTargetOf = <S>(
  definition: PanelInputs<S>['definition'],
  state: S,
  navigation: PanelInputs<S>['navigation'],
  m: ReturnType<typeof panelMessages>,
): ResolvedTarget => {
  const page = definition.pageTarget?.(state, navigation) ?? null;
  if (page !== null) return { ref: page.value, label: labelOf(page) };
  const whole = definition.wholeTarget;
  if (whole !== undefined) return { ref: targetRef(whole), label: m.wholePage };
  return { ref: targetRef({ type: PAGE_TARGET_TYPE, id: definition.name }), label: m.wholePage };
};

/**
 * The other target the composer's one checkbox turns on. An app offers the whole
 * document; a content without pages offers what the reader is looking at.
 */
const toggleOf = (
  whole: ResolvedTarget | null,
  pageWhole: ResolvedTarget,
  current: CommentTargetOption | null,
  m: ReturnType<typeof panelMessages>,
): { readonly target: 'current' | 'whole'; readonly label: string } | null => {
  if (whole !== null && whole.ref !== pageWhole.ref) return { target: 'whole', label: m.attachWholeDocument };
  if (current === null) return null;
  return { target: 'current', label: m.attachTo(current.group ?? '') };
};

/**
 * The name of an explicitly requested target, whichever UI asked for it. A ref
 * that names its page without the `@<page>` an app stores (an author's
 * `data-dpk-comment="section:goals"`) is the option the page lists, and keeps
 * the app's qualified ref, so the note lands where the composer says it will.
 */
const explicitTargetOf = <S>(context: ComposerContext<S>, ref: string): ResolvedTarget => {
  const { definition, state, options, pageWhole } = context;
  const target = parseTargetRef(ref);
  const exact = options.find((option) => option.value === ref);
  if (exact !== undefined) return { ref: exact.value, label: labelOf(exact) };
  // Only a bare ref borrows a page: one that names a page of its own means that
  // page, whether or not this document has it.
  if (splitPage(target) === null) {
    const local = pageLocalRef(ref);
    const same = options.filter((option) => pageLocalRef(option.value) === local);
    const [only] = same;
    if (same.length === 1 && only !== undefined) return { ref: only.value, label: labelOf(only) };
    if (pageLocalRef(pageWhole.ref) === local) return pageWhole;
  }
  const described = definition.describe(
    { id: '', type: COMMENT_ACTION, target, payload: { body: '' }, createdAt: '' },
    state,
  );
  const label = described.targetLabel;
  return { ref, label: label === '' ? ref : label };
};

/** The targets the composer chooses between, apart from the one the reader named. */
type ComposerContext<S> = {
  readonly definition: PanelInputs<S>['definition'];
  readonly state: S;
  readonly options: readonly CommentTargetOption[];
  readonly pageWhole: ResolvedTarget;
};

/** Where the composer leaves the note: what the reader named, or the page as a whole. */
const composerTargetOf = <S>(
  context: ComposerContext<S>,
  attachment: PanelState['attachment'],
  attached: { readonly whole: ResolvedTarget | null; readonly current: CommentTargetOption | null },
): ResolvedTarget => {
  if (attachment.kind === 'explicit') return explicitTargetOf(context, attachment.ref);
  if (attachment.kind === 'whole' && attached.whole !== null) return attached.whole;
  if (attachment.kind === 'current' && attached.current !== null)
    return { ref: attached.current.value, label: labelOf(attached.current) };
  return context.pageWhole;
};

export const presentPanel = <S>(inputs: PanelInputs<S>, ui: PanelState): PanelViewModel => {
  const { definition, state, navigation, derivation } = inputs;
  const m = panelMessages(inputs.locale);
  const section = inputs.section ?? 'all';
  const composer = section !== 'changes';
  const attachment = ui.attachment;
  const pageWhole = composer ? pageTargetOf(definition, state, navigation, m) : { ref: '', label: '' };
  const current = composer ? (definition.currentTarget?.(state, navigation) ?? null) : null;
  const options = composer ? definition.commentTargets(state, navigation) : [];
  const wholeTarget = composer ? definition.wholeTarget : undefined;
  const whole =
    wholeTarget === undefined ? null : (options.find((target) => target.value === targetRef(wholeTarget)) ?? null);
  const wholeResolved = whole === null ? null : { ref: whole.value, label: labelOf(whole) };
  const toggle = composer ? toggleOf(wholeResolved, pageWhole, current, m) : null;
  const target = composer
    ? composerTargetOf({ definition, state, options, pageWhole }, attachment, {
        whole: wholeResolved,
        current,
      })
    : pageWhole;
  const stale = new Map(derivation.stale.map((entry) => [entry.action.id, entry.reason]));
  const listed = derivation.actions.filter((action) => !isAnswerAction(action) || stale.has(action.id));
  const items = listed.map((action): PanelItem & { readonly kind: PanelGroup['kind'] } => {
    const description = definition.describe(action, state, derivation.base);
    const comment = action.type === COMMENT_ACTION;
    return {
      kind: comment ? 'comments' : 'changes',
      id: action.id,
      title: comment ? m.comment : description.title,
      targetLabel: description.targetLabel,
      targetLine: oneLine(description.targetLabel),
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
  const groups = (['comments', 'changes'] as const)
    .filter((kind) => section === 'all' || section === kind)
    .map((kind) => ({ kind, items: items.filter((item) => item.kind === kind) }));
  const canClear = section === 'all' ? derivation.actions.length > 0 : groups.some((group) => group.items.length > 0);
  const clearLabel = section === 'comments' ? m.clearComments : section === 'changes' ? m.clearChanges : m.clear;
  return {
    body: ui.body,
    quote: ui.quote,
    target,
    attachment:
      attachment.kind === 'explicit'
        ? { kind: 'explicit' }
        : toggle === null
          ? { kind: 'none' }
          : {
              kind: 'toggle',
              target: toggle.target,
              checked: attachment.kind === toggle.target,
              label: toggle.label,
            },
    canSubmit: ui.body.trim().length > 0,
    section,
    composer: section !== 'changes',
    groups,
    hasDraft: derivation.actions.length > 0,
    canClear,
    clearLabel,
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
