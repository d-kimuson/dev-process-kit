export type ComposerOption = {
  readonly value: string;
  readonly label: string;
  readonly hint?: string;
};

export type ComposerChoice = {
  readonly label: string;
  readonly value: string;
  readonly options: readonly ComposerOption[];
};

export type ComposerViewModel = {
  readonly body: string;
  readonly notes: readonly string[];
  readonly submission: string | null;
  readonly label: string | null;
  /** The words the comment is about, quoted above the text box; none for a comment on a whole element. */
  readonly quote: string | null;
  readonly error: string | null;
  readonly key: string | null;
  readonly choice: ComposerChoice | null;
  readonly submitLabel: string | null;
  readonly placeholder: string | null;
};

export const presentComposer = (
  body: string,
  notes: readonly string[],
  context: {
    readonly label?: string;
    readonly quote?: string;
    readonly error?: string;
    readonly key?: string;
    readonly choice?: ComposerChoice;
    readonly submitLabel?: string;
    readonly placeholder?: string;
  } = {},
): ComposerViewModel => ({
  body,
  notes,
  submission: body.trim() || null,
  label: context.label ?? null,
  quote: context.quote === undefined || context.quote.trim() === '' ? null : context.quote.trim(),
  error: context.error ?? null,
  key: context.key ?? null,
  choice: context.choice ?? null,
  submitLabel: context.submitLabel ?? null,
  placeholder: context.placeholder ?? null,
});
