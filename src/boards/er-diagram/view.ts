import type { LayoutPoint } from '../../lib/layout/layered';
import type { ErDiagramMessages } from './messages';
import type { ErCardinality, ErData, ErField, ErFieldDiff, ErRelation, ErTableDiff } from './model';

import {
  crossingsAgainst,
  horizontalBlocked,
  parallelOverlapAgainst,
  routeAroundObstacles,
  verticalBlocked,
  type RouteSegment,
} from '../../lib/layout/orthogonal-router';
import { roundedSteps, stepsData, type PathStep } from '../../lib/layout/path-steps';
import { nudgeParallelRoutes, type NudgeInput } from '../../lib/layout/route-nudge';
import { END_GLYPH_REACH } from './notation';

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

/**
 * Lines that leave a frame run long and across the others, so they stay undrawn
 * until a focus lights them. By Bounded Context, the tables outside every one
 * share a side, so a schema that declares none conceals nothing.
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
  const byId = new Map(tables.map((table) => [table.id, table] as const));
  const leaves = (edge: ErRelation): boolean => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    switch (scope) {
      case 'all':
        return false;
      case 'bounded-context':
        return from?.boundedContext !== to?.boundedContext;
      case 'aggregate': {
        const aggregate = from?.aggregate ?? null;
        return edge.from !== edge.to && (aggregate === null || aggregate !== to?.aggregate);
      }
    }
  };
  return new Set(edges.filter(leaves).map((edge) => edge.id));
};

export type ErBox = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

export const cardinalityValue = (cardinality: ErCardinality): string => `${cardinality.parent}:${cardinality.child}`;

export type CardinalityEditor = {
  readonly edge: string;
  readonly cardinality: string;
  readonly failed: boolean;
};

export type AggregateGroup = { readonly aggregate: string; readonly box: ErBox; readonly tables: readonly string[] };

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
  readonly box: ErBox;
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
const paddedBox = (boxes: readonly ErBox[], padding: number, labelSpace: number): ErBox => {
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

const groupsOf = <T extends { readonly id: string; readonly box: ErBox | null }>(
  tables: readonly T[],
  keyOf: (table: T) => string | null,
  padding: number,
  labelSpace: number,
): readonly { readonly key: string; readonly box: ErBox; readonly tables: readonly string[] }[] => {
  const byKey = new Map<string, { readonly id: string; readonly box: ErBox }[]>();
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
  tables: readonly { readonly id: string; readonly aggregate: string | null; readonly box: ErBox | null }[],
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
  tables: readonly { readonly id: string; readonly boundedContext: string | null; readonly box: ErBox | null }[],
): readonly BoundedContextGroup[] =>
  groupsOf(tables, (table) => table.boundedContext, BC_PADDING, BC_LABEL_SPACE).map((group) => ({
    boundedContext: group.key,
    box: group.box,
    tables: group.tables,
  }));

/**
 * Chosen from where the other table actually is: one fixed pair of edges would
 * force every other direction into a detour around the card.
 */
type RouteSide = 'left' | 'right' | 'top' | 'bottom';

const centreOf = (box: ErBox): LayoutPoint => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

