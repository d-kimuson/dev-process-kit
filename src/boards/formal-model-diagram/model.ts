import * as v from 'valibot';

import { entityIdSchema } from '../../core/schema';

/**
 * The formal model a `<dpk-board-formal-model-diagram>` reads: Bounded
 * Contexts, the models (Quint state variables) each one owns, the invariants
 * over them, the actions that read and write them, and optionally the state
 * machines and the Quint source.
 *
 * The keys are the ones a hand-built model page already writes (`bcs`,
 * `models`, `invariants`, `actions` with `guards` / `writes` and their `at`
 * anchors), so such a page converts by renaming its constants, not by
 * restructuring them.
 */

/* ------------------------------------------------------------------- schema */

const text = v.pipe(v.string(), v.minLength(1));

const anchorSchema = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?$/, 'an anchor is a model id or a model field'),
);

const tagsSchema = v.optional(v.array(text), []);

const fieldSchema = v.strictObject({
  name: entityIdSchema,
  type: text,
  key: v.optional(v.boolean(), false),
  ref: v.optional(anchorSchema),
  variants: v.optional(v.array(text)),
  desc: v.optional(v.string()),
});

const modelSchema = v.strictObject({
  id: entityIdSchema,
  bc: entityIdSchema,
  label: v.optional(text),
  signature: text,
  tags: tagsSchema,
  fields: v.optional(v.array(fieldSchema), []),
  variants: v.optional(v.array(v.strictObject({ name: text, fields: v.optional(v.array(fieldSchema), []) }))),
});

const stepSchema = v.strictObject({
  key: entityIdSchema,
  field: entityIdSchema,
  at: v.optional(anchorSchema),
  label: text,
  expr: v.optional(v.string(), ''),
});

const actionSchema = v.strictObject({
  id: entityIdSchema,
  name: v.optional(text),
  params: v.optional(v.string(), ''),
  kind: v.optional(text, 'command'),
  summary: v.optional(v.string(), ''),
  tags: tagsSchema,
  guards: v.optional(v.array(stepSchema), []),
  writes: v.optional(v.array(stepSchema), []),
});

const invariantSchema = v.strictObject({
  id: entityIdSchema,
  scope: v.optional(v.picklist(['local', 'cross']), 'local'),
  model: v.optional(entityIdSchema),
  title: text,
  expr: v.optional(v.string(), ''),
  status: v.optional(text, 'planned'),
  bound: v.optional(v.string()),
  tags: tagsSchema,
  refs: v.optional(v.array(anchorSchema), []),
});

const stateSchema = v.strictObject({
  id: entityIdSchema,
  name: text,
  code: v.optional(v.string()),
  kind: v.optional(v.picklist(['normal', 'initial', 'terminal', 'compensation']), 'normal'),
  description: v.optional(v.string()),
  questions: v.optional(v.string()),
});

const transitionSchema = v.strictObject({
  id: entityIdSchema,
  from: entityIdSchema,
  to: entityIdSchema,
  title: text,
  kind: v.optional(v.picklist(['normal', 'exception']), 'normal'),
  tags: tagsSchema,
  guard: v.optional(v.string()),
  effect: v.optional(v.string()),
  questions: v.optional(v.string()),
});

const machineSchema = v.strictObject({
  id: entityIdSchema,
  name: text,
  model: entityIdSchema,
  derive: v.optional(v.string()),
  states: v.pipe(v.array(stateSchema), v.minLength(1)),
  transitions: v.optional(v.array(transitionSchema), []),
});

export const formalModelSchema = v.strictObject({
  module: text,
  source: v.optional(v.string()),
  bcs: v.pipe(v.array(v.strictObject({ id: entityIdSchema, label: v.optional(v.string(), '') })), v.minLength(1)),
  tags: v.optional(v.array(text), []),
  types: v.optional(v.array(v.strictObject({ name: text, variants: v.array(text) })), []),
  constants: v.optional(
    v.array(v.strictObject({ name: text, type: v.optional(v.string()), value: v.union([v.string(), v.number()]) })),
    [],
  ),
  models: v.pipe(v.array(modelSchema), v.minLength(1)),
  invariants: v.optional(v.array(invariantSchema), []),
  actions: v.optional(v.array(actionSchema), []),
  machines: v.optional(v.array(machineSchema), []),
  code: v.optional(v.strictObject({ text, filename: v.optional(v.string()), language: v.optional(text, 'quint') })),
});

/* -------------------------------------------------------------------- types */

