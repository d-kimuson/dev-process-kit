import { clamp } from 'es-toolkit/math';

import type { FormalModelMessages } from './messages';
import type { Action, Bc, DiffStatus, Field, FormalModelData, Invariant, Machine, Model, Step, TypeDef } from './model';

import { tagStateMatches, type TagState } from '../../core/board-model';

/**
 * The formal model as the panes read it. Every function here is pure: it
 * answers what the reader should see, never how the DOM draws it.
 */

/** Which panes the reader can reach: only those with something to show. */
export type Pane = 'model' | 'states' | 'code';

export const PANES: readonly Pane[] = ['model', 'states', 'code'];

/**
 * States only with a machine, Code only while an element is slotted into it;
 * Model always.
 */
export const panesOf = (data: FormalModelData, hasCode: boolean): readonly Pane[] =>
  PANES.filter((pane) => pane === 'model' || (pane === 'states' ? data.machines.length > 0 : hasCode));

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

export const diffSymbol = (diff: DiffStatus): string =>
  diff === 'added' ? '+' : diff === 'removed' ? '−' : diff === 'changed' ? '~' : '';

const diffClass = (diff: DiffStatus): string => (diff === 'same' ? '' : `is-${diff}`);

const activeSteps = (action: Action, steps: readonly Step[]): readonly Step[] =>
  action.diff === 'removed' ? steps : steps.filter((step) => step.diff !== 'removed');

/** What an action touches: the models it reads and writes, and the invariants its writes can break. */
export const deriveAction = (data: FormalModelData, action: Action): DerivedAction => {
  const modelOf = (anchor: string): string => anchor.split('.')[0] ?? anchor;
  const guards = activeSteps(action, action.guards);
  const writes = activeSteps(action, action.writes);
  const writeFields = new Set(writes.map(anchorOf));
  const readModels = new Set(guards.map((step) => modelOf(anchorOf(step))));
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
    unchangedModels: data.models
      .filter((model) => model.diff !== 'removed')
      .map((model) => model.id)
      .filter((id) => !touchedModels.has(id)),
    affectedInvariants: data.invariants.filter(
      (invariant) => (action.diff === 'removed' || invariant.diff !== 'removed') && invariant.refs.some(writeTouches),
    ),
  };
};

export type AnchorMark = { readonly kind: AccessKind; readonly guard: Step | null; readonly write: Step | null };

