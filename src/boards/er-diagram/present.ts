import type { Box } from '../../lib/layout/box';
import type { LayoutPoint } from '../../lib/layout/layered';
import type { ErDetailView } from './components/detail';
import type { RelationLabelPlan } from './labels';
import type { ErDiagramMessages } from './messages';

import { classNames, tagStateMatches, type ElementState, type TagState } from '../base/model';
import {
  BC_TAG_PREFIX,
  cardinalityText,
  constraintText,
  fieldRelations,
  type ErCardinality,
  type ErData,
  type ErField,
  type ErFieldDiff,
  type ErRelation,
  type ErStatus,
  type ErTableDiff,
} from './model';
import { CIRCLE_RADIUS, endGlyph, type ErEnd, type ErEndGlyph } from './notation';

export type ColumnEditor =
  | {
      readonly kind: 'add';
      readonly table: string;
      readonly name: string;
      readonly type: string;
      readonly nullable: boolean;
      readonly description: string;
      readonly failed: boolean;
    }
  | {
      readonly kind: 'edit';
      readonly table: string;
      readonly field: string;
      readonly type: string;
      readonly nullable: boolean;
      readonly description: string;
      readonly failed: boolean;
    };

export const fieldDetail = (field: ErField, m: ErDiagramMessages, withKeys = false): string =>
  [
    [field.type, field.ref === null ? null : `→ ${field.ref}`].filter(Boolean).join(' '),
    withKeys && field.keys.length > 0 ? field.keys.join('+') : null,
    field.cardinality,
    field.label === null ? null : `“${field.label}”`,
    field.nullable ? m.nullable : null,
  ]
    .filter(Boolean)
    .join(' · ');

export type FieldChange = {
  readonly attribute: 'type' | 'keys' | 'ref' | 'nullable' | 'cardinality' | 'label';
  readonly before: string;
  readonly after: string;
};

const NONE = '—';

/** Attribute by attribute, in reading order. */
export const fieldChanges = (field: ErFieldDiff, m: ErDiagramMessages): readonly FieldChange[] => {
  const previous = field.before;
  if (previous === null) return [];
  const sides: readonly [FieldChange['attribute'], (column: ErField) => string][] = [
    ['type', (column) => column.type],
    ['keys', (column) => (column.keys.length === 0 ? NONE : column.keys.join('+'))],
    ['ref', (column) => column.ref ?? NONE],
    ['nullable', (column) => (column.nullable ? m.nullable : m.notNull)],
    ['cardinality', (column) => column.cardinality ?? NONE],
    ['label', (column) => (column.label === null ? NONE : `“${column.label}”`)],
  ];
  return sides.flatMap(([attribute, text]) =>
    text(previous) === text(field) ? [] : [{ attribute, before: text(previous), after: text(field) }],
  );
};

/** Closed with Escape: what was typed, and the editor it was opened as. */
export type ParkedEditor = { readonly draft: ColumnEditor; readonly base: ColumnEditor };

/**
 * The parked draft only while the column still reads as it did when the draft
 * was started, so a stale value is never offered for saving back.
 */
export const resumeEditor = (parked: ParkedEditor | undefined, fresh: ColumnEditor): ColumnEditor =>
  parked !== undefined && JSON.stringify(parked.base) === JSON.stringify(fresh) ? parked.draft : fresh;

export const typeSuggestions = (data: ErData): readonly string[] =>
  [...new Set(data.nodes.flatMap((table) => table.fields.map((field) => field.type)))].sort();

export type TypeOption =
  | { readonly kind: 'schema'; readonly type: string }
  | { readonly kind: 'new'; readonly type: string };

export type TypeMenu = {
  readonly options: readonly TypeOption[];
  /** The option Enter takes; -1 when there is none. */
  readonly active: number;
};

/**
 * While the input is empty or names a type already, every type is offered.
 * Otherwise those containing what was typed, those starting with it first, then
 * what was typed itself as a new type. `moved` is where the arrow keys took the
 * highlight, wrapping around the ends; `null` keeps the default.
 */