export type Field = {
  readonly name: string;
  readonly type: string;
  readonly key: boolean;
  readonly ref: string | null;
  readonly variants: readonly string[];
  readonly desc: string | null;
  /** The model variant this field belongs to, or `null` for a field every variant shares. */
  readonly variant: string | null;
};

export type Model = {
  readonly id: string;
  readonly bc: string;
  readonly label: string;
  readonly signature: string;
  readonly tags: readonly string[];
  /** Shared fields first, then each variant's own, in declaration order. */
  readonly fields: readonly Field[];
  /** The variant names of a sum-typed model, or `null` for a record. */
  readonly variants: readonly string[] | null;
};

export type Step = {
  readonly key: string;
  readonly field: string;
  readonly at: string | null;
  readonly label: string;
  readonly expr: string;
};

export type Action = {
  readonly id: string;
  readonly name: string;
  readonly params: string;
  readonly kind: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly guards: readonly Step[];
  readonly writes: readonly Step[];
};

export type Invariant = {
  readonly id: string;
  readonly scope: 'local' | 'cross';
  readonly model: string | null;
  readonly title: string;
  readonly expr: string;
  readonly status: string;
  readonly bound: string | null;
  readonly tags: readonly string[];
  readonly refs: readonly string[];
};

export type TypeDef = { readonly name: string; readonly variants: readonly string[] };

export type MachineState = {
  readonly id: string;
  readonly name: string;
  readonly code: string | null;
  readonly kind: 'normal' | 'initial' | 'terminal' | 'compensation';
  readonly description: string | null;
  readonly questions: string | null;
};

export type MachineTransition = {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly title: string;
  readonly kind: 'normal' | 'exception';
  readonly tags: readonly string[];
  readonly guard: string | null;
  readonly effect: string | null;
  readonly questions: string | null;
};

export type Machine = {
  readonly id: string;
  readonly name: string;
  readonly model: string;
  readonly derive: string | null;
  readonly states: readonly MachineState[];
  readonly transitions: readonly MachineTransition[];
};

export type Bc = { readonly id: string; readonly label: string };

export type FormalModelData = {
  readonly module: string;
  readonly source: string | null;
  readonly bcs: readonly Bc[];
  readonly tags: readonly string[];
  readonly types: readonly TypeDef[];
  readonly models: readonly Model[];
  readonly invariants: readonly Invariant[];
  readonly actions: readonly Action[];
  readonly machines: readonly Machine[];
  readonly code: { readonly text: string; readonly filename: string | null; readonly language: string } | null;
};

export type FormalModelSelection = { readonly kind: 'action'; readonly id: string };

export const EMPTY_FORMAL_MODEL: FormalModelData = {
  module: '',
  source: null,
  bcs: [],
  tags: [],
  types: [],
  models: [],
  invariants: [],
  actions: [],
  machines: [],
  code: null,
};

/* ----------------------------------------------------------------- parsing */

const unique = (ids: readonly string[], what: string): void => {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`duplicate ${what} id: ${id}`);
    seen.add(id);
  }
};

const checkAnchor = (anchor: string, models: ReadonlyMap<string, Model>, context: string): void => {
  const [modelId = '', fieldName] = anchor.split('.');
  const model = models.get(modelId);
  if (model === undefined) throw new Error(`unknown model (in ${context}): ${modelId}`);
  if (fieldName === undefined) return;
  if (!model.fields.some((field) => field.name === fieldName))
    throw new Error(`unknown field (in ${context}): ${anchor}`);
};

type RawField = v.InferOutput<typeof fieldSchema>;

const toField = (field: RawField, variant: string | null): Field => ({
  name: field.name,
  type: field.type,
  key: field.key,
  ref: field.ref ?? null,
  variants: field.variants ?? [],
  desc: field.desc ?? null,
  variant,
});

const toStep = (step: v.InferOutput<typeof stepSchema>): Step => ({
  key: step.key,
  field: step.field,
  at: step.at ?? null,
  label: step.label,
  expr: step.expr,
});