const clampPort = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** The dominant axis first, so a mostly horizontal relation leaves sideways. */
const facingSide = (from: ErBox, to: ErBox): RouteSide => {
  const a = centreOf(from);
  const b = centreOf(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
};

/** Kept this far from a card corner, so the glyph never spills off the edge. */
const PORT_INSET = 12;

/**
 * On left/right the anchor's own y (the FK column's row) is preserved; on
 * top/bottom the same row fraction picks an x, so two relations leaving
 * different columns still separate.
 */
const portOnSide = (box: ErBox, side: RouteSide, anchor: LayoutPoint): LayoutPoint => {
  const innerY = clampPort(anchor.y - box.y, PORT_INSET, Math.max(PORT_INSET, box.height - PORT_INSET));
  const rowFraction = box.height <= 0 ? 0.5 : innerY / box.height;
  const alongEdge =
    box.x + clampPort(rowFraction * box.width, PORT_INSET, Math.max(PORT_INSET, box.width - PORT_INSET));
  switch (side) {
    case 'left':
      return { x: box.x, y: box.y + innerY };
    case 'right':
      return { x: box.x + box.width, y: box.y + innerY };
    case 'top':
      return { x: alongEdge, y: box.y };
    case 'bottom':
      return { x: alongEdge, y: box.y + box.height };
    default:
      return { x: box.x + box.width, y: box.y + innerY };
  }
};

const directedPorts = (
  relation: { readonly from: string; readonly to: string },
  points: readonly LayoutPoint[],
  tables: readonly { readonly id: string; readonly box: ErBox }[],
): {
  readonly start: LayoutPoint;
  readonly end: LayoutPoint;
  readonly startSide: RouteSide;
  readonly endSide: RouteSide;
  readonly source: ErBox;
  readonly target: ErBox;
} | null => {
  const start = points[0];
  const end = points.at(-1);
  if (start === undefined || end === undefined || relation.from === relation.to) return null;
  const source = tables.find((table) => table.id === relation.from)?.box;
  const target = tables.find((table) => table.id === relation.to)?.box;
  if (source === undefined || target === undefined) return null;
  const startSide = facingSide(source, target);
  const endSide = facingSide(target, source);
  return {
    start: portOnSide(source, startSide, start),
    end: portOnSide(target, endSide, end),
    startSide,
    endSide,
    source,
    target,
  };
};

/**
 * The end glyph's whole footprint (`notation.ts`'s `END_GLYPH_REACH`). The glyph
 * is laid out along the port's own direction, unaware of where the line bends,
 * so the route must stay straight underneath it or the glyph is drawn past the
 * corner. The router's escape and the path builders share this one number.
 *
 * Bounded above by the lane margin (half the smallest card gap): a longer escape
 * would put the route's first point inside the next card's margin-inflated box.
 */
export const PORT_STRAIGHT = END_GLYPH_REACH;

const outward = (side: RouteSide): LayoutPoint => {
  switch (side) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'top':
      return { x: 0, y: -1 };
    case 'bottom':
      return { x: 0, y: 1 };
  }
};

/**
 * `avoid`: segments of other edges already routed earlier in the same batch, so
 * the router can pick the less-crossing of two otherwise-equal shapes. Empty by
 * default, so a single edge can still be routed in isolation.
 */
export const detourRoute = (
  start: LayoutPoint,
  end: LayoutPoint,
  boxes: readonly ErBox[],
  margin: number,
  avoid: readonly RouteSegment[] = [],
  outlines: readonly ErBox[] = [],
  blocked: readonly ErBox[] = [],
): readonly LayoutPoint[] => routeAroundObstacles(start, end, boxes, margin, avoid, outlines, blocked);

const simplifyRoute = (points: readonly LayoutPoint[]): readonly LayoutPoint[] => {
  const out: LayoutPoint[] = [];
  for (const point of points) {
    const a = out.at(-2);
    const b = out.at(-1);
    if (a !== undefined && b !== undefined && a.x === b.x && b.x === point.x) {
      out[out.length - 1] = point;
      continue;
    }
    if (a !== undefined && b !== undefined && a.y === b.y && b.y === point.y) {
      out[out.length - 1] = point;
      continue;
    }
    if (b !== undefined && b.x === point.x && b.y === point.y) continue;
    out.push(point);
  }
  return out;
};

/**
 * The layered layout's default loop wraps around the card and crosses every other
 * relation leaving the same table — on a hub table the largest crossing source.
 * This tries the four sides and keeps the loop with the fewest crossings, then
 * the least shared lane, then the shortest.
 */
