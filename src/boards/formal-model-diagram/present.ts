import { clamp } from 'es-toolkit/math';

import type { FormalModelMessages } from './messages';
import type { Action, FormalModelData, Invariant, Machine, Model, Step, TypeDef } from './model';

import { tagStateMatches, type TagState } from '../../core/board-model';

/**
 * The formal model as the panes read it. Every function here is pure: it
 * answers what the reader should see, never how the DOM draws it.
 */

/** Which panes the reader can reach: only those with something to show. */
export type Pane = 'model' | 'states' | 'code';

export const PANES: readonly Pane[] = ['model', 'states', 'code'];

/** States only with a machine, Code only with the source; Model always. */
export const panesOf = (data: FormalModelData): readonly Pane[] =>
  PANES.filter((pane) => pane === 'model' || (pane === 'states' ? data.machines.length > 0 : data.code !== null));

/** The pane to open on: the wanted one when it exists, else the Model pane. */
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

/* ------------------------------------------------------------------ geometry */

/** The world's fixed measures in world pixels: one column of cards per Bounded Context. */
export const WORLD = {
  cardW: 300,
  colGap: 76,
  x0: 40,
  cardTop: 100,
  frameTop: 60,
  framePad: 20,
  cardGap: 18,
  crossGap: 30,
  bottomPad: 24,
} as const;

/** The left edge of the `index`-th BC column. */
export const columnX = (index: number): number => WORLD.x0 + index * (WORLD.cardW + WORLD.colGap);

/** The world's width for `columns` BCs; the cross-model band never gets narrower than 620px. */
export const worldWidth = (columns: number): number => {
  const cols = columns * WORLD.cardW + Math.max(0, columns - 1) * WORLD.colGap;
  return WORLD.x0 * 2 + Math.max(cols, 620);
};

export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

export type WorldLayout = {
  readonly cards: ReadonlyMap<string, { readonly x: number; readonly y: number }>;
  readonly frames: ReadonlyMap<string, Rect>;
  readonly band: Rect;
  readonly world: Rect;
};

/**
 * Stacks each BC's cards in its column from their measured heights, frames
 * each column, and puts the cross-model band under the tallest one.
 */
export const layoutWorld = (
  data: FormalModelData,
  cardHeight: (modelId: string) => number,
  bandHeight: number,
): WorldLayout => {
  const width = worldWidth(data.bcs.length);
  const cards = new Map<string, { x: number; y: number }>();
  const frames = new Map<string, Rect>();
  let maxBottom: number = WORLD.cardTop;
  data.bcs.forEach((bc, index) => {
    const x = columnX(index);
    let y: number = WORLD.cardTop;
    for (const model of data.models.filter((entry) => entry.bc === bc.id)) {
      cards.set(model.id, { x, y });
      y += cardHeight(model.id) + WORLD.cardGap;
    }
    const bottom = y - WORLD.cardGap;
    const rect = {
      x: x - WORLD.framePad,
      y: WORLD.frameTop,
      w: WORLD.cardW + WORLD.framePad * 2,
      h: Math.max(bottom, WORLD.cardTop) - WORLD.frameTop + WORLD.framePad,
    };
    frames.set(bc.id, rect);
    maxBottom = Math.max(maxBottom, rect.y + rect.h);
  });
  const bandTop = maxBottom + WORLD.crossGap;
  const band = { x: WORLD.x0, y: bandTop, w: width - WORLD.x0 * 2, h: bandHeight };
  return { cards, frames, band, world: { x: 0, y: 0, w: width, h: bandTop + bandHeight + WORLD.bottomPad } };
};

export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** The focused BCs' world box, or the whole world when nothing is focused. */
export const focusBox = (layout: WorldLayout, focus: readonly string[]): Box => {
  const rects = focus.map((id) => layout.frames.get(id)).filter((rect): rect is Rect => rect !== undefined);
  if (rects.length === 0)
    return { x: layout.world.x, y: layout.world.y, width: layout.world.w, height: layout.world.h };
  const left = Math.min(...rects.map((rect) => rect.x));
  const top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.w));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.h));
  return { x: left, y: top, width: right - left, height: bottom - top };
};

/** The docked drawer's width limits: the reader drags within these, and never past 60% of the panel. */
export const DRAWER = { min: 280, max: 640, initial: 400, ratio: 0.6, step: 16, bigStep: 48 } as const;