export const parseFormalModel = (input: unknown): FormalModelData => {
  const parsed = v.parse(formalModelSchema, input);
  unique(
    parsed.bcs.map((bc) => bc.id),
    'bc',
  );
  unique(
    parsed.models.map((model) => model.id),
    'model',
  );
  unique(
    parsed.actions.map((action) => action.id),
    'action',
  );
  unique(
    parsed.invariants.map((invariant) => invariant.id),
    'invariant',
  );
  unique(
    parsed.machines.map((machine) => machine.id),
    'machine',
  );
  const bcIds = new Set(parsed.bcs.map((bc) => bc.id));

  const models = parsed.models.map((model): Model => {
    if (!bcIds.has(model.bc)) throw new Error(`unknown bc (in model ${model.id}): ${model.bc}`);
    const fields = [
      ...model.fields.map((field) => toField(field, null)),
      ...(model.variants ?? []).flatMap((variant) => variant.fields.map((field) => toField(field, variant.name))),
    ];
    unique(
      fields.map((field) => field.name),
      `field (in model ${model.id})`,
    );
    return {
      id: model.id,
      bc: model.bc,
      label: model.label ?? model.id,
      signature: model.signature,
      tags: model.tags,
      fields,
      variants: model.variants === undefined ? null : model.variants.map((variant) => variant.name),
    };
  });
  const byId = new Map(models.map((model) => [model.id, model]));

  for (const model of models) {
    for (const field of model.fields) {
      if (field.ref !== null) checkAnchor(field.ref, byId, `model ${model.id}, field ${field.name}`);
    }
  }

  const actions = parsed.actions.map((action): Action => {
    unique(
      [...action.guards, ...action.writes].map((step) => step.key),
      `step key (in action ${action.id})`,
    );
    for (const step of [...action.guards, ...action.writes]) {
      checkAnchor(step.field, byId, `action ${action.id}, ${step.key}`);
      if (step.at !== undefined) checkAnchor(step.at, byId, `action ${action.id}, ${step.key}`);
    }
    return {
      id: action.id,
      name: action.name ?? action.id,
      params: action.params,
      kind: action.kind,
      summary: action.summary,
      tags: action.tags,
      guards: action.guards.map(toStep),
      writes: action.writes.map(toStep),
    };
  });

  const invariants = parsed.invariants.map((invariant): Invariant => {
    for (const ref of invariant.refs) checkAnchor(ref, byId, `invariant ${invariant.id}`);
    if (invariant.scope === 'local') {
      if (invariant.model === undefined) throw new Error(`a local invariant names its model: ${invariant.id}`);
      checkAnchor(invariant.model, byId, `invariant ${invariant.id}`);
    }
    return {
      id: invariant.id,
      scope: invariant.scope,
      model: invariant.model ?? null,
      title: invariant.title,
      expr: invariant.expr,
      status: invariant.status,
      bound: invariant.bound ?? null,
      tags: invariant.tags,
      refs: invariant.refs,
    };
  });

  const machines = parsed.machines.map((machine): Machine => {
    if (!byId.has(machine.model)) throw new Error(`unknown model (in machine ${machine.id}): ${machine.model}`);
    unique(
      machine.states.map((state) => state.id),
      `state (in machine ${machine.id})`,
    );
    unique(
      machine.transitions.map((transition) => transition.id),
      `transition (in machine ${machine.id})`,
    );
    const stateIds = new Set(machine.states.map((state) => state.id));
    for (const transition of machine.transitions) {
      if (!stateIds.has(transition.from))
        throw new Error(`unknown transition source (in machine ${machine.id}): ${transition.from}`);
      if (!stateIds.has(transition.to))
        throw new Error(`unknown transition target (in machine ${machine.id}): ${transition.to}`);
    }
    return {
      id: machine.id,
      name: machine.name,
      model: machine.model,
      derive: machine.derive ?? null,
      states: machine.states.map((state): MachineState => ({
        id: state.id,
        name: state.name,
        code: state.code ?? null,
        kind: state.kind,
        description: state.description ?? null,
        questions: state.questions ?? null,
      })),
      transitions: machine.transitions.map((transition): MachineTransition => ({
        id: transition.id,
        from: transition.from,
        to: transition.to,
        title: transition.title,
        kind: transition.kind,
        tags: transition.tags,
        guard: transition.guard ?? null,
        effect: transition.effect ?? null,
        questions: transition.questions ?? null,
      })),
    };
  });

  return {
    module: parsed.module,
    source: parsed.source ?? null,
    bcs: parsed.bcs.map((bc) => ({ id: bc.id, label: bc.label })),
    tags: parsed.tags,
    types: parsed.types.map((type) => ({ name: type.name, variants: type.variants })),
    models,
    invariants,
    actions,
    machines,
    code:
      parsed.code === undefined
        ? null
        : { text: parsed.code.text, filename: parsed.code.filename ?? null, language: parsed.code.language },
  };
};
