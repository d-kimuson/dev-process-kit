import * as v from 'valibot';

import { entityIdSchema } from '../../core/schema';

/**
 * The formal model a `<dpk-board-formal-model-diagram>` reads: Bounded
 * Contexts, the models (Quint state variables) each one owns, the invariants
 * over them, the actions that read and write them, and optionally the state
 * machines.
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

export const formalModelSnapshotSchema = v.strictObject({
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
});

export const formalModelDiffSchema = v.strictObject({
  /** Omitted means "no diff": the baseline is `after` itself. */
  before: v.optional(formalModelSnapshotSchema),
  after: formalModelSnapshotSchema,
});

export const formalModelSchema = v.union([formalModelSnapshotSchema, formalModelDiffSchema]);

/* -------------------------------------------------------------------- types */

export type DiffStatus = 'same' | 'added' | 'removed' | 'changed';

export type FieldCore = {
  readonly name: string;
  readonly type: string;
  readonly key: boolean;
  readonly ref: string | null;
  readonly variants: readonly string[];
  readonly desc: string | null;
  /** The model variant this field belongs to, or `null` for a field every variant shares. */
  readonly variant: string | null;
};

export type Field = FieldCore & {
  readonly diff: DiffStatus;
  readonly before: FieldCore | null;
};

export type ModelBefore = {
  readonly bc: string;
  readonly signature: string;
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
  readonly diff: DiffStatus;
  readonly before: ModelBefore | null;
};

export type StepCore = {
  readonly key: string;
  readonly field: string;
  readonly at: string | null;
  readonly label: string;
  readonly expr: string;
};

export type Step = StepCore & {
  readonly diff: DiffStatus;
  readonly before: StepCore | null;
};

export type ActionBefore = {
  readonly name: string;
  readonly params: string;
  readonly kind: string;
  readonly summary: string;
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
  readonly diff: DiffStatus;
  readonly before: ActionBefore | null;
};

export type InvariantCore = {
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

export type Invariant = InvariantCore & {
  readonly diff: DiffStatus;
  readonly before: InvariantCore | null;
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
  readonly diff: DiffStatus;
};

export type Bc = { readonly id: string; readonly label: string; readonly diff: 'same' | 'added' | 'removed' };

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
  readonly hasDiff: boolean;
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
  hasDiff: false,
};

/* ----------------------------------------------------------------- parsing */

const unique = (ids: readonly string[], what: string): void => {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`duplicate ${what} id: ${id}`);
    seen.add(id);
  }
};

type SnapshotModel = {
  readonly id: string;
  readonly bc: string;
  readonly label: string;
  readonly signature: string;
  readonly tags: readonly string[];
  readonly fields: readonly FieldCore[];
  readonly variants: readonly string[] | null;
};

type SnapshotAction = {
  readonly id: string;
  readonly name: string;
  readonly params: string;
  readonly kind: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly guards: readonly StepCore[];
  readonly writes: readonly StepCore[];
};

type SnapshotMachine = Omit<Machine, 'diff'>;

type FormalModelSnapshot = {
  readonly module: string;
  readonly source: string | null;
  readonly bcs: readonly { readonly id: string; readonly label: string }[];
  readonly tags: readonly string[];
  readonly types: readonly TypeDef[];
  readonly models: readonly SnapshotModel[];
  readonly invariants: readonly InvariantCore[];
  readonly actions: readonly SnapshotAction[];
  readonly machines: readonly SnapshotMachine[];
};

const checkAnchor = (anchor: string, models: ReadonlyMap<string, SnapshotModel>, context: string): void => {
  const [modelId = '', fieldName] = anchor.split('.');
  const model = models.get(modelId);
  if (model === undefined) throw new Error(`unknown model (in ${context}): ${modelId}`);
  if (fieldName === undefined) return;
  if (!model.fields.some((field) => field.name === fieldName))
    throw new Error(`unknown field (in ${context}): ${anchor}`);
};

type RawField = v.InferOutput<typeof fieldSchema>;

const toField = (field: RawField, variant: string | null): FieldCore => ({
  name: field.name,
  type: field.type,
  key: field.key,
  ref: field.ref ?? null,
  variants: field.variants ?? [],
  desc: field.desc ?? null,
  variant,
});

const toStep = (step: v.InferOutput<typeof stepSchema>): StepCore => ({
  key: step.key,
  field: step.field,
  at: step.at ?? null,
  label: step.label,
  expr: step.expr,
});