/** Each anchor an action reads or writes, with the step that does it, for the R / W marks on the cards. */
export const anchorMarks = (action: Action): ReadonlyMap<string, AnchorMark> => {
  const guards = new Map(activeSteps(action, action.guards).map((step) => [anchorOf(step), step]));
  const writes = new Map(activeSteps(action, action.writes).map((step) => [anchorOf(step), step]));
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
  const owned = new Set(data.machines.filter((machine) => machine.diff !== 'removed').map((machine) => machine.model));
  return data.models.filter((model) => model.diff !== 'removed' && !owned.has(model.id));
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
 * pane's own states and transitions are the nested board's targets, and only a
 * filled Code pane is one.
 */
export const targetsOf = (
  data: FormalModelData,
  m: FormalModelMessages,
  hasCode: boolean,
): readonly FormalModelTarget[] => [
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
  ...(hasCode ? [{ kind: 'code' as const, segments: [], label: m.paneCode }] : []),
];

/* ------------------------------------------------------------------- picks */

/** A picked canvas element: a model card, a field row or an invariant. */
export type Erd = { readonly type: 'model' | 'field' | 'inv'; readonly id: string };

/** The pick a `data-erd` value names (`model:books`, `field:books.status`, `inv:one-status`). */
export const parseErd = (value: string | undefined): Erd | null => {
  if (value === undefined) return null;
  const at = value.indexOf(':');
  const type = value.slice(0, at);
  return type === 'model' || type === 'field' || type === 'inv' ? { type, id: value.slice(at + 1) } : null;
};

export const sameErd = (a: Erd | null, b: Erd | null): boolean =>
  a !== null && b !== null && a.type === b.type && a.id === b.id;

/** The models a pick reaches: the card itself, the field's model, or the models an invariant names. */
export const erdModels = (data: FormalModelData, erd: Erd | null): ReadonlySet<string> | null => {
  if (erd === null) return null;
  if (erd.type === 'model') return new Set([erd.id]);
  if (erd.type === 'field') return new Set([erd.id.split('.')[0] ?? erd.id]);
  const invariant = data.invariants.find((entry) => entry.id === erd.id);
  return new Set(invariant === undefined ? [] : refModels(invariant));
};

/* ------------------------------------------------------------ view models */

/** What the reader is looking at on the canvas, from the element's view state. */
export type Highlight = {
  /** The search, trimmed and lower-cased. */
  readonly query: string;
  readonly tagFilter: TagState;
  /** The action locked or hovered in the drawer. */
  readonly action: DerivedAction | null;
  /** The canvas element locked or hovered. */
  readonly erd: Erd | null;
  /** The canvas element locked: the one drawn pressed. */
  readonly locked: Erd | null;
};

const classNames = (...names: readonly string[]): string => names.filter(Boolean).join(' ');

const isPressed = (locked: Erd | null, type: Erd['type'], id: string): boolean =>
  locked?.type === type && locked.id === id;

/** A type as written, with the enum it names spelled out after it. */
export type TypeView = { readonly text: string; readonly enumTags: readonly string[] | null };

export type SumVariantView = {
  readonly tag: string;
  /** A positional payload (`Partial(BookStatus)`), or `null`. */
  readonly payload: TypeView | null;
  /** A record payload's fields. */
  readonly fields: readonly { readonly name: string; readonly type: TypeView }[];
};

export type SumView =
  | { readonly kind: 'enum'; readonly tags: readonly string[] }
  | { readonly kind: 'sum'; readonly variants: readonly SumVariantView[] };

const enumTags = (sum: Sum): readonly string[] => sum.variants.map((variant) => variant.tag);

const presentType = (types: readonly TypeDef[], type: string): TypeView => {
  const nested = sumOf(types, innerType(type));
  return { text: type, enumTags: nested?.kind === 'enum' ? enumTags(nested) : null };
};

/** A sum unfolded: an enum's tags, or each variant with its payload; `omit` drops the fields the card already lists. */
export const presentSum = (types: readonly TypeDef[], sum: Sum, omit: ReadonlySet<string> = new Set()): SumView =>
  sum.kind === 'enum'
    ? { kind: 'enum', tags: enumTags(sum) }
    : {
        kind: 'sum',
        variants: sum.variants.map((variant) => ({
          tag: variant.tag,
          payload: typeof variant.payload === 'string' ? presentType(types, variant.payload) : null,
          fields:
            variant.payload === null || typeof variant.payload === 'string'
              ? []
              : variant.payload
                  .filter((field) => !omit.has(field.name))
                  .map((field) => ({ name: field.name, type: presentType(types, field.type) })),
        })),
      };

export type FieldView = {
  /** `model.field`. */
  readonly id: string;
  readonly model: string;
  readonly name: string;
  readonly type: string;
  readonly beforeType: string | null;
  readonly key: boolean;
  readonly ref: string | null;
  readonly diff: DiffStatus;
  readonly symbol: string;
  readonly className: string;
  readonly title: string;
  readonly pressed: boolean;
  readonly mark: AccessKind | null;
  readonly sum: SumView | null;
};

export type InvariantView = {
  readonly id: string;
  readonly title: string;
  readonly beforeTitle: string | null;
  readonly expr: string;
  readonly beforeExpr: string | null;
  readonly status: string;
  readonly beforeStatus: string | null;
  readonly bound: string | null;
  readonly diff: DiffStatus;
  readonly symbol: string;
  readonly className: string;
  readonly pressed: boolean;
};

export type CrossView = InvariantView & { readonly style: string; readonly refs: readonly string[] };

export type CardView = {
  readonly id: string;
  readonly bc: string;
  readonly name: string;
  readonly label: string;
  readonly signature: string;
  readonly beforeSignature: string | null;
  readonly diff: DiffStatus;
  readonly hasDiff: boolean;
  readonly symbol: string;
  readonly className: string;
  readonly style: string;
  readonly pressed: boolean;
  /** The mark on the card's head when the action touches the model as a whole. */
  readonly head: AccessKind | null;
  readonly variants: readonly string[] | null;
  readonly unchanged: boolean;
  /** The fields every variant shares. */
  readonly fields: readonly FieldView[];
  readonly variantFields: readonly { readonly name: string; readonly fields: readonly FieldView[] }[];
  readonly sum: SumView | null;
  readonly invariants: readonly InvariantView[];
};

export type FrameView = {
  readonly id: string;
  readonly label: string;
  readonly diff: Bc['diff'];
  readonly symbol: string;
  readonly className: string;
  readonly style: string;
};

export type WorldView = {
  readonly frames: readonly FrameView[];
  readonly cards: readonly CardView[];
  readonly bandStyle: string;
  readonly cross: readonly CrossView[];
};

type WorldContext = {
  readonly h: Highlight;
  readonly labels: TagState;
  readonly labelsOn: boolean;
  readonly focus: ReadonlySet<string>;
  readonly marks: ReadonlyMap<string, AnchorMark>;
  readonly invHit: ReadonlySet<string>;
  readonly invSearch: ReadonlyMap<string, boolean>;
  readonly invRefs: ReadonlySet<string>;
};

const presentField = (data: FormalModelData, model: Model, field: Field, ctx: WorldContext): FieldView => {
  const { h } = ctx;
  const id = `${model.id}.${field.name}`;
  const mark = ctx.marks.get(id);
  const title =
    mark === undefined
      ? [field.desc, field.variants.length > 0 ? field.variants.join(' | ') : '', field.ref ? `→ ${field.ref}` : '']
          .filter(Boolean)
          .join('\n')
      : [mark.guard ? `R: ${mark.guard.expr}` : '', mark.write ? `W: ${mark.write.expr}` : '']
          .filter(Boolean)
          .join('\n');
  const sum = sumOf(data.types, innerType(field.type));
  return {
    id,
    model: model.id,
    name: field.name,
    type: field.type,
    beforeType: field.before !== null && field.before.type !== field.type ? field.before.type : null,
    key: field.key,
    ref: field.ref,
    diff: field.diff,
    symbol: diffSymbol(field.diff),
    className: classNames(
      'qc-field',
      diffClass(field.diff),
      mark ? `is-${mark.kind}` : '',
      h.action === null && h.erd?.type === 'field' && h.erd.id === id ? 'is-field-active' : '',
      h.action === null && ctx.invRefs.has(id) ? 'is-inv-ref' : '',
      h.query !== '' && fieldMatches(field, h.query) ? 'is-search-hit' : '',
    ),
    title,
    pressed: isPressed(h.locked, 'field', id),
    mark: mark?.kind ?? null,
    sum: sum === null ? null : presentSum(data.types, sum),
  };
};

const invariantClass = (base: string, invariant: Invariant, ctx: WorldContext): string =>
  classNames(
    base,
    diffClass(invariant.diff),
    ctx.invHit.has(invariant.id) ? 'is-inv-hit' : '',
    ctx.h.action === null && ctx.h.erd?.type === 'inv' && ctx.h.erd.id === invariant.id ? 'is-active' : '',
    ctx.h.query !== '' && ctx.invSearch.get(invariant.id) === true ? 'is-search-hit' : '',
  );

const presentInvariant = (invariant: Invariant, base: string, ctx: WorldContext): InvariantView => ({
  id: invariant.id,
  title: invariant.title,
  beforeTitle: invariant.before !== null && invariant.before.title !== invariant.title ? invariant.before.title : null,
  expr: invariant.expr,
  beforeExpr: invariant.before !== null && invariant.before.expr !== invariant.expr ? invariant.before.expr : null,
  status: invariant.status,
  beforeStatus:
    invariant.before !== null && invariant.before.status !== invariant.status ? invariant.before.status : null,
  bound: invariant.bound,
  diff: invariant.diff,
  symbol: diffSymbol(invariant.diff),
  className: invariantClass(base, invariant, ctx),
  pressed: isPressed(ctx.h.locked, 'inv', invariant.id),
});

const presentCard = (data: FormalModelData, model: Model, layout: WorldLayout | null, ctx: WorldContext): CardView => {
  const { h } = ctx;
  const position = layout?.cards.get(model.id);
  const labelOk = !ctx.labelsOn || labelPasses(model.tags, ctx.labels);
  const invariants = localInvariants(data, model.id);
  const searchOk =
    h.query === '' ||
    modelMatches(model, h.query) ||
    invariants.some((invariant) => ctx.invSearch.get(invariant.id) === true);
  let dim = 1;
  if (ctx.focus.size > 0 && !ctx.focus.has(model.bc)) dim = Math.min(dim, 0.24);
  if (!labelOk) dim = Math.min(dim, 0.15);
  if (h.action !== null && !h.action.touchedModels.has(model.id)) dim = Math.min(dim, 0.32);
  if (h.query !== '' && !searchOk) dim = Math.min(dim, 0.3);
  const shared = model.fields.filter((field) => field.variant === null);
  const sum = modelSum(data.types, model);
  const hasDiff = model.diff !== 'same' || model.fields.some((field) => field.diff !== 'same');
  return {
    id: model.id,
    bc: model.bc,
    name: aggregateNameOf(model, model.id),
    label: model.label,
    signature: model.signature,
    beforeSignature:
      model.before !== null && model.before.signature !== model.signature ? model.before.signature : null,
    diff: model.diff,
    hasDiff,
    symbol: diffSymbol(model.diff),
    className: classNames(
      'qc-card',
      diffClass(model.diff),
      hasDiff ? 'has-diff' : '',
      ctx.labelsOn && labelOk ? 'is-label-hit' : '',
      h.query !== '' && searchOk ? 'is-search-hit' : '',
      h.action?.touchedModels.has(model.id) === true ? 'is-related' : '',
      h.action === null && h.erd?.type === 'model' && h.erd.id === model.id ? 'is-active' : '',
    ),
    style: `width:${WORLD.cardW}px;left:${position?.x ?? 0}px;top:${position?.y ?? 0}px;opacity:${dim};${labelOk ? '' : 'pointer-events:none;'}`,
    pressed: isPressed(h.locked, 'model', model.id),
    head: ctx.marks.get(model.id)?.kind ?? null,
    variants: model.variants,
    unchanged: h.action !== null && !h.action.touchedModels.has(model.id),
    fields: shared.map((field) => presentField(data, model, field, ctx)),
    variantFields: (model.variants ?? []).map((name) => ({
      name,
      fields: model.fields
        .filter((field) => field.variant === name)
        .map((field) => presentField(data, model, field, ctx)),
    })),
    sum: sum === null ? null : presentSum(data.types, sum, new Set(shared.map((field) => field.name))),
    invariants: invariants.map((invariant) => presentInvariant(invariant, 'qc-inv', ctx)),
  };
};

const presentCross = (data: FormalModelData, invariant: Invariant, ctx: WorldContext): CrossView => {
  const refs = refModels(invariant);
  const bcs = new Set(refs.map((ref) => data.models.find((model) => model.id === ref)?.bc).filter(Boolean));
  let dim = ctx.focus.size === 0 || [...bcs].some((bc) => ctx.focus.has(bc ?? '')) ? 1 : 0.24;
  if (ctx.labelsOn && !labelPasses(invariant.tags, ctx.labels)) dim = Math.min(dim, 0.15);
  if (ctx.h.query !== '' && ctx.invSearch.get(invariant.id) === false) dim = Math.min(dim, 0.3);
  return { ...presentInvariant(invariant, 'qc-cross-card', ctx), style: `opacity:${dim}`, refs };
};

/** The Model pane: the BC frames, the cards at their laid-out places, and the cross-model band. */
export const presentWorld = (data: FormalModelData, layout: WorldLayout | null, h: Highlight): WorldView => {
  const { bcFocus, labels } = splitTagState(h.tagFilter);
  const focus = new Set(bcFocus);
  const erdInv = h.erd?.type === 'inv' ? data.invariants.find((invariant) => invariant.id === h.erd?.id) : undefined;
  const ctx: WorldContext = {
    h,
    labels,
    labelsOn: labels.active.length > 0,
    focus,
    marks: h.action === null ? new Map<string, AnchorMark>() : anchorMarks(h.action.action),
    invHit: new Set(h.action?.affectedInvariants.map((invariant) => invariant.id) ?? []),
    invSearch: new Map(data.invariants.map((inv) => [inv.id, h.query === '' || invariantMatches(inv, h.query)])),
    invRefs: new Set(erdInv?.refs ?? []),
  };
  return {
    frames: data.bcs.map((bc) => {
      const rect = layout?.frames.get(bc.id);
      return {
        id: bc.id,
        label: bc.label,
        diff: bc.diff,
        symbol: diffSymbol(bc.diff),
        className: classNames('qc-bc', diffClass(bc.diff)),
        style:
          rect === undefined
            ? 'left:0;top:0;width:0;height:0'
            : `left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px;opacity:${focus.size > 0 && !focus.has(bc.id) ? '0.24' : '1'}`,
      };
    }),
    cards: data.models.map((model) => presentCard(data, model, layout, ctx)),
    bandStyle: `left:${WORLD.x0}px;top:${layout?.band.y ?? 0}px;width:${worldWidth(data.bcs.length) - WORLD.x0 * 2}px`,
    cross: crossInvariants(data).map((invariant) => presentCross(data, invariant, ctx)),
  };
};

/* ------------------------------------------------------------- the drawer */

/** The drawer's view state: what the reader searched, filtered, locked, hovered and opened. */
export type ActionListState = {
  readonly query: string;
  readonly tagFilter: TagState;
  readonly locked: string | null;
  readonly hovered: string | null;
  /** The canvas element locked or hovered. */
  readonly erd: Erd | null;
};

export type AccessChipView = {
  readonly kind: AccessKind;
  readonly bc: string;
  readonly label: string;
  readonly name: string;
  readonly title: string;
  readonly focused: boolean;
};

export type ActionView = {
  readonly id: string;
  readonly name: string;
  readonly params: readonly string[];
  readonly kind: string;
  readonly summary: string;
  readonly diff: DiffStatus;
  readonly symbol: string;
  readonly className: string;
  readonly locked: boolean;
  readonly hidden: boolean;
  readonly chips: readonly AccessChipView[];
};

/**
 * Each action's row. A canvas pick marks the actions that touch its models,
 * but only while no action is locked or hovered.
 */
export const presentActions = (
  data: FormalModelData,
  derivedOf: (id: string) => DerivedAction | null,
  state: ActionListState,
): readonly ActionView[] => {
  const { bcFocus, labels } = splitTagState(state.tagFilter);
  const focus = new Set(bcFocus);
  const reached = erdModels(data, state.locked === null && state.hovered === null ? state.erd : null);
  const models = new Map(data.models.map((model) => [model.id, model]));
  return data.actions.map((action) => {
    const derived = derivedOf(action.id);
    const locked = state.locked === action.id;
    const touchesFocus = focus.size === 0 || [...(derived?.accessBcs ?? [])].some((bc) => focus.has(bc));
    return {
      id: action.id,
      name: action.name,
      params: actionParams(action),
      kind: action.kind,
      summary: action.summary,
      diff: action.diff,
      symbol: diffSymbol(action.diff),
      className: classNames(
        'qc-action-item',
        diffClass(action.diff),
        focus.size > 0 && !touchesFocus ? 'is-dimmed' : '',
        state.locked === null && state.hovered === action.id ? 'is-active' : '',
        locked ? 'is-locked' : '',
        state.query !== '' && actionMatches(action, state.query) ? 'is-search' : '',
        reached !== null && derived?.access.some((entry) => reached.has(entry.id)) === true ? 'is-erd-hit' : '',
      ),
      locked,
      hidden: !(labels.active.length === 0 || labelPasses(action.tags, labels)),
      chips: (derived?.access ?? []).map((entry) => ({
        kind: entry.kind,
        bc: entry.bc,
        label: accessLabel(entry.kind),
        name: aggregateNameOf(models.get(entry.id), entry.id),
        title: `${accessLabel(entry.kind)} · ${entry.id}`,
        focused: focus.has(entry.bc),
      })),
    };
  });
};

export type StepView = {
  readonly key: string;
  readonly label: string;
  readonly beforeLabel: string | null;
  readonly target: string;
  readonly beforeTarget: string | null;
  readonly expr: string;
  readonly beforeExpr: string | null;
  readonly diff: DiffStatus;
  readonly symbol: string;
};

export type DetailSectionView = {
  readonly label: string;
  readonly tone: 'read' | 'write';
  readonly steps: readonly StepView[];
};

export type ActionDetailView = {
  readonly id: string;
  readonly name: string;
  readonly params: readonly string[];
  readonly kind: string;
  readonly summary: string;
  readonly beforeSummary: string | null;
  readonly diff: DiffStatus;
  readonly symbol: string;
  readonly meta: string;
  readonly sections: readonly DetailSectionView[];
};

const presentSteps = (steps: readonly Step[]): readonly StepView[] =>
  steps.map((step) => {
    const target = anchorOf(step);
    const prevTarget = step.before === null ? null : (step.before.at ?? step.before.field);
    return {
      key: step.key,
      label: step.label,
      beforeLabel: step.before !== null && step.before.label !== step.label ? step.before.label : null,
      target,
      beforeTarget: prevTarget !== null && prevTarget !== target ? prevTarget : null,
      expr: step.expr,
      beforeExpr: step.before !== null && step.before.expr !== step.expr ? step.before.expr : null,
      diff: step.diff,
      symbol: diffSymbol(step.diff),
    };
  });

/** The open action's detail: what it reads and what it writes, and the models it leaves alone. */
export const presentActionDetail = (derived: DerivedAction | null, m: FormalModelMessages): ActionDetailView | null => {
  if (derived === null) return null;
  const { action } = derived;
  return {
    id: action.id,
    name: action.name,
    params: actionParams(action),
    kind: action.kind,
    summary: action.summary,
    beforeSummary: action.before !== null && action.before.summary !== action.summary ? action.before.summary : null,
    diff: action.diff,
    symbol: diffSymbol(action.diff),
    meta: derived.unchangedModels.length > 0 ? m.unchangedList(derived.unchangedModels.join(', ')) : m.allUpdated,
    sections: [
      { label: m.readSection, tone: 'read', steps: presentSteps(action.guards) },
      { label: m.writeSection, tone: 'write', steps: presentSteps(action.writes) },
    ],
  };
};

/* ------------------------------------------------------- the other panes */

export type ToolbarView = {
  /** The pane switch's tabs, empty when there is only one pane. */
  readonly panes: readonly Pane[];
  readonly current: Pane;
  readonly tags: readonly { readonly tag: string; readonly count: number }[];
  readonly tagFilter: TagState;
  readonly search: string | null;
};

/** The control row: the filter and the search only on a drawn Model pane with chrome, the pane switch always. */
export const presentToolbar = (
  data: FormalModelData,
  state: {
    readonly current: Pane;
    readonly ready: boolean;
    readonly chromeless: boolean;
    /** Whether an element is slotted into the Code pane. */
    readonly code: boolean;
    readonly tagFilter: TagState;
    readonly search: string;
  },
): ToolbarView => {
  const panes = panesOf(data, state.code);
  const model = state.current === 'model' && state.ready;
  return {
    panes: panes.length < 2 ? [] : panes,
    current: state.current,
    tags: state.chromeless || !model ? [] : tagOptions(data),
    tagFilter: state.tagFilter,
    search: model && !state.chromeless ? state.search : null,
  };
};

const omitNull = (value: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== null));