export const drawerLimit = (panelWidth: number): number => {
  const available = panelWidth > 0 ? panelWidth * DRAWER.ratio : DRAWER.max;
  return Math.round(clamp(available, DRAWER.min, DRAWER.max));
};

export const clampDrawer = (px: number, panelWidth: number): number =>
  Math.round(clamp(Number.isFinite(px) ? px : DRAWER.initial, DRAWER.min, drawerLimit(panelWidth)));

/** The width a drawer key moves to, or `null` for a key it ignores. */
export const drawerKeyWidth = (key: string, shift: boolean, width: number, panelWidth: number): number | null => {
  const step = shift ? DRAWER.bigStep : DRAWER.step;
  if (key === 'ArrowLeft') return width + step;
  if (key === 'ArrowRight') return width - step;
  if (key === 'Home') return DRAWER.min;
  if (key === 'End') return drawerLimit(panelWidth);
  return null;
};

/* ------------------------------------------------------------------- models */

/** A model reads by its aggregate's type name (`User`), not its state variable (`users`), when it has one. */
export const aggregateNameOf = (model: Model | undefined, id: string): string =>
  /^[A-Z]\w*$/.exec((model?.signature ?? '').split('->').pop()?.trim() ?? '')?.[0] ?? id;

export const localInvariants = (data: FormalModelData, modelId: string): readonly Invariant[] =>
  data.invariants.filter((invariant) => invariant.scope === 'local' && invariant.model === modelId);

export const crossInvariants = (data: FormalModelData): readonly Invariant[] =>
  data.invariants.filter((invariant) => invariant.scope === 'cross');

/** The models a cross-model invariant names, once each. */
export const refModels = (invariant: Invariant): readonly string[] => [
  ...new Set(invariant.refs.map((ref) => ref.split('.')[0] ?? ref)),
];

/** Splits `text` on `sep` at bracket depth 0. */
export const splitTop = (text: string, sep: string): readonly string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? '';
    if ('([{'.includes(ch)) depth += 1;
    if (')]}'.includes(ch)) depth -= 1;
    if (depth === 0 && text.startsWith(sep, i)) {
      parts.push(current.trim());
      current = '';
      i += sep.length - 1;
    } else current += ch;
  }
  if (current.trim() !== '') parts.push(current.trim());
  return parts;
};

export type SumVariant = {
  readonly tag: string;
  readonly payload: string | readonly { readonly name: string; readonly type: string }[] | null;
};
export type Sum = { readonly name: string; readonly kind: 'enum' | 'sum'; readonly variants: readonly SumVariant[] };

const parseRecord = (text: string): readonly { name: string; type: string }[] =>
  splitTop(text.trim().replace(/^\{/, '').replace(/\}$/, ''), ',').map((part) => {
    const at = part.indexOf(':');
    return { name: part.slice(0, at).trim(), type: part.slice(at + 1).trim() };
  });

const parseVariant = (text: string): SumVariant | null => {
  const match = /^([A-Za-z_]\w*)\s*(?:\(([\s\S]*)\))?$/.exec(text.trim());
  if (!match?.[1] || /^(int|str|bool)$/.test(match[1])) return null;
  const payload = match[2]?.trim();
  return {
    tag: match[1],
    payload: payload === undefined ? null : payload.startsWith('{') ? parseRecord(payload) : payload,
  };
};

/** The type a field's value finally holds: the map's value, unwrapped from Option / List / Set. */
export const innerType = (type: string): string => {
  let t = splitTop(type, '->').at(-1) ?? '';
  for (
    let m = /^(?:Option|List|Set)\[([\s\S]*)\]$/.exec(t);
    m?.[1] !== undefined;
    m = /^(?:Option|List|Set)\[([\s\S]*)\]$/.exec(t)
  )
    t = m[1].trim();
  return t;
};