const validateSnapshot = (parsed: v.InferOutput<typeof formalModelSnapshotSchema>): FormalModelSnapshot => {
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

  const models = parsed.models.map((model): SnapshotModel => {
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

  const actions = parsed.actions.map((action): SnapshotAction => {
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

  const invariants = parsed.invariants.map((invariant): InvariantCore => {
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

  const machines = parsed.machines.map((machine): SnapshotMachine => {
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
  };
};

/* ------------------------------------------------------------------ diffing */

const sameList = (a: readonly string[] | null, b: readonly string[] | null): boolean =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((item, index) => item === b[index]));

/** `desc` is supplementary text, never part of the diff (same as ERD's `description`). */
const sameField = (a: FieldCore, b: FieldCore): boolean =>
  a.type === b.type &&
  a.key === b.key &&
  a.ref === b.ref &&
  a.variant === b.variant &&
  sameList(a.variants, b.variants);

const diffFields = (before: readonly FieldCore[], after: readonly FieldCore[]): readonly Field[] => {
  const names = [...new Set([...before, ...after].map((field) => field.name))];
  return names.flatMap((name): readonly Field[] => {
    const oldField = before.find((field) => field.name === name);
    const newField = after.find((field) => field.name === name);
    if (!oldField && newField) return [{ ...newField, diff: 'added', before: null }];
    if (oldField && !newField) return [{ ...oldField, diff: 'removed', before: null }];
    if (!oldField || !newField) return [];
    const changed = !sameField(oldField, newField);
    return [{ ...newField, diff: changed ? 'changed' : 'same', before: changed ? oldField : null }];
  });
};

const sameStep = (a: StepCore, b: StepCore): boolean =>
  a.field === b.field && a.at === b.at && a.label === b.label && a.expr === b.expr;

const diffSteps = (before: readonly StepCore[], after: readonly StepCore[]): readonly Step[] => {
  const keys = [...new Set([...before, ...after].map((step) => step.key))];
  return keys.flatMap((key): readonly Step[] => {
    const oldStep = before.find((step) => step.key === key);
    const newStep = after.find((step) => step.key === key);
    if (!oldStep && newStep) return [{ ...newStep, diff: 'added', before: null }];
    if (oldStep && !newStep) return [{ ...oldStep, diff: 'removed', before: null }];
    if (!oldStep || !newStep) return [];
    const changed = !sameStep(oldStep, newStep);
    return [{ ...newStep, diff: changed ? 'changed' : 'same', before: changed ? oldStep : null }];
  });
};

const sameInvariant = (a: InvariantCore, b: InvariantCore): boolean =>
  a.scope === b.scope &&
  a.model === b.model &&
  a.title === b.title &&
  a.expr === b.expr &&
  a.status === b.status &&
  a.bound === b.bound &&
  sameList(a.refs, b.refs);

const sameActionMeta = (a: SnapshotAction, b: SnapshotAction): boolean =>
  a.name === b.name && a.params === b.params && a.kind === b.kind && a.summary === b.summary;

const fromSingleSnapshot = (snapshot: FormalModelSnapshot): FormalModelData => ({
  module: snapshot.module,
  source: snapshot.source,
  bcs: snapshot.bcs.map((bc) => ({ ...bc, diff: 'same' })),
  tags: snapshot.tags,
  types: snapshot.types,
  models: snapshot.models.map((model) => ({
    ...model,
    fields: model.fields.map((field) => ({ ...field, diff: 'same', before: null })),
    diff: 'same',
    before: null,
  })),
  invariants: snapshot.invariants.map((invariant) => ({ ...invariant, diff: 'same', before: null })),
  actions: snapshot.actions.map((action) => ({
    ...action,
    guards: action.guards.map((step) => ({ ...step, diff: 'same', before: null })),
    writes: action.writes.map((step) => ({ ...step, diff: 'same', before: null })),
    diff: 'same',
    before: null,
  })),
  machines: snapshot.machines.map((machine) => ({ ...machine, diff: 'same' })),
  hasDiff: false,
});

const diffSnapshots = (before: FormalModelSnapshot, after: FormalModelSnapshot): FormalModelData => {
  const bcIds = [...new Set([...before.bcs, ...after.bcs].map((bc) => bc.id))];
  const bcs = bcIds.flatMap((id): readonly Bc[] => {
    const oldBc = before.bcs.find((bc) => bc.id === id);
    const newBc = after.bcs.find((bc) => bc.id === id);
    const source = newBc ?? oldBc;
    if (!source) return [];
    const diff = !oldBc ? 'added' : !newBc ? 'removed' : 'same';
    return [{ id: source.id, label: source.label, diff }];
  });

  const typeNames = new Set(after.types.map((type) => type.name));
  const types: readonly TypeDef[] = [...after.types, ...before.types.filter((type) => !typeNames.has(type.name))];

  const modelIds = [...new Set([...before.models, ...after.models].map((model) => model.id))];
  const models = modelIds.flatMap((id): readonly Model[] => {
    const oldModel = before.models.find((model) => model.id === id);
    const newModel = after.models.find((model) => model.id === id);
    const source = newModel ?? oldModel;
    if (!source) return [];
    const fields = diffFields(oldModel?.fields ?? [], newModel?.fields ?? []);
    const variants =
      oldModel?.variants === null && newModel?.variants === null
        ? null
        : oldModel?.variants === undefined && newModel?.variants === null
          ? null
          : newModel?.variants === undefined && oldModel?.variants === null
            ? null
            : [...new Set([...(oldModel?.variants ?? []), ...(newModel?.variants ?? [])])];
    if (!oldModel) return [{ ...source, fields, variants, diff: 'added', before: null }];
    if (!newModel) return [{ ...source, fields, variants, diff: 'removed', before: null }];
    const changed =
      oldModel.bc !== newModel.bc ||
      oldModel.signature !== newModel.signature ||
      !sameList(oldModel.variants, newModel.variants) ||
      fields.some((field) => field.diff !== 'same');
    return [
      {
        ...newModel,
        fields,
        variants,
        diff: changed ? 'changed' : 'same',
        before: changed ? { bc: oldModel.bc, signature: oldModel.signature } : null,
      },
    ];
  });

  const invIds = [...new Set([...before.invariants, ...after.invariants].map((invariant) => invariant.id))];
  const invariants = invIds.flatMap((id): readonly Invariant[] => {
    const oldInv = before.invariants.find((invariant) => invariant.id === id);
    const newInv = after.invariants.find((invariant) => invariant.id === id);
    if (!oldInv && newInv) return [{ ...newInv, diff: 'added', before: null }];
    if (oldInv && !newInv) return [{ ...oldInv, diff: 'removed', before: null }];
    if (!oldInv || !newInv) return [];
    const changed = !sameInvariant(oldInv, newInv);
    return [{ ...newInv, diff: changed ? 'changed' : 'same', before: changed ? oldInv : null }];
  });

  const actionIds = [...new Set([...before.actions, ...after.actions].map((action) => action.id))];
  const actions = actionIds.flatMap((id): readonly Action[] => {
    const oldAction = before.actions.find((action) => action.id === id);
    const newAction = after.actions.find((action) => action.id === id);
    const source = newAction ?? oldAction;
    if (!source) return [];
    const guards = diffSteps(oldAction?.guards ?? [], newAction?.guards ?? []);
    const writes = diffSteps(oldAction?.writes ?? [], newAction?.writes ?? []);
    if (!oldAction) return [{ ...source, guards, writes, diff: 'added', before: null }];
    if (!newAction) return [{ ...source, guards, writes, diff: 'removed', before: null }];
    const changed =
      !sameActionMeta(oldAction, newAction) ||
      guards.some((step) => step.diff !== 'same') ||
      writes.some((step) => step.diff !== 'same');
    return [
      {
        ...newAction,
        guards,
        writes,
        diff: changed ? 'changed' : 'same',
        before: changed
          ? { name: oldAction.name, params: oldAction.params, kind: oldAction.kind, summary: oldAction.summary }
          : null,
      },
    ];
  });

  const machineIds = [...new Set([...before.machines, ...after.machines].map((machine) => machine.id))];
  const machines = machineIds.flatMap((id): readonly Machine[] => {
    const oldMachine = before.machines.find((machine) => machine.id === id);
    const newMachine = after.machines.find((machine) => machine.id === id);
    if (!oldMachine && newMachine) return [{ ...newMachine, diff: 'added' }];
    if (oldMachine && !newMachine) return [{ ...oldMachine, diff: 'removed' }];
    if (!oldMachine || !newMachine) return [];
    const changed = JSON.stringify(oldMachine) !== JSON.stringify(newMachine);
    return [{ ...newMachine, diff: changed ? 'changed' : 'same' }];
  });

  const hasDiff =
    bcs.some((bc) => bc.diff !== 'same') ||
    models.some((model) => model.diff !== 'same') ||
    invariants.some((invariant) => invariant.diff !== 'same') ||
    actions.some((action) => action.diff !== 'same') ||
    machines.some((machine) => machine.diff !== 'same');

  return {
    module: after.module,
    source: after.source,
    bcs,
    tags: [...new Set([...after.tags, ...before.tags])],
    types,
    models,
    invariants,
    actions,
    machines,
    hasDiff,
  };
};

const isDiffInput = (input: unknown): boolean =>
  typeof input === 'object' && input !== null && ('after' in input || 'before' in input);

/**
 * Parses either a single snapshot or a `{ before?, after }` diff envelope.
 * The diff is derived, never authored, so red/green cannot disagree with the data.
 */
export const parseFormalModel = (input: unknown): FormalModelData => {
  if (isDiffInput(input)) {
    const parsed = v.parse(formalModelDiffSchema, input);
    const after = validateSnapshot(parsed.after);
    if (parsed.before === undefined) return fromSingleSnapshot(after);
    return diffSnapshots(validateSnapshot(parsed.before), after);
  }
  return fromSingleSnapshot(validateSnapshot(v.parse(formalModelSnapshotSchema, input)));
};
