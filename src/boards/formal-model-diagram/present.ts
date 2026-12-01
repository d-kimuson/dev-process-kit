import type { FormalModelMessages } from './messages';
import type { Action, FormalModelData, Group, Machine, Variable } from './model';

import { tagStateMatches, type TagState } from '../../core/board-model';

/**
 * The formal model as the panes read it. Every function here is pure: it
 * answers what the reader should see, never how the DOM draws it. The element
 * turns these answers into markup and comment refs.
 */

/** Which panes the reader can reach: only those with something to show. */
export type Pane = 'model' | 'states' | 'code';

export const PANES: readonly Pane[] = ['model', 'states', 'code'];

/** Where a field is read (`R`), written (`W`) or both. */
export type AccessKind = 'R' | 'W' | 'RW';

/** One variable's bucket in the Model pane: a group's variables in order, or the ungrouped tail. */
export type VariableGroup = { readonly group: Group | null; readonly variables: readonly Variable[] };

/**
 * The panes this model offers: States only with a machine, Code only with the
 * source. Model always, even when empty, so the element always has one pane.
 */
export const panesOf = (data: FormalModelData): readonly Pane[] =>
  PANES.filter((pane) => pane === 'model' || (pane === 'states' ? data.machines.length > 0 : data.code !== null));

/** The pane to open on: the wanted one when it exists, else the first on offer. */
export const currentPane = (panes: readonly Pane[], wanted: Pane): Pane => (panes.includes(wanted) ? wanted : 'model');

/** The pane an arrow key moves to, wrapping, or `null` when it does not move. */
export const nextPane = (key: string, current: Pane, panes: readonly Pane[]): Pane | null => {
  if (panes.length === 0) return null;
  const index = panes.indexOf(current);
  const at = index === -1 ? 0 : index;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return panes[(at + 1) % panes.length] ?? null;
    case 'ArrowLeft':
    case 'ArrowUp':
      return panes[(at - 1 + panes.length) % panes.length] ?? null;
    case 'Home':
      return panes[0] ?? null;
    case 'End':
      return panes[panes.length - 1] ?? null;
    default:
      return null;
  }
};

/**
 * Variables grouped for reading: each group in its declared order, then the
 * variables without a group. A group with no variable is not drawn.
 */
export const variableGroups = (data: FormalModelData): readonly VariableGroup[] => {
  const groups = data.groups.map((group) => ({
    group,
    variables: data.variables.filter((variable) => variable.group === group.id),
  }));
  const loose = data.variables.filter((variable) => variable.group === null);
  return [
    ...groups.filter((entry) => entry.variables.length > 0),
    ...(loose.length === 0 ? [] : [{ group: null, variables: loose }]),
  ];
};

/** The invariants scoped to one variable, in declaration order. */
export const localInvariants = (
  data: FormalModelData,
  variableId: string,
): readonly FormalModelData['invariants'][number][] =>
  data.invariants.filter(
    (invariant) => invariant.scope === 'local' && invariant.refs.every((ref) => ref.split('.')[0] === variableId),
  );

/** The invariants a single variable cannot hold on its own. */
export const crossInvariants = (data: FormalModelData): readonly FormalModelData['invariants'][number][] =>
  data.invariants.filter((invariant) => invariant.scope === 'cross');

/**
 * What an action reads and writes, per variable or field, keyed by `var` or
 * `var.field`. A field both guarded and written is `RW`.
 */
export const accessOf = (data: FormalModelData, actionId: string): ReadonlyMap<string, AccessKind> => {
  const action = data.actions.find((candidate) => candidate.id === actionId);
  const access = new Map<string, AccessKind>();
  if (action === undefined) return access;
  for (const guard of action.guards) access.set(guard.target, 'R');
  for (const effect of action.effects) {
    access.set(effect.target, access.get(effect.target) === 'R' ? 'RW' : 'W');
  }
  return access;
};

/** The variables an action touches, so the rest dims while it is selected. */
export const touchedVariables = (data: FormalModelData, actionId: string): ReadonlySet<string> => {
  const touched = new Set<string>();
  for (const key of accessOf(data, actionId).keys()) touched.add(key.split('.')[0] ?? key);
  return touched;
};

/** The variables no machine's `variable` names — the state diagram has nothing to draw for them. */
export const statelessVariables = (data: FormalModelData): readonly Variable[] => {
  const owned = new Set(data.machines.map((machine) => machine.variable));
  return data.variables.filter((variable) => !owned.has(variable.id));
};

export type MachineMeta = {
  readonly variables: readonly string[];
  readonly initial: readonly string[];
  readonly terminal: readonly string[];
};

/** What a machine's meta line lists: its variable, its starting states and its ending states. */
export const machineMeta = (machine: Machine): MachineMeta => ({
  variables: [machine.variable],
  initial: machine.states.filter((state) => state.kind === 'initial').map((state) => state.name),
  terminal: machine.states.filter((state) => state.kind === 'terminal').map((state) => state.name),
});