const selfLoopRoute = (
  relation: { readonly from: string; readonly to: string },
  points: readonly LayoutPoint[],
  tables: readonly { readonly id: string; readonly box: ErBox }[],
  margin: number,
  avoid: readonly RouteSegment[],
): readonly LayoutPoint[] => {
  const box = tables.find((table) => table.id === relation.from)?.box;
  const start = points[0];
  const end = points.at(-1);
  if (box === undefined || start === undefined || end === undefined) return points;
  const y1 = clampPort(start.y, box.y + PORT_INSET, Math.max(box.y + PORT_INSET, box.y + box.height - PORT_INSET));
  const y2 = clampPort(end.y, box.y + PORT_INSET, Math.max(box.y + PORT_INSET, box.y + box.height - PORT_INSET));
  const x1 = clampPort(start.x, box.x + PORT_INSET, Math.max(box.x + PORT_INSET, box.x + box.width - PORT_INSET));
  const x2 = clampPort(end.x, box.x + PORT_INSET, Math.max(box.x + PORT_INSET, box.x + box.width - PORT_INSET));
  const obstacles = tables.filter((table) => table.id !== relation.from).map((table) => table.box);
  const channel = margin + PORT_STRAIGHT;
  const candidates: readonly (readonly LayoutPoint[])[] = [
    simplifyRoute([
      { x: box.x + box.width, y: y1 },
      { x: box.x + box.width + channel, y: y1 },
      { x: box.x + box.width + channel, y: y2 },
      { x: box.x + box.width, y: y2 },
    ]),
    simplifyRoute([
      { x: box.x, y: y1 },
      { x: box.x - channel, y: y1 },
      { x: box.x - channel, y: y2 },
      { x: box.x, y: y2 },
    ]),
    simplifyRoute([
      { x: x1, y: box.y + box.height },
      { x: x1, y: box.y + box.height + channel },
      { x: x2, y: box.y + box.height + channel },
      { x: x2, y: box.y + box.height },
    ]),
    simplifyRoute([
      { x: x1, y: box.y },
      { x: x1, y: box.y - channel },
      { x: x2, y: box.y - channel },
      { x: x2, y: box.y },
    ]),
  ].filter((candidate) => {
    const segments = candidate.slice(1).map((point, index) => [candidate[index]!, point] as const);
    return segments.every(([a, b]) =>
      a.x === b.x
        ? !verticalBlocked(a.x, Math.min(a.y, b.y), Math.max(a.y, b.y), obstacles)
        : !horizontalBlocked(a.y, Math.min(a.x, b.x), Math.max(a.x, b.x), obstacles),
    );
  });
  if (candidates.length === 0) return points;
  const best = candidates.reduce((a, b) => {
    const aCross = crossingsAgainst(a, avoid);
    const bCross = crossingsAgainst(b, avoid);
    if (aCross !== bCross) return bCross < aCross ? b : a;
    const aParallel = parallelOverlapAgainst(a, avoid);
    const bParallel = parallelOverlapAgainst(b, avoid);
    if (aParallel !== bParallel) return bParallel < aParallel ? b : a;
    return b.length < a.length ? b : a;
  });
  return best;
};

/**
 * Frames are soft outlines, not walls: as a hard obstacle a frame forces every
 * cross-context line all the way around a whole context instead of through the
 * gutter beside its tables. They still feed the router as `outlines`, so a lane
 * along a border is rejected. Shared by the live view and the bench.
 */
export const relationRoute = (
  relation: { readonly from: string; readonly to: string },
  points: readonly LayoutPoint[],
  tables: readonly { readonly id: string; readonly box: ErBox }[],
  margin: number,
  frames: readonly { readonly box: ErBox; readonly members: readonly string[] }[] = [],
  avoid: readonly RouteSegment[] = [],
): readonly LayoutPoint[] => {
  if (relation.from === relation.to) return selfLoopRoute(relation, points, tables, margin, avoid);
  const ports = directedPorts(relation, points, tables);
  if (ports === null) return points;
  const tableObstacles = tables
    .filter((table) => table.id !== relation.from && table.id !== relation.to)
    .map((t) => t.box);
  // Just this relation's own table(s) and every frame's outline: blind to them,
  // the router routes right along one of their borders. Crossing a frame is
  // normal; running along one is not.
  const ownTables = tables.filter((table) => table.id === relation.from || table.id === relation.to).map((t) => t.box);
  // Checking every frame on every candidate was the routing pass's dominant
  // cost, so keep this edge's own frames plus any within a generous window of
  // the two ports.
  const ownFrames = frames
    .filter((frame) => frame.members.includes(relation.from) || frame.members.includes(relation.to))
    .map((frame) => frame.box);
  const OUTLINE_WINDOW = margin * 12;
  const left = Math.min(ports.start.x, ports.end.x) - OUTLINE_WINDOW;
  const right = Math.max(ports.start.x, ports.end.x) + OUTLINE_WINDOW;
  const top = Math.min(ports.start.y, ports.end.y) - OUTLINE_WINDOW;
  const bottom = Math.max(ports.start.y, ports.end.y) + OUTLINE_WINDOW;
  const nearbyFrames = frames
    .filter(
      (frame) =>
        frame.box.x < right &&
        frame.box.x + frame.box.width > left &&
        frame.box.y < bottom &&
        frame.box.y + frame.box.height > top,
    )
    .map((frame) => frame.box);
  const outlines = [...new Set([...ownTables, ...ownFrames, ...nearbyFrames])];
  // Leave each card straight out of its chosen side before turning, or a route
  // whose first move is parallel to the edge occupies the border's own
  // row/column. The escape is `PORT_STRAIGHT` long, so the end glyph sits on a
  // straight tail rather than past a corner it cannot see.
  const startNormal = outward(ports.startSide);
  const endNormal = outward(ports.endSide);
  const startEscape = {
    x: ports.start.x + startNormal.x * PORT_STRAIGHT,
    y: ports.start.y + startNormal.y * PORT_STRAIGHT,
  };
  const endEscape = {
    x: ports.end.x + endNormal.x * PORT_STRAIGHT,
    y: ports.end.y + endNormal.y * PORT_STRAIGHT,
  };
  const middle = detourRoute(startEscape, endEscape, tableObstacles, margin, avoid, outlines, ownTables);
  return simplifyRoute([ports.start, ...middle, ports.end]);
};

