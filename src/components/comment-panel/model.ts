import type { HandoffFailure, HandoffOutcome } from '../../core/claude-handoff';

export type Attachment =
  | { readonly kind: 'page' }
  | { readonly kind: 'current' }
  | { readonly kind: 'explicit'; readonly ref: string; readonly resume: 'page' | 'current' };

export type CopyStatus = { readonly kind: 'idle' | 'pending' | 'copied' | 'failed' };

export type SendStatus =
  | { readonly kind: 'idle' | 'pending' | 'sent' }
  | { readonly kind: 'failed'; readonly reason: HandoffFailure };

/** A posted comment being rewritten in place, with its unsaved text. */
export type CommentEdit = { readonly id: string; readonly body: string };

export type PanelState = {
  readonly body: string;
  /** The words of the page the comment is about, when the reader commented on a selection. */
  readonly quote: string | null;
  readonly editing: CommentEdit | null;
  readonly attachment: Attachment;
  readonly copy: CopyStatus;
  readonly copyRequest: number;
  readonly send: SendStatus;
  readonly sendRequest: number;
};

export type PanelEdit =
  | { readonly kind: 'input'; readonly body: string }
  | { readonly kind: 'quote'; readonly quote: string | null }
  | { readonly kind: 'attach'; readonly current: boolean }
  | { readonly kind: 'clear-target' }
  | { readonly kind: 'edit-start'; readonly id: string; readonly body: string }
  | { readonly kind: 'edit-input'; readonly body: string }
  | { readonly kind: 'edit-cancel' };

export type PanelIntent =
  | PanelEdit
  | { readonly kind: 'submit' }
  | { readonly kind: 'show'; readonly ref: string }
  | { readonly kind: 'edit-save' }
  | { readonly kind: 'delete'; readonly id: string }
  | { readonly kind: 'clear' }
  | { readonly kind: 'copy' }
  | { readonly kind: 'send' };

export type PanelEvent =
  | PanelEdit
  | { readonly kind: 'target-requested'; readonly ref: string }
  | { readonly kind: 'submitted' }
  | { readonly kind: 'edited' }
  | { readonly kind: 'copy-started' }
  | { readonly kind: 'copy-finished'; readonly request: number; readonly ok: boolean }
  | { readonly kind: 'send-started' }
  | { readonly kind: 'send-finished'; readonly request: number; readonly outcome: HandoffOutcome };

export const initialPanelState = (): PanelState => ({
  body: '',
  quote: null,
  editing: null,
  attachment: { kind: 'page' },
  copy: { kind: 'idle' },
  copyRequest: 0,
  send: { kind: 'idle' },
  sendRequest: 0,
});

const clearExplicit = (attachment: Attachment): Attachment =>
  attachment.kind === 'explicit' ? { kind: attachment.resume } : attachment;

export const reducePanel = (state: PanelState, event: PanelEvent): PanelState => {
  switch (event.kind) {
    case 'input':
      return { ...state, body: event.body };
    // The reader asked to comment on something: the words it was about come with it, or none.
    case 'quote':
      return { ...state, quote: event.quote };
    case 'attach':
      return { ...state, attachment: { kind: event.current ? 'current' : 'page' } };
    case 'clear-target':
      return { ...state, attachment: clearExplicit(state.attachment) };
    // One comment at a time: starting another edit drops the unsaved one.
    case 'edit-start':
      return { ...state, editing: { id: event.id, body: event.body } };
    case 'edit-input':
      return state.editing ? { ...state, editing: { ...state.editing, body: event.body } } : state;
    case 'edit-cancel':
    case 'edited':
      return { ...state, editing: null };
    case 'target-requested':
      return {
        ...state,
        attachment: {
          kind: 'explicit',
          ref: event.ref,
          resume: state.attachment.kind === 'explicit' ? state.attachment.resume : state.attachment.kind,
        },
      };
    case 'submitted':
      return {
        ...state,
        body: '',
        quote: null,
        attachment: clearExplicit(state.attachment),
        copy: { kind: 'idle' },
        copyRequest: state.copyRequest + 1,
        send: { kind: 'idle' },
        sendRequest: state.sendRequest + 1,
      };
    // One flash at a time: starting a copy or a send forgets the other's outcome.
    case 'copy-started':
      return {
        ...state,
        copy: { kind: 'pending' },
        copyRequest: state.copyRequest + 1,
        send: { kind: 'idle' },
        sendRequest: state.sendRequest + 1,
      };
    case 'copy-finished':
      if (event.request !== state.copyRequest || state.copy.kind !== 'pending') return state;
      return { ...state, copy: { kind: event.ok ? 'copied' : 'failed' } };
    case 'send-started':
      return {
        ...state,
        send: { kind: 'pending' },
        sendRequest: state.sendRequest + 1,
        copy: { kind: 'idle' },
        copyRequest: state.copyRequest + 1,
      };
    case 'send-finished':
      if (event.request !== state.sendRequest || state.send.kind !== 'pending') return state;
      return { ...state, send: event.outcome.ok ? { kind: 'sent' } : { kind: 'failed', reason: event.outcome.reason } };
  }
};

export const commentSubmission = (
  state: PanelState,
  target: string,
): { readonly target: string; readonly body: string; readonly quote?: string } | null => {
  const body = state.body.trim();
  if (body === '') return null;
  const quote = state.quote?.trim() ?? '';
  return { target, body, ...(quote === '' ? {} : { quote }) };
};

/** The edit to save, or `null` while there is none or its text is blank. */
export const commentEditSubmission = (state: PanelState): CommentEdit | null => {
  if (!state.editing) return null;
  const body = state.editing.body.trim();
  return body === '' ? null : { id: state.editing.id, body };
};