/** The sum (or plain enum) a declared type spells out, or `null` when it is not one worth unfolding. */
export const sumOf = (types: readonly TypeDef[], name: string): Sum | null => {
  const def = types.find((type) => type.name.replace(/\[.*$/, '') === name);
  if (def === undefined || name === 'Option' || def.variants.length < 2) return null;
  const variants = def.variants.map(parseVariant);
  const parsed = variants.filter((variant): variant is SumVariant => variant !== null);
  if (parsed.length !== variants.length) return null;
  return { name, kind: parsed.every((variant) => variant.payload === null) ? 'enum' : 'sum', variants: parsed };
};

/** A model's own sum, unfolded under its fields when the model is not already split into variants. */
export const modelSum = (types: readonly TypeDef[], model: Model): Sum | null =>
  model.variants !== null ? null : sumOf(types, model.signature.split('->').at(-1)?.trim() ?? '');

/** An action's parameters, split at the top level. */
export const actionParams = (action: Action): readonly string[] =>
  splitTop(action.params, ',')
    .map((param) => param.trim())
    .filter((param) => param !== '');

/* ------------------------------------------------------------------ actions */

export type AccessKind = 'r' | 'w' | 'rw';

export const accessLabel = (kind: AccessKind): string => (kind === 'rw' ? 'R·W' : kind === 'w' ? 'W' : 'R');

/** Where a step lands: its own `at` anchor, else the model it names. */
export const anchorOf = (step: Step): string => step.at ?? step.field;

export type ActionAccess = { readonly id: string; readonly bc: string; readonly kind: AccessKind };

export type DerivedAction = {
  readonly action: Action;
  readonly touchedModels: ReadonlySet<string>;
  readonly access: readonly ActionAccess[];
  readonly accessBcs: ReadonlySet<string>;
  readonly unchangedModels: readonly string[];
  readonly affectedInvariants: readonly Invariant[];
};

const kindOf = (read: boolean, write: boolean): AccessKind | null =>
  read && write ? 'rw' : write ? 'w' : read ? 'r' : null;

/** What an action touches: the models it reads and writes, and the invariants its writes can break. */
export const deriveAction = (data: FormalModelData, action: Action): DerivedAction => {
  const modelOf = (anchor: string): string => anchor.split('.')[0] ?? anchor;
  const writeFields = new Set(action.writes.map(anchorOf));
  const readModels = new Set(action.guards.map((step) => modelOf(anchorOf(step))));
  const writeModels = new Set([...writeFields].map(modelOf));
  const touchedModels = new Set([...writeModels, ...readModels]);
  const access = data.models.flatMap((model): ActionAccess[] => {
    const kind = kindOf(readModels.has(model.id), writeModels.has(model.id));
    return kind === null ? [] : [{ id: model.id, bc: model.bc, kind }];
  });
  const writeTouches = (ref: string): boolean => {
    const refModel = modelOf(ref);
    for (const field of writeFields) {
      if (field === ref) return true;
      if (!field.includes('.') && field === refModel) return true;
    }
    return false;
  };
  return {
    action,
    touchedModels,
    access,
    accessBcs: new Set(access.map((entry) => entry.bc)),
    unchangedModels: data.models.map((model) => model.id).filter((id) => !touchedModels.has(id)),
    affectedInvariants: data.invariants.filter((invariant) => invariant.refs.some(writeTouches)),
  };
};

export type AnchorMark = { readonly kind: AccessKind; readonly guard: Step | null; readonly write: Step | null };

/** Each anchor an action reads or writes, with the step that does it, for the R / W marks on the cards. */
export const anchorMarks = (action: Action): ReadonlyMap<string, AnchorMark> => {
  const guards = new Map(action.guards.map((step) => [anchorOf(step), step]));
  const writes = new Map(action.writes.map((step) => [anchorOf(step), step]));
  const marks = new Map<string, AnchorMark>();
  for (const key of new Set([...guards.keys(), ...writes.keys()])) {
    const guard = guards.get(key) ?? null;
    const write = writes.get(key) ?? null;
    marks.set(key, { kind: kindOf(guard !== null, write !== null) ?? 'r', guard, write });
  }
  return marks;
};

/* ------------------------------------------------------------ tags & search */

export const BC_TAG = 'BC:';

/** The chips: one per BC (counting its models), then every label in the model's tag order. */
export const tagOptions = (data: FormalModelData): readonly { readonly tag: string; readonly count: number }[] => {
  const order = [...data.tags];
  const counts = new Map<string, number>(order.map((tag) => [tag, 0]));
  for (const item of [...data.models, ...data.invariants, ...data.actions]) {
    for (const tag of item.tags) {
      if (!counts.has(tag)) order.push(tag);
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [
    ...data.bcs.map((bc) => ({ tag: `${BC_TAG}${bc.id}`, count: data.models.filter((m) => m.bc === bc.id).length })),
    ...order.map((tag) => ({ tag, count: counts.get(tag) ?? 0 })),
  ];
};

/** The picked chips split into the BCs to focus and the labels to filter by. */
export const splitTagState = (state: TagState): { readonly bcFocus: readonly string[]; readonly labels: TagState } => ({
  bcFocus: state.active.filter((tag) => tag.startsWith(BC_TAG)).map((tag) => tag.slice(BC_TAG.length)),
  labels: { active: state.active.filter((tag) => !tag.startsWith(BC_TAG)), match: state.match },
});

export const labelPasses = (tags: readonly string[], labels: TagState): boolean => tagStateMatches(tags, labels);

const has = (value: string | null | undefined, query: string): boolean => (value ?? '').toLowerCase().includes(query);

export const modelMatches = (model: Model, query: string): boolean =>
  has(model.id, query) ||
  has(model.label, query) ||
  has(model.signature, query) ||
  model.fields.some((field) => has(field.name, query) || has(field.type, query) || has(field.desc, query));

export const fieldMatches = (field: Model['fields'][number], query: string): boolean =>
  `${field.name} ${field.type} ${field.desc ?? ''}`.toLowerCase().includes(query);

export const invariantMatches = (invariant: Invariant, query: string): boolean =>
  has(invariant.id, query) || has(invariant.title, query) || has(invariant.expr, query);

export const actionMatches = (action: Action, query: string): boolean =>
  has(action.id, query) ||
  has(action.params, query) ||
  has(action.summary, query) ||
  action.tags.some((tag) => has(tag, query));

/* ------------------------------------------------------------- state pane */

/** The models no machine draws. */
export const statelessModels = (data: FormalModelData): readonly Model[] => {
  const owned = new Set(data.machines.map((machine) => machine.model));
  return data.models.filter((model) => !owned.has(model.id));
};

export type MachineMeta = {
  readonly initial: readonly string[];
  readonly terminal: readonly string[];
};

export const machineMeta = (machine: Machine): MachineMeta => ({
  initial: machine.states.filter((state) => state.kind === 'initial').map((state) => state.name),
  terminal: machine.states.filter((state) => state.kind === 'terminal').map((state) => state.name),
});

/* ---------------------------------------------------------- comment targets */

/** A comment target's kind and id path, before the element prefixes its own id. */
export type FormalModelTarget = {
  readonly kind: 'bc' | 'model' | 'field' | 'invariant' | 'action' | 'guard' | 'write' | 'machine' | 'code';
  readonly segments: readonly string[];
  readonly label: string;
};

/**
 * Every commentable part of the model, in reading order. The State-diagram
 * pane's own states and transitions are the nested board's targets.
 */
export const targetsOf = (data: FormalModelData, m: FormalModelMessages): readonly FormalModelTarget[] => [
  ...data.bcs.flatMap((bc) => [
    { kind: 'bc' as const, segments: [bc.id], label: `${BC_TAG}${bc.id}` },
    ...data.models
      .filter((model) => model.bc === bc.id)
      .flatMap((model) => [
        { kind: 'model' as const, segments: [model.id], label: model.label },
        ...model.fields.map((field) => ({
          kind: 'field' as const,
          segments: [model.id, field.name],
          label: `${model.id}.${field.name}`,
        })),
      ]),
  ]),
  ...data.invariants.map((invariant) => ({
    kind: 'invariant' as const,
    segments: [invariant.id],
    label: invariant.title,
  })),
  ...data.actions.flatMap((action) => [
    { kind: 'action' as const, segments: [action.id], label: `${action.name}(${action.params})` },
    ...action.guards.map((step) => ({
      kind: 'guard' as const,
      segments: [action.id, step.key],
      label: `${action.name} · ${m.read} · ${step.label}`,
    })),
    ...action.writes.map((step) => ({
      kind: 'write' as const,
      segments: [action.id, step.key],
      label: `${action.name} · ${m.write} · ${step.label}`,
    })),
  ]),
  ...data.machines.map((machine) => ({ kind: 'machine' as const, segments: [machine.id], label: machine.name })),
  ...(data.code === null ? [] : [{ kind: 'code' as const, segments: [], label: m.paneCode }]),
];