export const typeMenu = (types: readonly string[], typed: string, moved: number | null): TypeMenu => {
  const query = typed.trim();
  const lower = query.toLowerCase();
  const named = types.findIndex((type) => type.toLowerCase() === lower);
  const options: readonly TypeOption[] =
    lower === '' || named !== -1
      ? types.map((type) => ({ kind: 'schema', type }))
      : [
          ...types.filter((type) => type.toLowerCase().startsWith(lower)),
          ...types.filter((type) => !type.toLowerCase().startsWith(lower) && type.toLowerCase().includes(lower)),
        ]
          .map((type): TypeOption => ({ kind: 'schema', type }))
          .concat({ kind: 'new', type: query });
  if (options.length === 0) return { options, active: -1 };
  const active = moved ?? Math.max(0, named);
  return { options, active: ((active % options.length) + options.length) % options.length };
};

export type EditorVerdict = {
  readonly ready: boolean;
  readonly issue: 'name-taken' | null;
};

export const editorVerdict = (editor: ColumnEditor, table: ErTableDiff): EditorVerdict => {
  const type = editor.type.trim();
  if (editor.kind === 'add') {
    const name = editor.name.trim();
    if (table.fields.some((field) => field.id === name)) return { ready: false, issue: 'name-taken' };
    return { ready: name !== '' && type !== '', issue: null };
  }
  const field = table.fields.find((item) => item.id === editor.field);
  // A relation column's definition follows its relation: no field to save, only Delete.
  if (field !== undefined && field.ref !== null) return { ready: false, issue: null };
  const description = editor.description.trim();
  const changed =
    field === undefined ||
    type !== field.type ||
    editor.nullable !== field.nullable ||
    description !== (field.description ?? '');
  return { ready: type !== '' && changed, issue: null };
};

/** Its strongest role, else whether it may be NULL. */
export type ColumnIcon = 'primary' | 'foreign' | 'not-null' | 'nullable';

export const columnIcon = (field: ErField): ColumnIcon => {
  if (field.keys.includes('PK')) return 'primary';
  if (field.keys.includes('FK') || field.ref !== null) return 'foreign';
  return field.nullable ? 'nullable' : 'not-null';
};

export type ErFocus =
  | { readonly kind: 'table'; readonly id: string }
  | { readonly kind: 'column'; readonly table: string; readonly field: string }
  | { readonly kind: 'relation'; readonly id: string };

/** Columns are `table.field`. */
export type ErHighlight = {
  readonly tables: ReadonlySet<string>;
  readonly edges: ReadonlySet<string>;
  readonly columns: ReadonlySet<string>;
};

const touches = (edge: ErRelation, focus: ErFocus): boolean => {
  if (focus.kind === 'relation') return edge.id === focus.id;
  if (focus.kind === 'table') return edge.from === focus.id || edge.to === focus.id;
  return (
    (edge.from === focus.table && edge.sourceField === focus.field) ||
    (edge.to === focus.table && edge.targetField === focus.field)
  );
};

/**
 * The relations a focus reaches, the tables at both ends and the two columns each
 * joins. A column reaches only the relations its key carries; one that joins
 * nothing stands for its whole table.
 */
export const highlightOf = (edges: readonly ErRelation[], focus: readonly ErFocus[]): ErHighlight => {
  const effective = focus.map((item): ErFocus =>
    item.kind === 'column' && !edges.some((edge) => touches(edge, item)) ? { kind: 'table', id: item.table } : item,
  );
  const tables = new Set(
    effective.flatMap((item) => (item.kind === 'relation' ? [] : [item.kind === 'table' ? item.id : item.table])),
  );
  const lit = new Set<string>();
  const columns = new Set<string>();
  for (const edge of edges) {
    if (!effective.some((item) => touches(edge, item))) continue;
    lit.add(edge.id);
    tables.add(edge.from).add(edge.to);
    columns.add(`${edge.from}.${edge.sourceField}`).add(`${edge.to}.${edge.targetField}`);
  }
  return { tables, edges: lit, columns };
};

/** A relation out of scope still appears while a focus lights it. */
export type RelationScope = 'all' | 'bounded-context' | 'aggregate';

/** The Bounded Context or aggregate a table sits in, as the scope that names it reads it. */
const groupOf = (
  scope: Exclude<RelationScope, 'all'>,
  table: { readonly boundedContext: string | null; readonly aggregate: string | null },
): string | null => (scope === 'bounded-context' ? table.boundedContext : table.aggregate);

/**
 * Lines that leave a frame run long and across the others, so they stay undrawn
 * until a focus lights them. A scope that names frames leaves nothing when the
 * diagram draws none of them: a schema that declares no Bounded Context (or no
 * aggregate) has no line leaving one, so every line stays.
 */