const segmentsOf = (points: readonly LayoutPoint[]): readonly RouteSegment[] =>
  points.slice(1).map((point, i) => [points[i]!, point] as const);

/** Manhattan port-to-port distance: the proxy for routing order. */
const manhattanSpan = (points: readonly LayoutPoint[]): number => {
  const start = points[0];
  const end = points.at(-1);
  if (start === undefined || end === undefined) return 0;
  return Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
};

/**
 * Routed short-first, so a later longer edge detours around an earlier shorter
 * one, each aware of the edges already routed via `avoid`; then
 * `nudgeParallelRoutes` pulls routes sharing a corridor into their own tracks.
 * Nudging's output is kept even where it adds a crossing: a per-edge revert
 * discarded most of its fixes on corpora with wide shared corridors.
 *
 * Shared by the live view and the layout-complexity bench, so the metric scores
 * exactly what the view draws.
 */
export const relationRoutes = (
  relations: readonly { readonly id: string; readonly from: string; readonly to: string }[],
  pointsById: ReadonlyMap<string, readonly LayoutPoint[]>,
  tables: readonly { readonly id: string; readonly box: ErBox }[],
  margin: number,
  frames: readonly { readonly box: ErBox; readonly members: readonly string[] }[] = [],
): ReadonlyMap<string, readonly LayoutPoint[]> => {
  // Group by source table, then route the farthest target of each source first:
  // edges leaving one card share its exit corridor, so the one that turns last
  // must take the inner lane. Groups stay short-first, so a long cross-context
  // edge still detours around the short local ones. Ties fall back to the id.
  const span = (relation: { readonly id: string }): number => manhattanSpan(pointsById.get(relation.id) ?? []);
  const groupSpan = new Map<string, number>();
  for (const relation of relations) {
    const current = groupSpan.get(relation.from);
    if (current === undefined || span(relation) < current) groupSpan.set(relation.from, span(relation));
  }
  const order = [...relations].sort(
    (a, b) =>
      (groupSpan.get(a.from) ?? 0) - (groupSpan.get(b.from) ?? 0) ||
      a.from.localeCompare(b.from) ||
      span(b) - span(a) ||
      a.id.localeCompare(b.id),
  );

  const routeFor = (
    relation: { readonly id: string; readonly from: string; readonly to: string },
    avoid: readonly RouteSegment[],
  ): readonly LayoutPoint[] =>
    relationRoute(relation, pointsById.get(relation.id) ?? [], tables, margin, frames, avoid);

  // The `avoid` list is appended to rather than rebuilt per edge (rebuilding was
  // O(edges²) segment copies on the densest schema).
  const routed = new Map<string, readonly LayoutPoint[]>();
  const avoid: RouteSegment[] = [];
  for (const relation of order) {
    const points = routeFor(relation, avoid);
    routed.set(relation.id, points);
    avoid.push(...segmentsOf(points));
  }

  const inputs: NudgeInput[] = relations.map((relation) => {
    const tableObstacles = tables
      .filter((table) => table.id !== relation.from && table.id !== relation.to)
      .map((table) => table.box);
    // Own table(s) first, same as `relationRoute`'s own `outlines`.
    const ownFrames: ErBox[] = tables
      .filter((table) => table.id === relation.from || table.id === relation.to)
      .map((table) => table.box);
    const frameObstacles: ErBox[] = [];
    for (const frame of frames) {
      const owns = frame.members.includes(relation.from) || frame.members.includes(relation.to);
      (owns ? ownFrames : frameObstacles).push(frame.box);
    }
    return {
      id: relation.id,
      points: routed.get(relation.id) ?? [],
      obstacles: [...tableObstacles, ...frameObstacles],
      ownFrames,
    };
  });
  return nudgeParallelRoutes(inputs, { minPortRun: PORT_STRAIGHT });
};