/** Every tag list in the model, for the tag filter row. */
export const tagListsOf = (data: FormalModelData): readonly (readonly string[])[] => [
  ...data.variables.map((variable) => variable.tags),
  ...data.actions.map((action) => action.tags),
  ...data.invariants.map((invariant) => invariant.tags),
];

export type ModelVisibility = {
  readonly variables: readonly Variable[];
  readonly actions: readonly Action[];
  readonly invariants: readonly FormalModelData['invariants'][number][];
};

/**
 * The model filtered by the tag chips. A variable, action or invariant stays
 * when its own tags pass; an invariant with no tags still shows while a filter
 * is active only when nothing else in the model matches, so filtering never
 * leaves the reader with an empty pane by accident.
 */
export const visibleModel = (data: FormalModelData, tags: TagState): ModelVisibility => {
  if (tags.active.length === 0)
    return { variables: data.variables, actions: data.actions, invariants: data.invariants };
  const pass = (item: { readonly tags: readonly string[] }): boolean => tagStateMatches(item.tags, tags);
  const variables = data.variables.filter(pass);
  const actions = data.actions.filter(pass);
  const invariants = data.invariants.filter(pass);
  if (variables.length === 0 && actions.length === 0 && invariants.length === 0)
    return { variables: data.variables, actions: data.actions, invariants: data.invariants };
  return { variables, actions, invariants };
};

/** A comment target's kind and id path, before the element prefixes its own id. */
export type FormalModelTarget =
  | { readonly kind: 'group'; readonly group: string; readonly label: string }
  | { readonly kind: 'var'; readonly variable: string; readonly label: string }
  | { readonly kind: 'field'; readonly variable: string; readonly field: string; readonly label: string }
  | { readonly kind: 'invariant'; readonly invariant: string; readonly label: string }
  | { readonly kind: 'action'; readonly action: string; readonly label: string }
  | { readonly kind: 'guard'; readonly action: string; readonly key: string; readonly label: string }
  | { readonly kind: 'effect'; readonly action: string; readonly key: string; readonly label: string }
  | { readonly kind: 'machine'; readonly machine: string; readonly label: string }
  | { readonly kind: 'code'; readonly label: string };

/** The id segments a target encodes, after its kind. */
export const targetSegments = (target: FormalModelTarget): readonly string[] => {
  switch (target.kind) {
    case 'group':
      return [target.group];
    case 'var':
      return [target.variable];
    case 'field':
      return [target.variable, target.field];
    case 'invariant':
      return [target.invariant];
    case 'action':
      return [target.action];
    case 'guard':
    case 'effect':
      return [target.action, target.key];
    case 'machine':
      return [target.machine];
    case 'code':
      return [];
  }
};

const actionLabel = (action: Action): string => `${action.id}(${action.params})`;

/** The dictionary's word for an invariant's status. */
export const statusLabel = (m: FormalModelMessages, status: FormalModelData['invariants'][number]['status']): string =>
  status === 'verified' ? m.statusVerified : status === 'bounded' ? m.statusBounded : m.statusPlanned;

/** The dictionary's word for an action's kind. */
export const kindLabel = (m: FormalModelMessages, kind: Action['kind']): string =>
  kind === 'init' ? m.kindInit : m.kindStep;

/**
 * Every commentable part of the model, in reading order. The State-diagram
 * pane's own states and transitions are the nested board's targets, so they
 * are not listed here: two providers must not name the same ref.
 */
export const targetsOf = (data: FormalModelData, m: FormalModelMessages): readonly FormalModelTarget[] => [
  ...variableGroups(data).flatMap((entry) => [
    ...(entry.group === null ? [] : [{ kind: 'group' as const, group: entry.group.id, label: entry.group.label }]),
    ...entry.variables.flatMap((variable) => [
      { kind: 'var' as const, variable: variable.id, label: variable.label },
      ...variable.fields.map((field) => ({
        kind: 'field' as const,
        variable: variable.id,
        field: field.name,
        label: `${variable.id}.${field.name}`,
      })),
    ]),
  ]),
  ...data.invariants.map((invariant) => ({
    kind: 'invariant' as const,
    invariant: invariant.id,
    label: invariant.title,
  })),
  ...data.actions.flatMap((action) => [
    { kind: 'action' as const, action: action.id, label: actionLabel(action) },
    ...action.guards.map((guard) => ({
      kind: 'guard' as const,
      action: action.id,
      key: guard.key,
      label: `${action.id} · ${m.guard} · ${guard.label}`,
    })),
    ...action.effects.map((effect) => ({
      kind: 'effect' as const,
      action: action.id,
      key: effect.key,
      label: `${action.id} · ${m.effect} · ${effect.label}`,
    })),
  ]),
  ...data.machines.map((machine) => ({ kind: 'machine' as const, machine: machine.id, label: machine.name })),
  ...(data.code === null ? [] : [{ kind: 'code' as const, label: m.paneCode }]),
];