export const concealedRelations = (
  scope: RelationScope,
  tables: readonly {
    readonly id: string;
    readonly boundedContext: string | null;
    readonly aggregate: string | null;
  }[],
  edges: readonly ErRelation[],
): ReadonlySet<string> => {
  if (scope === 'all') return new Set();
  if (!tables.some((table) => groupOf(scope, table) !== null)) return new Set();
  const byId = new Map(tables.map((table) => [table.id, table] as const));
  const leaves = (edge: ErRelation): boolean => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (scope === 'bounded-context') return from?.boundedContext !== to?.boundedContext;
    // A table in no aggregate is its own side, but a self-reference never leaves.
    const aggregate = from?.aggregate ?? null;
    return edge.from !== edge.to && (aggregate === null || aggregate !== to?.aggregate);
  };
  return new Set(edges.filter(leaves).map((edge) => edge.id));
};

export const cardinalityValue = (cardinality: ErCardinality): string => `${cardinality.parent}:${cardinality.child}`;

export type CardinalityEditor = {
  readonly edge: string;
  readonly cardinality: string;
  readonly failed: boolean;
};

export type AggregateGroup = { readonly aggregate: string; readonly box: Box; readonly tables: readonly string[] };

/** Also sizes the layout's `groupSpacing`, so a dragged frame has room to breathe. */
export const GROUP_PADDING = 18;
/**
 * Extra room above the tables, for the aggregate's own label. On top of
 * `GROUP_PADDING` it must fit inside the layout's `groupSpacing`, or two
 * adjacent frames overlap even though their tables never do.
 */
export const GROUP_LABEL_SPACE = 22;

export type BoundedContextGroup = {
  readonly boundedContext: string;
  readonly box: Box;
  readonly tables: readonly string[];
};

/**
 * Also sizes the layout's `superGroupSpacing`. Wider than `GROUP_PADDING`: a BC
 * frame must clear the aggregate frames nested inside it.
 */
export const BC_PADDING = 30;
/**
 * Extra room above the tables, for the Bounded Context's own label. Sized so the
 * BC label clears the first nested aggregate's own label, not just its tables:
 * the gap between their baselines must cover the BC label's worst-case footprint
 * (bounded by `.er-bc-label`'s counter-scale cap in styles.ts).
 */
export const BC_LABEL_SPACE = 46;
/**
 * Kept apart from `BC_PADDING`/`BC_LABEL_SPACE` so it can be tuned on its own.
 * Split by axis because a frame's label space is reserved on its top edge only:
 * side by side two frames land far apart, stacked only a little. Also sizes the
 * layout's `superGroupRowGap`/`superGroupColumnGap`, a post-process that runs
 * after the crossing-minimising search, so widening never perturbs it.
 */
export const BC_GAP_ROW = 160;
export const BC_GAP_COLUMN = 120;

/** Shared by every grouping (aggregate, Bounded Context, …). */
const paddedBox = (boxes: readonly Box[], padding: number, labelSpace: number): Box => {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return {
    x: left - padding,
    y: top - padding - labelSpace,
    width: right - left + padding * 2,
    height: bottom - top + padding * 2 + labelSpace,
  };
};

const groupsOf = <T extends { readonly id: string; readonly box: Box | null }>(
  tables: readonly T[],
  keyOf: (table: T) => string | null,
  padding: number,
  labelSpace: number,
): readonly { readonly key: string; readonly box: Box; readonly tables: readonly string[] }[] => {
  const byKey = new Map<string, { readonly id: string; readonly box: Box }[]>();
  for (const table of tables) {
    const key = keyOf(table);
    if (key === null || table.box === null) continue;
    byKey.set(key, [...(byKey.get(key) ?? []), { id: table.id, box: table.box }]);
  }
  return [...byKey].map(([key, members]) => ({
    key,
    tables: members.map((member) => member.id),
    box: paddedBox(
      members.map((member) => member.box),
      padding,
      labelSpace,
    ),
  }));
};

/**
 * Purely visual, never a filter. A table without an aggregate, or one not yet
 * measured, takes part in no group.
 */
export const aggregateGroups = (
  tables: readonly { readonly id: string; readonly aggregate: string | null; readonly box: Box | null }[],
): readonly AggregateGroup[] =>
  groupsOf(tables, (table) => table.aggregate, GROUP_PADDING, GROUP_LABEL_SPACE).map((group) => ({
    aggregate: group.key,
    box: group.box,
    tables: group.tables,
  }));

