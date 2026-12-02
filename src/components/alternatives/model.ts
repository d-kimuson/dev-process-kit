import * as v from 'valibot';

export const ALTERNATIVE_STATUSES = ['adopted', 'rejected', 'considered'] as const;

export type AlternativeStatus = (typeof ALTERNATIVE_STATUSES)[number];

const optionSchema = v.strictObject({
  id: v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]+$/)),
  status: v.picklist(ALTERNATIVE_STATUSES),
  label: v.optional(v.pipe(v.string(), v.minLength(1))),
  summary: v.optional(v.pipe(v.string(), v.minLength(1))),
  reason: v.optional(v.pipe(v.string(), v.minLength(1))),
  tradeoffs: v.optional(v.array(v.pipe(v.string(), v.minLength(1)))),
});

const alternativesSchema = v.strictObject({
  options: v.array(optionSchema),
});

export type AlternativeOption = {
  readonly id: string;
  readonly status: AlternativeStatus;
  readonly label: string;
  readonly summary: string | null;
  readonly reason: string | null;
  readonly tradeoffs: readonly string[];
};

export type AlternativesData = { readonly options: readonly AlternativeOption[] };

export const emptyAlternativesData = (): AlternativesData => ({ options: [] });

export const parseAlternativesData = (input: unknown): AlternativesData => {
  const parsed = v.parse(alternativesSchema, input);
  const ids = new Set<string>();
  return {
    options: parsed.options.map((option): AlternativeOption => {
      if (ids.has(option.id)) throw new Error(`duplicate option id: ${option.id}`);
      ids.add(option.id);
      return {
        id: option.id,
        status: option.status,
        label: option.label ?? option.id,
        summary: option.summary ?? null,
        reason: option.reason ?? null,
        tradeoffs: option.tradeoffs ?? [],
      };
    }),
  };
};