/**
 * The JSON child a nested state diagram reads: the shape
 * `dpk-board-state-diagram` parses, without the optional keys left `null`
 * (its schema rejects a `null` there).
 */
export const machineJson = (machine: Machine): string =>
  JSON.stringify({
    states: machine.states.map((state) => omitNull({ ...state })),
    transitions: machine.transitions.map((transition) => omitNull({ ...transition })),
  });

export type MachineView = {
  readonly id: string;
  readonly name: string;
  readonly derive: string | null;
  /** The nested board's own id, or `null` when the outer board has none to prefix it with. */
  readonly nestedId: string | null;
  readonly json: string;
  readonly model: string;
  readonly initial: readonly string[];
  readonly terminal: readonly string[];
  readonly diff: DiffStatus;
  readonly symbol: string;
};

export type StatesView = {
  readonly source: string | null;
  readonly machines: readonly MachineView[];
  readonly stateless: readonly { readonly label: string; readonly signature: string }[];
};
/**
 * The State-diagram pane, or `null` without a machine. Each nested board's id
 * is the outer provider plus the machine, so the two never collide.
 */
export const presentStates = (
  data: FormalModelData,
  provider: string | null,
  json: ReadonlyMap<string, string>,
): StatesView | null => {
  if (data.machines.length === 0) return null;
  return {
    source: data.source,
    machines: data.machines.map((machine) => ({
      id: machine.id,
      name: machine.name,
      derive: machine.derive,
      nestedId: provider === null ? null : `${provider}__${machine.id}`,
      json: json.get(machine.id) ?? '',
      model: machine.model,
      diff: machine.diff,
      symbol: diffSymbol(machine.diff),
      ...machineMeta(machine),
    })),
    stateless: statelessModels(data).map((model) => ({ label: model.label, signature: model.signature })),
  };
};
