/**
 * Commenting on what is on screen: the reader turns the mode on, clicks an
 * element, and writes a comment anchored to it. The mode is the reader's
 * ephemeral view state — never part of the draft or the navigation — and it
 * keeps the kind last chosen, so several comments in a row need one choice.
 *
 * Both surfaces that comment on elements share this transition: the prototype
 * view's own UI comment mode (`ui-mode.ts`), where the kind picks feedback for
 * the agent or a note kept on the element, and the shell's page-wide element
 * comment mode, which has the one kind. `TTarget` is whatever the surface can
 * point at.
 */
export type CommentMode<TTarget, TKind extends string> =
  | { readonly kind: 'off' }
  | { readonly kind: 'picking'; readonly as: TKind }
  | {
      readonly kind: 'composing';
      readonly target: TTarget;
      readonly body: string;
      readonly as: TKind;
    };

export type CommentIntent<TTarget, TKind extends string> =
  | { readonly kind: 'toggle' }
  | { readonly kind: 'exit' }
  | { readonly kind: 'pick'; readonly target: TTarget }
  | { readonly kind: 'input'; readonly body: string }
  | { readonly kind: 'choose'; readonly as: TKind }
  /** Closes the composer and keeps picking. */
  | { readonly kind: 'dismiss' }
  /** The comment went into the draft: keep picking for the next one. */
  | { readonly kind: 'submitted' };

export const COMMENT_MODE_OFF = { kind: 'off' } as const;

export const reduceCommentMode = <TTarget, TKind extends string>(
  mode: CommentMode<TTarget, TKind>,
  intent: CommentIntent<TTarget, TKind>,
  /** The kind the mode starts with when the reader turns it on. */
  initial: TKind,
): CommentMode<TTarget, TKind> => {
  switch (intent.kind) {
    case 'toggle':
      return mode.kind === 'off' ? { kind: 'picking', as: initial } : COMMENT_MODE_OFF;
    case 'exit':
      return COMMENT_MODE_OFF;
    case 'pick':
      if (mode.kind === 'off') return mode;
      // Picking another element while composing keeps what was already typed.
      return {
        kind: 'composing',
        target: intent.target,
        body: mode.kind === 'composing' ? mode.body : '',
        as: mode.as,
      };
    case 'input':
      return mode.kind === 'composing' ? { ...mode, body: intent.body } : mode;
    case 'choose':
      return mode.kind === 'off' || mode.as === intent.as ? mode : { ...mode, as: intent.as };
    case 'dismiss':
    case 'submitted':
      return mode.kind === 'off' ? mode : { kind: 'picking', as: mode.as };
    default:
      return mode;
  }
};
