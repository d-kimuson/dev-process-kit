import * as v from 'valibot';

import { entityIdSchema } from '../../core/schema';

/**
 * Domain model of a formal model (Quint-like): the state a program keeps, the
 * actions that change it and the invariants that must hold. It is the reader's
 * view of the formal source, not the source itself: the Code pane carries that,
 * and the Model and State-diagram panes can only show what the JSON declares.
 *
 * The shape is validated strictly. Ids are checked for uniqueness, and every
 * reference (`variable.group`, `field.ref`, `access.target`, `invariant.refs`,
 * `machine.variable`, `transition.from`/`to`) must resolve, so the diagram can
 * never point at something the page does not show.
 */

/* ------------------------------------------------------------------- schema */

const text = v.pipe(v.string(), v.minLength(1));

/** `name` (a variable) or `name.field`. */
const fieldPathSchema = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?$/, 'a reference is a variable id or a variable field'),
);

const tagsSchema = v.optional(v.array(text), []);

const fieldSchema = v.strictObject({
  name: entityIdSchema,
  type: text,
  key: v.optional(v.boolean(), false),
  ref: v.optional(fieldPathSchema),
  variants: v.optional(v.array(text)),
  description: v.optional(v.string()),
});

const variableSchema = v.strictObject({
  id: entityIdSchema,
  group: v.optional(entityIdSchema),
  label: v.optional(text),
  signature: text,
  fields: v.optional(v.array(fieldSchema), []),
  tags: tagsSchema,
});

const accessSchema = v.strictObject({
  key: entityIdSchema,
  target: fieldPathSchema,
  label: text,
  expr: v.optional(v.string()),
});

const actionSchema = v.strictObject({
  id: entityIdSchema,
  kind: v.optional(v.picklist(['init', 'step']), 'step'),
  params: v.optional(v.string()),
  summary: v.optional(v.string()),
  guards: v.optional(v.array(accessSchema), []),
  effects: v.optional(v.array(accessSchema), []),
  tags: tagsSchema,
});

const invariantSchema = v.strictObject({
  id: entityIdSchema,
  title: text,
  scope: v.optional(v.picklist(['local', 'cross']), 'local'),
  refs: v.pipe(v.array(fieldPathSchema), v.minLength(1)),
  status: v.optional(v.picklist(['verified', 'bounded', 'planned']), 'planned'),
  bound: v.optional(v.string()),
  expr: v.optional(v.string()),
  tags: tagsSchema,
});

/** A state machine's nodes and edges, the shape `dpk-board-state-diagram` reads. */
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
  variable: entityIdSchema,
  derive: v.optional(v.string()),
  states: v.pipe(v.array(stateSchema), v.minLength(1)),
  transitions: v.optional(v.array(transitionSchema), []),
});

export const formalModelSchema = v.strictObject({
  module: v.strictObject({ name: text, source: v.optional(v.string()) }),
  groups: v.optional(v.array(v.strictObject({ id: entityIdSchema, label: text })), []),
  variables: v.pipe(v.array(variableSchema), v.minLength(1)),
  actions: v.optional(v.array(actionSchema), []),
  invariants: v.optional(v.array(invariantSchema), []),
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
  readonly description: string | null;
};

export type Variable = {
  readonly id: string;
  readonly group: string | null;
  readonly label: string;
  readonly signature: string;
  readonly fields: readonly Field[];
  readonly tags: readonly string[];
};

/** What an action reads (a guard) or writes (an effect) of one variable field. */
export type Access = {
  readonly key: string;
  readonly target: string;
  readonly label: string;
  readonly expr: string | null;
};

export type Action = {
  readonly id: string;
  readonly kind: 'init' | 'step';
  readonly params: string;
  readonly summary: string | null;
  readonly guards: readonly Access[];
  readonly effects: readonly Access[];
  readonly tags: readonly string[];
};

export type Invariant = {
  readonly id: string;
  readonly title: string;
  readonly scope: 'local' | 'cross';
  readonly refs: readonly string[];
  readonly status: 'verified' | 'bounded' | 'planned';
  readonly bound: string | null;
  readonly expr: string | null;
  readonly tags: readonly string[];
};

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
  readonly variable: string;
  readonly derive: string | null;
  readonly states: readonly MachineState[];
  readonly transitions: readonly MachineTransition[];
};

export type Group = { readonly id: string; readonly label: string };

export type FormalModelData = {
  readonly module: { readonly name: string; readonly source: string | null };
  readonly groups: readonly Group[];
  readonly variables: readonly Variable[];
  readonly actions: readonly Action[];
  readonly invariants: readonly Invariant[];
  readonly machines: readonly Machine[];
  readonly code: { readonly text: string; readonly filename: string | null; readonly language: string } | null;
};

/** The only selection the board itself owns: an action, to light up the variables it reads and writes. */
export type FormalModelSelection = { readonly kind: 'action'; readonly id: string };