const CORNER_RADIUS = 10;

/**
 * A forward route becomes level runs joined by smooth S-curves, each reaching at
 * most `reach` to either side of its jog, so a curve stays inside the gap its jog
 * sits in. Anything else keeps its channels, with rounded corners.
 *
 * `straight` (default `PORT_STRAIGHT`) is the run at either end that no bend may
 * touch, so the end glyphs stay under a straight stroke.
 */
export const relationPath = (points: readonly LayoutPoint[], reach: number, straight: number = PORT_STRAIGHT): string =>
  stepsData(relationSteps(points, reach, straight));

/** {@link relationPath} as drawing steps, for `lib/layout/line-jumps.ts`. */
export const relationSteps = (
  points: readonly LayoutPoint[],
  reach: number,
  straight: number = PORT_STRAIGHT,
): readonly PathStep[] => {
  const start = points[0];
  const end = points.at(-1);
  if (start === undefined || end === undefined || !isForward(points))
    return roundedSteps(points, { radius: CORNER_RADIUS, keepStart: straight, keepEnd: straight });
  const steps: PathStep[] = [{ kind: 'move', to: start }];
  let at = start;
  const lineTo = (next: LayoutPoint) => {
    if (next.x !== at.x || next.y !== at.y) steps.push({ kind: 'line', to: next });
    at = next;
  };
  for (let index = 1; index + 1 < points.length; index += 2) {
    const top = points[index];
    const bottom = points[index + 1];
    if (top === undefined || bottom === undefined) continue;
    const share = (run: number, shared: boolean) => (shared ? run / 2 : run);
    // Reserve the glyph's own straight tail at each port before the curve may
    // begin; zero leaves a plain corner.
    const firstRun = index === 1;
    const lastRun = index + 2 === points.length - 1;
    const keep = (run: number, reserved: boolean) => (reserved ? Math.max(0, run - straight) : run);
    const before = keep(share(top.x - (points[index - 1]?.x ?? top.x), index - 1 > 0), firstRun);
    const after = keep(share((points[index + 2]?.x ?? bottom.x) - bottom.x, index + 2 < points.length - 1), lastRun);
    const r = round(Math.min(reach, before, after));
    if (r === 0) {
      lineTo(top);
      lineTo(bottom);
      continue;
    }
    lineTo({ x: round(top.x - r), y: top.y });
    at = { x: round(bottom.x + r), y: bottom.y };
    steps.push({ kind: 'cubic', control1: top, control2: bottom, to: at });
  }
  lineTo(end);
  return steps;
};

export const isForward = (points: readonly LayoutPoint[]): boolean =>
  points.length >= 2 &&
  points.length % 2 === 0 &&
  points.every((p, index) => {
    const previous = points[index - 1];
    if (previous === undefined) return true;
    return index % 2 === 1 ? p.y === previous.y && p.x >= previous.x : p.x === previous.x;
  }) &&
  (points.at(-1)?.x ?? 0) > (points[0]?.x ?? 0);

/**
 * A corner never takes more than half of either segment beside it, so short jogs
 * still meet their neighbours.
 *
 * `straight` (default `PORT_STRAIGHT`) is the run kept straight at either end:
 * the end glyphs are laid out along the port's own direction, not along the line,
 * so a corner reaching back into that run would leave its glyph beside the stroke.
 * A corner too close to a port is left square instead.
 */
export const roundedPath = (points: readonly LayoutPoint[], radius: number, straight: number = PORT_STRAIGHT): string =>
  stepsData(roundedSteps(points, { radius, keepStart: straight, keepEnd: straight }));

const round = (value: number): number => Math.round(value * 100) / 100 || 0;