/**
 * Padded more generously than an aggregate's; purely visual, never a filter. A
 * table outside any Bounded Context, or one not yet measured, takes part in no
 * group.
 */
export const boundedContextGroups = (
  tables: readonly { readonly id: string; readonly boundedContext: string | null; readonly box: Box | null }[],
): readonly BoundedContextGroup[] =>
  groupsOf(tables, (table) => table.boundedContext, BC_PADDING, BC_LABEL_SPACE).map((group) => ({
    boundedContext: group.key,
    box: group.box,
    tables: group.tables,
  }));

const SYMBOLS = { same: '', added: '+', removed: '−', changed: '~' } as const;

export const statusSymbol = (status: ErStatus): string => SYMBOLS[status];

const extraKeys = (field: ErFieldDiff, icon: ColumnIcon): readonly string[] =>
  field.keys.filter((key) => !(icon === 'primary' && key === 'PK') && !(icon === 'foreign' && key === 'FK'));

export type ErDeltaView = {
  readonly attribute: string;
  readonly label: string;
  readonly before: string;
  readonly after: string;
};

export type ErFieldView = {
  readonly id: string;
  readonly className: string;
  /** Preformatted badge text; `null` when the field has no questions. */
  readonly grillQuestions: string | null;
  readonly title: string;
  readonly symbol: string;
  readonly icon: ColumnIcon;
  readonly keys: readonly string[];
  readonly typeBefore: string | null;
  readonly type: string;
  readonly editable: boolean;
  readonly iconLabel: string;
  readonly editLabel: string;
  readonly description: string | null;
  readonly deltas: readonly ErDeltaView[];
};

export type ErTableView = {
  readonly id: string;
  readonly name: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly className: string;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly selected: boolean;
  readonly status: ErStatus;
  readonly statusSymbol: string;
  readonly statusLabel: string;
  readonly pattern: string | null;
  readonly patternLabel: string | null;
  readonly fields: readonly ErFieldView[];
  readonly constraints: readonly string[];
  readonly constraintsLabel: string;
  readonly changesLabel: string;
  readonly addLabel: string;
  readonly addable: boolean;
  readonly adding: boolean;
};

export type ErFrameView = {
  readonly key: string;
  readonly kind: 'bounded-context' | 'aggregate';
  readonly label: string;
  readonly className: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly tables: readonly string[];
};

export type ErEndView = {
  readonly side: ErEnd;
  readonly status: ErStatus;
  readonly multiplicity: string;
  readonly previous: string | null;
  readonly segments: readonly (readonly [LayoutPoint, LayoutPoint])[];
  readonly circle: LayoutPoint | null;
  readonly radius: number;
  readonly labelX: number;
  readonly labelY: number;
  readonly anchor: string;
};

export type ErRelationLabelView = {
  readonly status: ErStatus;
  readonly current: string | null;
  readonly previous: string | null;
  readonly anchor: string;
  readonly x: number;
  readonly y: number;
};

export type ErRelationView = {
  readonly id: string;
  readonly className: string;
  readonly target: string;
  readonly title: string;
  readonly ariaLabel: string;
  readonly d: string;
  readonly ends: readonly ErEndView[];
  readonly label: ErRelationLabelView | null;
};

export type ErCanvasView = {
  readonly width: number;
  readonly height: number;
  readonly frames: readonly ErFrameView[];
  readonly relations: readonly ErRelationView[];
  readonly tables: readonly ErTableView[];
};

export type ErCanvasSource = {
  readonly data: ErData;
  readonly m: ErDiagramMessages;
  readonly highlight: ErHighlight;
  readonly bcFilter: TagState | null;
  readonly concealed: ReadonlySet<string>;
  readonly groupByBoundedContext: boolean;
  readonly groupByAggregate: boolean;
  readonly placed: (id: string) => Box | undefined;
  readonly routes: ReadonlyMap<string, readonly LayoutPoint[]>;
  readonly paths: ReadonlyMap<string, string>;
  readonly labels: ReadonlyMap<string, RelationLabelPlan>;
  readonly isDraggingTable: (id: string) => boolean;
  readonly isDraggingGroup: (key: string) => boolean;
  readonly nodeState: (id: string) => ElementState;
  readonly edgeState: (id: string) => ElementState;
  readonly query: string;
  readonly editor: ColumnEditor | null;
  readonly recordable: boolean;
  readonly width: number;
  readonly height: number;
  readonly commentRef: (kind: string, id: string) => string;
  /** Already trimmed by the board base; `null` draws no badge. */
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
};