export const EMPTY_FORMAL_MODEL: FormalModelData = {
  module: { name: '', source: null },
  groups: [],
  variables: [],
  actions: [],
  invariants: [],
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

/** Resolves `var` or `var.field` against the declared variables. */
const checkPath = (path: string, variables: ReadonlyMap<string, Variable>, context: string): void => {
  const [variableId, fieldName, extra] = path.split('.');
  if (variableId === undefined) throw new Error(`empty reference (in ${context})`);
  const variable = variables.get(variableId);
  if (variable === undefined) throw new Error(`unknown variable (in ${context}): ${variableId}`);
  if (fieldName === undefined) return;
  if (extra !== undefined) throw new Error(`a reference has at most two parts (in ${context}): ${path}`);
  if (!variable.fields.some((field) => field.name === fieldName))
    throw new Error(`unknown field (in ${context}): ${path}`);
};

const variableOf = (path: string): string => path.split('.')[0] ?? path;

export const parseFormalModel = (input: unknown): FormalModelData => {
  const parsed = v.parse(formalModelSchema, input);
  const rawGroups = parsed.groups;
  const rawVariables = parsed.variables;
  const rawActions = parsed.actions;
  const rawInvariants = parsed.invariants;
  const rawMachines = parsed.machines;

  unique(
    rawGroups.map((group) => group.id),
    'group',
  );
  unique(
    rawVariables.map((variable) => variable.id),
    'variable',
  );
  unique(
    rawActions.map((action) => action.id),
    'action',
  );
  unique(
    rawInvariants.map((invariant) => invariant.id),
    'invariant',
  );
  unique(
    rawMachines.map((machine) => machine.id),
    'machine',
  );

  const groupIds = new Set(rawGroups.map((group) => group.id));

  const variables = rawVariables.map((variable): Variable => {
    unique(
      variable.fields.map((field) => field.name),
      `field (in variable ${variable.id})`,
    );
    if (variable.group !== undefined && !groupIds.has(variable.group))
      throw new Error(`unknown group (in variable ${variable.id}): ${variable.group}`);
    const fields = variable.fields.map((field): Field => ({
      name: field.name,
      type: field.type,
      key: field.key,
      ref: field.ref ?? null,
      variants: field.variants ?? [],
      description: field.description ?? null,
    }));
    return {
      id: variable.id,
      group: variable.group ?? null,
      label: variable.label ?? variable.id,
      signature: variable.signature,
      fields,
      tags: variable.tags,
    };
  });
  const byId = new Map(variables.map((variable) => [variable.id, variable]));

  for (const variable of variables) {
    for (const field of variable.fields) {
      if (field.ref !== null) checkPath(field.ref, byId, `variable ${variable.id}, field ${field.name}`);
    }
  }

  const actions = rawActions.map((action): Action => {
    unique(
      [...action.guards, ...action.effects].map((access) => access.key),
      `access key (in action ${action.id})`,
    );
    const toAccess = (access: NonNullable<typeof rawActions>[number]['guards'][number]): Access => {
      checkPath(access.target, byId, `action ${action.id}, ${access.key}`);
      return { key: access.key, target: access.target, label: access.label, expr: access.expr ?? null };
    };
    return {
      id: action.id,
      kind: action.kind,
      params: action.params ?? '',
      summary: action.summary ?? null,
      guards: action.guards.map(toAccess),
      effects: action.effects.map(toAccess),
      tags: action.tags,
    };
  });

  const invariants = rawInvariants.map((invariant): Invariant => {
    for (const ref of invariant.refs) checkPath(ref, byId, `invariant ${invariant.id}`);
    if (invariant.scope === 'local') {
      const variables = new Set(invariant.refs.map(variableOf));
      if (variables.size > 1)
        throw new Error(
          `a local invariant refers to one variable; use "cross" for ${invariant.id}: ${[...variables].join(', ')}`,
        );
    }
    return {
      id: invariant.id,
      title: invariant.title,
      scope: invariant.scope,
      refs: invariant.refs,
      status: invariant.status,
      bound: invariant.bound ?? null,
      expr: invariant.expr ?? null,
      tags: invariant.tags,
    };
  });

  const machines = rawMachines.map((machine): Machine => {
    if (!byId.has(machine.variable))
      throw new Error(`unknown variable (in machine ${machine.id}): ${machine.variable}`);
    unique(
      machine.states.map((state) => state.id),
      `state (in machine ${machine.id})`,
    );
    const stateIds = new Set(machine.states.map((state) => state.id));
    unique(
      machine.transitions.map((transition) => transition.id),
      `transition (in machine ${machine.id})`,
    );
    for (const transition of machine.transitions) {
      if (!stateIds.has(transition.from))
        throw new Error(`unknown transition source (in machine ${machine.id}): ${transition.from}`);
      if (!stateIds.has(transition.to))
        throw new Error(`unknown transition target (in machine ${machine.id}): ${transition.to}`);
    }
    return {
      id: machine.id,
      name: machine.name,
      variable: machine.variable,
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
    module: { name: parsed.module.name, source: parsed.module.source ?? null },
    groups: rawGroups.map((group) => ({ id: group.id, label: group.label })),
    variables,
    actions,
    invariants,
    machines,
    code:
      parsed.code === undefined
        ? null
        : { text: parsed.code.text, filename: parsed.code.filename ?? null, language: parsed.code.language },
  };
};
