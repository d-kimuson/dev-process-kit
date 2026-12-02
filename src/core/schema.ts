import * as v from 'valibot';

import type { ActionDescriptor, ActionMode, ActionTarget, DraftAction } from './types';

export const targetSchema = v.object({
  type: v.pipe(v.string(), v.minLength(1)),
  id: v.pipe(v.string(), v.minLength(1)),
});

/** `.` is reserved as the path separator in target references (`step:onboarding.account.landing`), so an id may not contain one. */
export const entityIdSchema = v.pipe(
  v.string(),
  v.minLength(1),
  v.regex(/^[A-Za-z0-9_-]+$/, 'ids may only contain letters, digits, "_" and "-" (a "." builds a path)'),
);

/** `onboarding.account.landing` -> `['onboarding', 'account', 'landing']`, or `null`. */
export const splitPath = (id: string, depth: number): string[] | null => {
  if (depth === 1) return id.includes('.') ? null : [id];
  const parts = id.split('.');
  return parts.length === depth && parts.every((part) => part.length > 0) ? parts : null;
};

/** The core-owned envelope every draft action shares. */
export const draftActionEnvelopeSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  type: v.pipe(v.string(), v.minLength(1)),
  target: targetSchema,
  payload: v.unknown(),
  note: v.exactOptional(v.string()),
  createdAt: v.pipe(v.string(), v.minLength(1)),
});

/** `actionType` and `payloadSchema` are never read at runtime: they exist so `ViewAction` can derive a discriminated union. */
export type ActionEnvelope<T extends string, PL> = {
  readonly id: string;
  readonly type: T;
  readonly target: ActionTarget;
  readonly payload: PL;
  readonly note?: string;
  readonly createdAt: string;
};

export type ActionSpec<T extends string = string, P extends v.GenericSchema = v.GenericSchema> = ActionDescriptor & {
  readonly actionType: T;
  readonly payloadSchema: P;
  /** Declared per spec so callers never need a type assertion to recover the union member after validation. */
  readonly parse: (action: DraftAction) => ActionEnvelope<T, v.InferOutput<P>> | null;
};

export type ActionSpecs = Readonly<Record<string, ActionSpec>>;

export type ActionName<M extends ActionSpecs> = keyof M & string;

export type PayloadOfSpec<D> = D extends { readonly payloadSchema: infer P extends v.GenericSchema }
  ? v.InferOutput<P>
  : never;

export type ViewAction<M extends ActionSpecs> = {
  [K in ActionName<M>]: {
    readonly id: string;
    readonly type: K;
    readonly target: ActionTarget;
    readonly payload: PayloadOfSpec<M[K]>;
    readonly note?: string;
    readonly createdAt: string;
  };
}[ActionName<M>];

export const defineAction = <T extends string, P extends v.GenericSchema>(
  type: T,
  targetType: string,
  payload: P,
  options: {
    mode?: ActionMode;
    dedupeKey?: (action: DraftAction) => string | null;
    identifier?: (payload: v.InferOutput<P>) => string;
  } = {},
): ActionSpec<T, P> => {
  const schema = v.object({
    id: v.pipe(v.string(), v.minLength(1)),
    type: v.literal(type),
    target: targetSchema,
    payload,
    note: v.exactOptional(v.string()),
    createdAt: v.pipe(v.string(), v.minLength(1)),
  });
  const parse = (action: DraftAction): ActionEnvelope<T, v.InferOutput<P>> | null => {
    // The envelope and the payload are validated separately, so the result is built from checked values.
    const envelope = v.safeParse(draftActionEnvelopeSchema, action);
    if (!envelope.success || envelope.output.type !== type) return null;
    const parsedPayload = v.safeParse(payload, action.payload);
    if (!parsedPayload.success) return null;
    return {
      id: envelope.output.id,
      type,
      target: envelope.output.target,
      payload: parsedPayload.output,
      ...(envelope.output.note === undefined ? {} : { note: envelope.output.note }),
      createdAt: envelope.output.createdAt,
    };
  };
  return {
    schema,
    mode: options.mode ?? 'patch',
    targetType,
    actionType: type,
    payloadSchema: payload,
    parse,
    ...(options.dedupeKey ? { dedupeKey: options.dedupeKey } : {}),
  };
};

/** TypeScript cannot correlate `specs[action.type]` with the matching union member, so recovering it needs one assertion, never on unvalidated data. */
export const parseViewAction = <M extends ActionSpecs>(specs: M, action: DraftAction): ViewAction<M> | null => {
  const spec = ownAction(specs, action.type);
  if (spec === undefined) return null;
  const parsed = spec.parse(action);
  if (parsed === null) return null;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- validated above; TS cannot correlate the lookup.
  return parsed as ViewAction<M>;
};

/** The payload type comes from the declared spec, so it cannot drift from the schema that validates it. */
export const payloadFor = <P extends v.GenericSchema>(
  spec: ActionSpec<string, P>,
  action: DraftAction,
): v.InferOutput<P> => {
  const parsed = v.safeParse(spec.payloadSchema, action.payload);
  if (!parsed.success) throw new Error(`invalid payload for action "${action.type}"`);
  return parsed.output;
};

/** `actions['toString']` would otherwise reach `Object.prototype`, so every vocabulary lookup goes through here. */
export const ownAction = <T>(vocabulary: Readonly<Record<string, T>>, type: string): T | undefined => {
  return Object.hasOwn(vocabulary, type) ? vocabulary[type] : undefined;
};

/** Compile-time exhaustiveness check for a discriminated union switch. */
export const assertNever = (value: never): never => {
  throw new Error(`unhandled action: ${JSON.stringify(value)}`);
};

/** Addition actions carry their own entity id; the same id can only land once. */
const payloadIdSchema = v.object({ id: v.pipe(v.string(), v.minLength(1)) });

export const entityDedupeKey = (action: DraftAction): string => {
  const payload = v.safeParse(payloadIdSchema, action.payload);
  return `${action.type}|${payload.success ? payload.output.id : JSON.stringify(action.payload)}`;
};