const elementClass = (state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string =>
  classNames(...extra, state.selected && 'is-selected', state.related && 'is-related', state.dimmed && 'is-dimmed');

const presentField = (
  table: ErTableDiff,
  field: ErFieldDiff,
  source: ErCanvasSource,
  editing: boolean,
): ErFieldView => {
  const { m } = source;
  const icon = columnIcon(field);
  const changes = fieldChanges(field, m);
  const typeChange = changes.find((change) => change.attribute === 'type');
  const deltas = changes.filter((change) => change.attribute !== 'type');
  return {
    id: field.id,
    className: classNames(
      'er-field',
      `is-${field.status}`,
      source.query !== '' && field.id.toLowerCase().includes(source.query) && 'is-match',
      source.highlight.columns.has(`${table.id}.${field.id}`) && 'is-lit',
      editing && 'is-editing',
    ),
    grillQuestions: source.questionsOf(field),
    title: [m.statusLabel(field.status), field.id, fieldDetail(field, m, true)].join(' / '),
    symbol: statusSymbol(field.status),
    icon,
    keys: extraKeys(field, icon),
    typeBefore: typeChange?.before ?? null,
    type: field.type,
    // Save stays disabled for a column that carries a ref (see editorVerdict), but Delete is always offered.
    editable: source.recordable && field.status !== 'removed',
    iconLabel: m.columnRole(icon),
    editLabel: m.editFieldButton(field.id),
    description: field.description,
    deltas: deltas.map((change) => ({
      attribute: change.attribute,
      label: m.attributeLabel(change.attribute),
      before: change.before,
      after: change.after,
    })),
  };
};

const presentTable = (table: ErTableDiff, source: ErCanvasSource): ErTableView | null => {
  const placed = source.placed(table.id);
  if (placed === undefined) return null;
  const { m } = source;
  const state = source.nodeState(table.id);
  const bcFilter = source.bcFilter;
  const bcDimmed = bcFilter !== null && !tagStateMatches(table.tags, bcFilter);
  const editor = source.editor;
  const editing = editor !== null && editor.table === table.id && editor.kind === 'edit' ? editor.field : null;
  return {
    id: table.id,
    name: table.name,
    left: placed.x,
    top: placed.y,
    width: table.width,
    className: elementClass(
      { ...state, dimmed: false },
      'd-node',
      'er-table',
      `is-${table.status}`,
      source.highlight.tables.has(table.id) && 'is-lit',
      table.fields.some((field) => field.status !== 'same') && 'has-diff',
      source.isDraggingTable(table.id) && 'is-dragging',
      bcDimmed && 'is-bc-dimmed',
    ),
    grillQuestions: source.questionsOf(table),
    target: source.commentRef('node', table.id),
    selected: state.selected,
    status: table.status,
    statusSymbol: statusSymbol(table.status),
    statusLabel: m.statusLabel(table.status),
    pattern: table.pattern,
    patternLabel: table.pattern === null ? null : m.patternLabel(table.pattern),
    fields: table.fields.map((field) => presentField(table, field, source, editing === field.id)),
    constraints: table.constraints.map(constraintText),
    constraintsLabel: m.tableConstraintsLabel,
    changesLabel: m.changesLabel,
    addLabel: m.addFieldButton,
    addable: source.recordable && table.status !== 'removed',
    adding: editor !== null && editor.kind === 'add' && editor.table === table.id,
  };
};

const presentEnd = (
  relation: ErRelation,
  side: ErEnd,
  points: readonly LayoutPoint[],
  plan: RelationLabelPlan | undefined,
): ErEndView => {
  const previous = relation.before;
  const multiplicity = side === 'start' ? relation.cardinality.parent : relation.cardinality.child;
  const was = previous && (side === 'start' ? previous.cardinality.parent : previous.cardinality.child);
  const glyph: ErEndGlyph = endGlyph(points, side, multiplicity);
  const placed = plan?.[side];
  return {
    side,
    status: relation.status,
    multiplicity,
    previous: was ?? null,
    segments: glyph.segments,
    circle: glyph.circle,
    radius: CIRCLE_RADIUS,
    labelX: placed?.x ?? glyph.label.x,
    labelY: placed?.y ?? glyph.label.y,
    anchor: placed?.anchor ?? glyph.label.anchor,
  };
};

const presentRelation = (
  relation: ErRelation,
  source: ErCanvasSource,
  dimmedTables: ReadonlySet<string>,
): ErRelationView => {
  const { m, highlight } = source;
  const points = source.routes.get(relation.id) ?? [];
  const lit = highlight.edges.has(relation.id);
  const state = source.edgeState(relation.id);
  const meaning = [cardinalityText(relation.cardinality), relation.label].filter(Boolean).join(' · ');
  const before =
    relation.before === null
      ? null
      : [cardinalityText(relation.before.cardinality), relation.before.label].filter(Boolean).join(' · ');
  const plan = source.labels.get(relation.id);
  const ends =
    points.length === 0 ? [] : [presentEnd(relation, 'start', points, plan), presentEnd(relation, 'end', points, plan)];
  const finish = ends[1];
  const labelText = relation.label ?? relation.before?.label ?? null;
  return {
    id: relation.id,
    className: elementClass(
      { ...state, dimmed: false },
      'd-edge',
      'er-edge',
      `is-${relation.status}`,
      lit && 'is-lit',
      (lit || state.selected) && 'is-flowing',
      highlight.edges.size > 0 && !lit && 'is-faded',
      (dimmedTables.has(relation.from) || dimmedTables.has(relation.to)) && 'is-bc-dimmed',
      source.concealed.has(relation.id) && !lit && 'is-concealed',
    ),
    target: source.commentRef('edge', relation.id),
    title: [
      `${relation.from}.${relation.sourceField} → ${relation.to}.${relation.targetField}`,
      meaning,
      before === null ? null : `(${m.was(before)})`,
    ]
      .filter(Boolean)
      .join(' · '),
    ariaLabel: m.edgeLabel(relation.from, relation.to, meaning),
    d: source.paths.get(relation.id) ?? '',
    ends,
    label:
      labelText === null
        ? null
        : {
            status: relation.status,
            current: relation.label,
            previous: relation.before?.label ?? null,
            anchor: plan?.relation?.anchor ?? finish?.anchor ?? 'start',
            x: plan?.relation?.x ?? finish?.labelX ?? 0,
            y: plan?.relation?.y ?? finish?.labelY ?? 0,
          },
  };
};

const presentFrames = (source: ErCanvasSource): readonly ErFrameView[] => {
  const groups = source.data.nodes.map((table) => ({
    id: table.id,
    boundedContext: table.boundedContext,
    aggregate: table.aggregate,
    box: source.placed(table.id) ?? null,
  }));
  const boundedContexts = source.groupByBoundedContext
    ? boundedContextGroups(groups).map((group): ErFrameView => ({
        key: `bounded-context:${group.boundedContext}`,
        kind: 'bounded-context',
        label: group.boundedContext,
        className: classNames(
          'er-bc',
          source.bcFilter !== null &&
            !tagStateMatches([`${BC_TAG_PREFIX}${group.boundedContext}`], source.bcFilter) &&
            'is-bc-dimmed',
        ),
        left: group.box.x,
        top: group.box.y,
        width: group.box.width,
        height: group.box.height,
        tables: group.tables,
      }))
    : [];
  const aggregates = source.groupByAggregate
    ? aggregateGroups(groups).map((group): ErFrameView => ({
        key: `aggregate:${group.aggregate}`,
        kind: 'aggregate',
        label: group.aggregate,
        className: classNames('er-aggregate', source.isDraggingGroup(group.aggregate) && 'is-dragging'),
        left: group.box.x,
        top: group.box.y,
        width: group.box.width,
        height: group.box.height,
        tables: group.tables,
      }))
    : [];
  return [...boundedContexts, ...aggregates];
};

/** Tables outside the chosen BC (and every relation touching one) dim instead of disappearing. */
const dimmedTables = (source: ErCanvasSource): ReadonlySet<string> => {
  const bcFilter = source.bcFilter;
  if (bcFilter === null) return new Set();
  return new Set(source.data.nodes.filter((table) => !tagStateMatches(table.tags, bcFilter)).map((table) => table.id));
};

export const presentCanvas = (source: ErCanvasSource): ErCanvasView => {
  const dimmed = dimmedTables(source);
  // Keyed, so a relation moved on top keeps its own element and the pointer stays on the line it entered.
  const ordered = [...source.data.edges].sort(
    (a, b) => Number(source.highlight.edges.has(a.id)) - Number(source.highlight.edges.has(b.id)),
  );
  return {
    width: source.width,
    height: source.height,
    frames: presentFrames(source),
    relations: ordered.map((relation) => presentRelation(relation, source, dimmed)),
    tables: source.data.nodes.flatMap((table) => {
      const view = presentTable(table, source);
      return view === null ? [] : [view];
    }),
  };
};

export type ErScopeOption = {
  readonly value: RelationScope;
  readonly label: string;
  readonly pressed: boolean;
};

export type ErToggleOption = {
  readonly label: string;
  readonly pressed: boolean;
};

export type ErControlsView = {
  readonly scopeLabel: string;
  readonly scopes: readonly ErScopeOption[];
  readonly groupingLabel: string;
  readonly groupings: readonly ErToggleOption[];
};

export const presentControls = (
  m: ErDiagramMessages,
  state: {
    readonly relationScope: RelationScope;
    readonly groupByBoundedContext: boolean;
    readonly groupByAggregate: boolean;
  },
): ErControlsView => ({
  scopeLabel: m.relationScopeLabel,
  scopes: [
    { value: 'all', label: m.relationScopeAll, pressed: state.relationScope === 'all' },
    {
      value: 'bounded-context',
      label: m.relationScopeBoundedContext,
      pressed: state.relationScope === 'bounded-context',
    },
    { value: 'aggregate', label: m.relationScopeAggregate, pressed: state.relationScope === 'aggregate' },
  ],
  groupingLabel: m.groupingLabel,
  groupings: [
    { label: m.boundedContextLabel, pressed: state.groupByBoundedContext },
    { label: m.aggregateLabel, pressed: state.groupByAggregate },
  ],
});

export type ErDetailSpec = {
  readonly key: string;
  readonly kind: string;
  readonly title: string;
  readonly view: ErDetailView;
  readonly comment: string;
};

/** One form per new column of a table, and per existing column. */
export const editorKey = (editor: ColumnEditor): string =>
  editor.kind === 'add' ? `add:${editor.table}` : `edit:${editor.table}:${editor.field}`;

export const presentRelationDetail = (input: {
  readonly relation: ErRelation;
  readonly cardinality: CardinalityEditor | null;
  readonly recordable: boolean;
  readonly m: ErDiagramMessages;
  readonly comment: string;
}): ErDetailSpec => {
  const { relation, m } = input;
  const cardinality = input.cardinality?.edge === relation.id ? input.cardinality : null;
  return {
    key: `edge:${relation.id}`,
    kind: m.edge,
    title: `${relation.from} → ${relation.to}`,
    view: {
      kind: 'relation',
      relation,
      cardinality: input.recordable ? (cardinality ?? freshCardinality(relation)) : null,
    },
    comment: input.comment,
  };
};

const freshCardinality = (relation: ErRelation): CardinalityEditor => ({
  edge: relation.id,
  cardinality: cardinalityValue(relation.cardinality),
  failed: false,
});

/** A table's detail turns into a column's form while one is open. */
export const presentTableDetail = (input: {
  readonly table: ErTableDiff;
  readonly items: ErData;
  readonly recordable: boolean;
  readonly returnTo: string | null;
  readonly editor: ColumnEditor | null;
  readonly m: ErDiagramMessages;
  readonly comment: string;
}): ErDetailSpec => {
  const { table, items, m, editor } = input;
  if (editor !== null && editor.table === table.id) {
    const field = editor.kind === 'edit' ? table.fields.find((item) => item.id === editor.field) : undefined;
    // A column that carries relations takes them down with it (see fieldRelations).
    const deletable = field !== undefined && input.recordable && field.status !== 'removed';
    return {
      key: editorKey(editor),
      kind: editor.kind === 'add' ? m.addFieldTitle : m.editFieldTitle,
      title: editor.kind === 'add' ? table.id : `${table.id}.${editor.field}`,
      view: {
        kind: 'column',
        table,
        editor,
        types: typeSuggestions(items),
        deleteRelations: deletable ? fieldRelations(items, table.id, field.id).length : null,
      },
      comment: input.comment,
    };
  }
  return {
    key: `table:${table.id}`,
    kind: m.node,
    title: table.id,
    view: { kind: 'table', table, recordable: input.recordable, returnTo: input.returnTo },
    comment: input.comment,
  };
};
