import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { DpkDialogPanel } from '../../components/dialog-panel/element';
import type { PanelDetail } from '../../core/panel/dom/host';
import type { ElementActionStep } from '../../core/replay';
import type { CommentTargetOption, DraftAction } from '../../core/types';
import type { ViewportBox } from '../../lib/layout/viewport';

import { controlAtom } from '../../components/atoms/render/controls';
import { EDGE_PATHS } from '../../components/diagram/edge';
import {
  fixedLayout,
  layeredLayout,
  type LayoutOptions,
  type LayoutPoint,
  type LayoutResult,
} from '../../lib/layout/layered';
import { jumpedPaths } from '../../lib/layout/line-jumps';
import { stepsData } from '../../lib/layout/path-steps';
import { BoardCanvasElement } from '../base/graph/element';
import {
  EMPTY_REACH,
  reach,
  tagStateMatches,
  type DiagramSelection,
  type GraphSelection,
  type Reach,
  type TagState,
} from '../base/model';
import { diagramStyles } from '../base/styles';
import { blankColumn, columnControl, columnOf, type ColumnPatch, type ErDetailActions } from './components/detail';
import { relationLabelPlans, type RelationLabelPlan } from './labels';
import { erDiagramMessages } from './messages';
import {
  ADD_FIELD,
  BC_TAG_PREFIX,
  DELETE_FIELD,
  EDIT_CARDINALITY,
  EDIT_FIELD,
  emptyErData,
  erLayoutSpec,
  outgoingFan,
  parseErData,
  applyErElementAction,
  type ErData,
  type ErTableDiff,
} from './model';
import { END_GLYPH_REACH } from './notation';
import {
  aggregateGroups,
  BC_GAP_COLUMN,
  BC_GAP_ROW,
  BC_LABEL_SPACE,
  BC_PADDING,
  boundedContextGroups,
  concealedRelations,
  editorKey,
  editorVerdict,
  GROUP_LABEL_SPACE,
  GROUP_PADDING,
  highlightOf,
  presentCanvas,
  presentControls,
  presentRelationDetail,
  presentTableDetail,
  resumeEditor,
  type CardinalityEditor,
  type ColumnEditor,
  type ErCanvasView,
  type ErDetailSpec,
  type ErFocus,
  type ErHighlight,
  type ParkedEditor,
  type RelationScope,
} from './present';
import { renderCanvas } from './render/canvas';
import { renderControls, renderLegend, renderSearch } from './render/controls';
import { renderDetail } from './render/detail';
import { erStyles } from './styles';
import { relationRoute, relationRoutes, relationSteps } from './view';

// A frame extends GROUP_PADDING below its bottommost table and GROUP_PADDING +
// GROUP_LABEL_SPACE above its topmost one, so both sides must fit before the next
// band's tables begin, plus a little margin so adjacent frames never touch.
/** Exported so an off-DOM caller (the layout bench) uses these numbers instead of a copy that could drift. */
export const LAYOUT = {
  // Half of this is the lane beside a card: wide enough to clear both the port's
  // end glyph and a line jump over that lane, and to let routes take the gap
  // between two tables instead of hugging one.
  nodeSpacing: 64,
  layerSpacing: 136,
  // The world box has to contain a BC frame (BC_PADDING on every side, plus
  // BC_LABEL_SPACE above), not just the nodes and routes, or the fit view clips
  // the top/bottom frames and the bottom row of cards.
  padding: BC_PADDING + BC_LABEL_SPACE + 4,
  groupSpacing: GROUP_PADDING * 2 + GROUP_LABEL_SPACE + 12,
  // One level up: a BC frame must clear the aggregate frames nested in it, not
  // just their tables. Kept at the minimum because this value also drives
  // `arrangeBoxes`'s crossing-minimising search; the BC_GAP_* constants are added
  // back as a post-process below.
  superGroupSpacing: BC_PADDING * 2 + BC_LABEL_SPACE + 12,
  // Applied by `compoundLayout` only after the BC order/row-split is chosen, so
  // widening these never changes which arrangement wins. Two budgets, not one:
  // see `view.ts`'s `BC_GAP_ROW`/`BC_GAP_COLUMN`.
  superGroupRowGap: BC_GAP_ROW,
  superGroupColumnGap: BC_GAP_COLUMN,
} as const satisfies LayoutOptions;
/** The middle of the gap between two tables. */
export const LANE_MARGIN = LAYOUT.nodeSpacing / 2;
/** Half the gap between two layers. */
const CURVE_REACH = LAYOUT.layerSpacing / 2;
// Kept per route signature: hovers back and forth reuse theirs.
const PATHS_CACHE_LIMIT = 16;

type TableSize = {
  readonly height: number;
  /** The anchor of relations whose column is not listed. */
  readonly head: number;
  readonly rows: Readonly<Record<string, number>>;
};

/** Absorbs sub-pixel jitter between two layout passes (zoom rounding, a scrollbar) without masking a real change, which is at least a text line high. */
const SIZE_CHANGE_EPSILON = 0.5;

/** `undefined` always counts as different (a table measured for the first time). */
const sizesEqual = (previous: TableSize | undefined, next: TableSize, epsilon: number): boolean => {
  if (previous === undefined) return false;
  if (Math.abs(previous.height - next.height) > epsilon) return false;
  if (Math.abs(previous.head - next.head) > epsilon) return false;
  const previousFields = Object.keys(previous.rows);
  const nextFields = Object.keys(next.rows);
  if (previousFields.length !== nextFields.length) return false;
  return nextFields.every((field) => {
    const before = previous.rows[field];
    return before !== undefined && Math.abs(before - next.rows[field]!) <= epsilon;
  });
};

export class DpkBoardErDiagram extends BoardCanvasElement<ErData> {
  protected boardName(): string {
    return 'er-diagram';
  }

  static override styles: CSSResultGroup = [diagramStyles, erStyles, controlAtom];

  #query = '';
  #hovered: ErFocus | null = null;
  #editor: ColumnEditor | null = null;
  #base: ColumnEditor | null = null;
  /** Closed with Escape, by {@link editorKey}: reopening brings the input back. */
  #parked = new Map<string, ParkedEditor>();
  /** Focused once a column's form closes back to it. */
  #returnTo: string | null = null;
  #sizes = new Map<string, TableSize>();
  /**
   * Set once {@link #measureTables} has re-fitted after a table's first real
   * measurement: the initial layout height is a row-count estimate
   * ({@link tableHeight}), so the fitted schema is briefly smaller than the truth.
   * Later remeasures must leave the reader's view alone.
   */
  #refitted = false;
  #resize: ResizeObserver | null = null;
  /** So `updated()` observes only the ones that are new. */
  #resizeTargets = new Set<Element>();
  /** Lost once a different edge is selected. */
  #cardinalityEditor: CardinalityEditor | null = null;
  /**
   * Which relations draw at rest: every one, those inside one Bounded Context, or
   * those inside one aggregate (see `concealedRelations`). A concealed relation
   * still draws while it is lit. Visual-only: the tables and routes never move.
   */
  #relationScope: RelationScope = 'bounded-context';
  /**
   * Reader-local and in-memory only, like `#relationScope`: part of neither the
   * draft nor any persisted state.
   *
   * Visual-only: hiding a frame never reruns layout or routing. `#routes` keeps
   * avoiding the same, now undrawn, frame boundaries.
   */
  #groupByBoundedContext = true;
  #groupByAggregate = true;
  #routesCache: { readonly signature: string; readonly result: ReadonlyMap<string, readonly LayoutPoint[]> } | null =
    null;
  /** Hovering re-renders, but never moves a line or a label. */
  #labelsCache: { readonly signature: string; readonly result: ReadonlyMap<string, RelationLabelPlan> } | null = null;
  #pathsCache: {
    readonly signature: string;
    readonly byDrawn: Map<string, ReadonlyMap<string, string>>;
  } | null = null;

  override disconnectedCallback(): void {
    this.#resize?.disconnect();
    this.#resize = null;
    this.#resizeTargets.clear();
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    super.willUpdate(changed);
    // A hovered table or relation that a filter removed never saw the pointer leave.
    if (this.#hovered !== null && !this.#isVisible(this.#hovered)) this.#hovered = null;
    const selection = this.selection;
    if (
      this.#cardinalityEditor !== null &&
      (selection?.kind !== 'edge' || selection.id !== this.#cardinalityEditor.edge)
    )
      this.#cardinalityEditor = null;
    // A column's form belongs to its table's detail: selecting anything else puts it away, input kept.
    if (this.#editor !== null && (selection?.kind !== 'node' || selection.id !== this.#editor.table)) {
      this.#park();
      this.#editor = null;
    }
  }

  protected override updated(): void {
    super.updated();
    if (typeof ResizeObserver !== 'undefined') this.#resize ??= new ResizeObserver(() => this.#measureTables());
    this.#syncResizeTargets();
    this.#measureTables();
  }

  /**
   * Observes only the `.er-table`/`.er-field` elements not watched yet, and drops
   * ones no longer rendered: `observe()` schedules an initial notification for a
   * newly watched target even when nothing resized, so re-observing every stable
   * element on every render guaranteed another measurement pass per render.
   */
  #syncResizeTargets(): void {
    if (this.#resize === null) return;
    const current = new Set<Element>();
    for (const card of this.renderRoot.querySelectorAll('.er-table')) {
      current.add(card);
      for (const row of card.querySelectorAll('.er-field')) current.add(row);
    }
    for (const element of this.#resizeTargets) {
      if (!current.has(element)) {
        this.#resize.unobserve(element);
        this.#resizeTargets.delete(element);
      }
    }
    for (const element of current) {
      if (!this.#resizeTargets.has(element)) {
        this.#resize.observe(element);
        this.#resizeTargets.add(element);
      }
    }
  }

  #measureTables(): void {
    let changed = false;
    for (const card of this.renderRoot.querySelectorAll<HTMLElement>('.er-table')) {
      const id = card.dataset['erTable'];
      const bounds = card.getBoundingClientRect();
      if (id === undefined || bounds.width === 0) continue;
      // Undo viewport zoom; DOM geometry accounts for fonts, wrapping and borders.
      const scale = bounds.width / card.offsetWidth;
      const round = (value: number) => Math.round(value * 64) / 64;
      const centre = (element: Element | null) => {
        const rect = element?.getBoundingClientRect();
        return rect === undefined ? 0 : round((rect.top + rect.height / 2 - bounds.top) / scale);
      };
      const rows: Record<string, number> = {};
      for (const row of card.querySelectorAll<HTMLElement>('.er-field[data-field]')) {
        const field = row.dataset['field'];
        if (field !== undefined) rows[field] = centre(row.querySelector('.er-field-line') ?? row);
      }
      const size: TableSize = {
        height: round(bounds.height / scale),
        head: centre(card.querySelector('.er-head')),
        rows,
      };
      if (sizesEqual(this.#sizes.get(id), size, SIZE_CHANGE_EPSILON)) continue;
      this.#sizes.set(id, size);
      changed = true;
    }
    if (!changed) return;
    this.requestUpdate();
    if (this.#refitted) return;
    this.#refitted = true;
    // Wait for the re-layout this measurement triggered (real heights feed
    // `filtered()`), so the fit uses the true content size, not the estimate.
    void this.updateComplete.then(() => this.fitViewport());
  }

  protected override layoutSignature(): string {
    return JSON.stringify([...this.#sizes]);
  }

  /** `null` when no Bounded Context tag is active. */
  #bcFilter(): TagState | null {
    const active = this.tagFilter.active.filter((tag) => tag.startsWith(BC_TAG_PREFIX));
    return active.length === 0 ? null : { ...this.tagFilter, active };
  }

  protected override filtered(): ErData {
    const items = this.items();
    const bc = this.#bcFilter();
    // A Bounded Context tag never hides a table: it only focuses and dims. The
    // hide/show test looks at the rest of the tag filter (`matchesFilter`).
    const hideFilter: TagState =
      bc === null
        ? this.tagFilter
        : { ...this.tagFilter, active: this.tagFilter.active.filter((tag) => !tag.startsWith(BC_TAG_PREFIX)) };
    const nodes = items.nodes.filter((node) => tagStateMatches(node.tags, hideFilter) && this.matchesFilter(node));
    const ids = new Set(nodes.map((node) => node.id));
    const data = { ...items, nodes, edges: items.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)) };
    const fan = outgoingFan(data.edges);
    return {
      ...data,
      nodes: data.nodes.map((node) => {
        const size = this.#sizes.get(node.id);
        if (!size) return node;
        const ports = { ...node.ports };
        for (const edge of data.edges) {
          if (edge.from === node.id && edge.fromPort !== undefined) {
            const y = size.rows[edge.sourceField] ?? size.head;
            ports[edge.fromPort] = { x: node.width, y: y + (fan.get(edge.id) ?? 0) };
          }
          if (edge.to === node.id && edge.toPort !== undefined) {
            ports[edge.toPort] = { x: 0, y: size.rows[edge.targetField] ?? size.head };
          }
        }
        return { ...node, height: size.height, ports };
      }),
    };
  }

  protected override parseData(input: unknown): ErData {
    return parseErData(input);
  }

  protected override reduceElementAction(data: ErData, action: DraftAction): ElementActionStep<ErData> | null {
    return applyErElementAction(erDiagramMessages(this.locale), data, action);
  }

  protected override emptyData(): ErData {
    return emptyErData();
  }

  protected override defaultHeading(): string {
    return erDiagramMessages(this.locale).heading;
  }

  protected override emptyMessage(): string {
    return erDiagramMessages(this.locale).empty;
  }

  protected override layoutOptions(): LayoutOptions {
    // The frame room the drawing needs (BC_PADDING plus the label), not a blank
    // canvas margin, so a chrome-less figure keeps it.
    return LAYOUT;
  }

  /**
   * Mirrors the base `computePlacement`, one level up: every table's Bounded
   * Context becomes its `superGroup` (see `parseErData`), so a whole BC's
   * aggregates stay in one band.
   */
  protected override computePlacement(visible: ErData): LayoutResult {
    const { nodes, edges } = erLayoutSpec(visible);
    const options = this.layoutOptions();
    return this.layoutMode === 'fixed' ? fixedLayout(nodes, edges, options) : layeredLayout(nodes, edges, options);
  }

  /**
   * The box around the active Bounded Context's drawn frame, so the view pans and
   * zooms to it instead of the usual fit; `null` once the filter clears.
   */
  protected override focusBounds(): ViewportBox | null {
    const bc = this.#bcFilter();
    if (bc === null) return null;
    const names = new Set(bc.active.map((tag) => tag.slice(BC_TAG_PREFIX.length)));
    const boxes = boundedContextGroups(
      this.visible.nodes.map((table) => ({
        id: table.id,
        boundedContext: table.boundedContext,
        box: this.placedNode(table.id) ?? null,
      })),
    )
      .filter((group) => names.has(group.boundedContext))
      .map((group) => group.box);
    if (boxes.length === 0) return null;
    const left = Math.min(...boxes.map((box) => box.x));
    const top = Math.min(...boxes.map((box) => box.y));
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    const bottom = Math.max(...boxes.map((box) => box.y + box.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  /**
   * Keyed on the active BC *selection*, not the computed box: a remeasured card
   * nudges the box, and re-fitting on that nudge would re-trigger the
   * remeasurement that moved it, looping forever.
   */
  protected override focusKey(): string | null {
    return this.#bcFilter()?.active.join(',') ?? null;
  }

  /**
   * Tables are wide and aggregates space them apart, so the schema routinely does
   * not fit the panel at 100%: open fitted instead, so the whole schema is
   * visible; the zoom control still reaches 100%.
   */
  protected override initialView(): void {
    this.fitViewport();
  }

  /**
   * Entering or leaving fullscreen reshapes the canvas (wide-and-short inline,
   * narrow-and-tall maximized, or the reverse): the fit {@link initialView}
   * computed for the old shape routinely clips or shrinks the schema in the
   * new one, so it is worth re-fitting on the toggle specifically — rather
   * than on every window resize — which also restores a reader's prior zoom
   * on request (the restore button or Escape) fittingly rather than verbatim.
   */
  protected override onMaximizeChange(): void {
    const panel = this.renderRoot.querySelector<DpkDialogPanel>('dpk-dialog-panel');
    // The canvas has its new `is-maximized` size only once the panel's own update
    // lands, and `fitViewport` reads geometry from it.
    void (panel?.updateComplete ?? Promise.resolve(true)).then(() => this.fitViewport());
  }

  protected override matchesFilter(node: ErTableDiff): boolean {
    if (this.#query === '') return true;
    return [node.id, node.name, ...node.fields.map((field) => field.id)].some((value) =>
      value.toLowerCase().includes(this.#query),
    );
  }

  protected override relations(selection: DiagramSelection, visible: ErData): Reach {
    if (selection === null || selection.kind !== 'node') return EMPTY_REACH;
    const outgoing = reach(visible.edges, selection.id, 'outgoing', false);
    const incoming = reach(visible.edges, selection.id, 'incoming', false);
    return {
      nodes: new Map([...outgoing.nodes, ...incoming.nodes]),
      edges: new Set([...outgoing.edges, ...incoming.edges]),
    };
  }

  /** Names, not raw ids, so "Review comment" reads like the schema does. */
  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    return [
      ...items.nodes.map((table) => ({
        value: this.commentRef('node', table.id),
        label: `${table.id} · ${table.name}`,
      })),
      ...items.edges.map((relation) => ({
        value: this.commentRef('edge', relation.id),
        label: `${relation.from}.${relation.sourceField} → ${relation.to}.${relation.targetField}`,
      })),
    ];
  }

  protected override renderToolbarActions(): TemplateResult {
    return renderSearch(erDiagramMessages(this.locale), {
      query: this.#query,
      onQuery: (value) => {
        this.#query = value.trim().toLowerCase();
        this.requestUpdate();
      },
    });
  }

  protected override renderLegend(): TemplateResult {
    return renderLegend(erDiagramMessages(this.locale));
  }

  /**
   * Which relations draw at rest, and whether the frames draw at all. Neither
   * touches placement or routing, so no table ever moves on a click here.
   */
  protected override renderControls(): TemplateResult {
    return renderControls(
      presentControls(erDiagramMessages(this.locale), {
        relationScope: this.#relationScope,
        groupByBoundedContext: this.#groupByBoundedContext,
        groupByAggregate: this.#groupByAggregate,
      }),
      {
        onScope: (scope) => {
          this.#relationScope = scope;
          this.requestUpdate();
        },
        onGrouping: (grouping) => {
          if (grouping === 'bounded-context') this.#groupByBoundedContext = !this.#groupByBoundedContext;
          else this.#groupByAggregate = !this.#groupByAggregate;
          this.requestUpdate();
        },
      },
    );
  }

  /**
   * A table lights every relation it takes part in, a column row only the ones its
   * key carries. No table dims; only the relations left unlit fade.
   */
  #highlight(visible: ErData): ErHighlight {
    const selection = this.selection;
    const selected: ErFocus | null =
      selection === null
        ? null
        : selection.kind === 'node'
          ? { kind: 'table', id: selection.id }
          : { kind: 'relation', id: selection.id };
    return highlightOf(
      visible.edges,
      [this.#hovered, selected].filter((focus) => focus !== null),
    );
  }

  /**
   * The relations left undrawn unless lit: a line leaving its Bounded Context (or
   * aggregate) runs long and across frames. Independent of whether the frames
   * draw, so hiding a frame never brings its lines back.
   */
  #concealed(visible: ErData): ReadonlySet<string> {
    return concealedRelations(this.#relationScope, visible.nodes, visible.edges);
  }

  /**
   * Memoised per drawn set for one route signature, since a hover never moves a
   * line; mid-drag the lines draw plain rather than redo every crossing on each
   * pointer move.
   */
  #paths(visible: ErData, lit: ErHighlight): ReadonlyMap<string, string> {
    const routed = this.#routes(visible);
    const steps = () =>
      new Map(
        visible.edges.map(
          (relation) => [relation.id, relationSteps(routed.get(relation.id) ?? [], CURVE_REACH)] as const,
        ),
      );
    if (this.draggedNodeIds().size > 0)
      return new Map([...steps()].map(([id, line]) => [id, stepsData(line)] as const));
    const concealed = this.#concealed(visible);
    const drawn = visible.edges.map((relation) => relation.id).filter((id) => !concealed.has(id) || lit.edges.has(id));
    const signature = `${this.#routesCache?.signature ?? ''}|${this.layout?.width ?? 0}x${this.layout?.height ?? 0}`;
    if (this.#pathsCache?.signature !== signature) this.#pathsCache = { signature, byDrawn: new Map() };
    const byDrawn = this.#pathsCache.byDrawn;
    const key = drawn.join(',');
    const cached = byDrawn.get(key);
    if (cached !== undefined) return cached;
    const result = jumpedPaths(steps(), new Set(drawn), { clearance: END_GLYPH_REACH });
    // Bounded: one entry per distinct hover/selection seen since the lines last moved.
    if (byDrawn.size >= PATHS_CACHE_LIMIT) byDrawn.delete(byDrawn.keys().next().value ?? '');
    byDrawn.set(key, result);
    return result;
  }

  #isVisible(focus: ErFocus): boolean {
    const visible = this.visible;
    if (focus.kind === 'relation') return visible.edges.some((edge) => edge.id === focus.id);
    const table = focus.kind === 'table' ? focus.id : focus.table;
    return visible.nodes.some((node) => node.id === table);
  }

  /**
   * Memoised by `#routesCache`, keyed by every visible table's placed box plus
   * the visible node/edge id sets: hovering, selecting, searching or changing the
   * column filter never moves a table, so the render reuses the last batch instead
   * of re-running the full pipeline.
   *
   * While a node or group is dragged (`draggedNodeIds()`), only the edges touching
   * a dragged table are re-routed, each with one cheap single-edge
   * `relationRoute` call; the batch-aware route is recomputed once the drag
   * commits.
   */
  #routes(visible: ErData): ReadonlyMap<string, readonly LayoutPoint[]> {
    const tables = visible.nodes.flatMap((node) => {
      const placed = this.placedNode(node.id);
      return placed === undefined ? [] : [{ id: node.id, box: placed }];
    });
    const groupable = visible.nodes.map((node) => ({
      id: node.id,
      aggregate: node.aggregate,
      boundedContext: node.boundedContext,
      box: this.placedNode(node.id) ?? null,
    }));
    const frames = [
      ...aggregateGroups(groupable).map((group) => ({ box: group.box, members: group.tables })),
      ...boundedContextGroups(groupable).map((group) => ({ box: group.box, members: group.tables })),
    ];
    const pointsById = new Map(visible.edges.map((relation) => [relation.id, this.routeOf(relation.id)] as const));

    const boxSignature = (id: string): string => {
      const box = this.placedNode(id);
      return box === undefined ? '' : `${box.x},${box.y},${box.width},${box.height}`;
    };
    const signature = [
      visible.nodes.map((node) => `${node.id}:${boxSignature(node.id)}`).join(','),
      visible.edges.map((relation) => `${relation.id}:${relation.from}>${relation.to}`).join(','),
    ].join('|');

    const dragged = this.draggedNodeIds();
    const cached = this.#routesCache;
    if (dragged.size > 0 && cached !== null) {
      const touching = visible.edges.filter((relation) => dragged.has(relation.from) || dragged.has(relation.to));
      if (touching.length === 0) return cached.result;
      const overridden = new Map(cached.result);
      for (const relation of touching) {
        overridden.set(
          relation.id,
          relationRoute(relation, pointsById.get(relation.id) ?? [], tables, LANE_MARGIN, frames),
        );
      }
      return overridden;
    }

    if (cached !== null && cached.signature === signature) return cached.result;
    const result = relationRoutes(visible.edges, pointsById, tables, LANE_MARGIN, frames);
    this.#routesCache = { signature, result };
    return result;
  }

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), {
      edges: (content) => this.renderEdges(content),
      hover: (focus) => this.#hover(focus),
      openTable: (id) => this.openSelection({ kind: 'node', id }),
      openRelation: (id) => this.openSelection({ kind: 'edge', id }),
      openField: (table, field) => {
        const row = this.items()
          .nodes.find((node) => node.id === table)
          ?.fields.find((item) => item.id === field);
        if (row !== undefined) this.#open(columnOf(table, row));
      },
      addField: (table) => this.#open(blankColumn(table)),
      nodeDragStart: (event, id) => this.onNodeDragStart(event, id),
      groupDragStart: (event, aggregate, tables) => this.onGroupDragStart(event, aggregate, tables),
      consumeDragClick: () => this.consumeDragClick(),
    });
  }

  #canvasView(): ErCanvasView {
    const visible = this.visible;
    const lit = this.#highlight(visible);
    const routed = this.#routes(visible);
    return presentCanvas({
      data: visible,
      m: erDiagramMessages(this.locale),
      highlight: lit,
      bcFilter: this.#bcFilter(),
      concealed: this.#concealed(visible),
      groupByBoundedContext: this.#groupByBoundedContext,
      groupByAggregate: this.#groupByAggregate,
      placed: (id) => this.placedNode(id),
      routes: routed,
      paths: this.#paths(visible, lit),
      labels: this.#labelPlans(visible, routed),
      isDraggingTable: (id) => this.isDraggingNode(id),
      isDraggingGroup: (key) => this.isDraggingGroup(key),
      nodeState: (id) => this.nodeState(id),
      edgeState: (id) => this.edgeState(id),
      query: this.#query,
      editor: this.#editor,
      recordable: this.#recordable,
      width: this.layout?.width ?? 0,
      height: this.layout?.height ?? 0,
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
    });
  }

  /**
   * Placed once for the whole batch, so two labels can avoid each other; the
   * offline appraisal uses the same function.
   */
  #labelPlans(
    visible: ErData,
    routed: ReadonlyMap<string, readonly LayoutPoint[]>,
  ): ReadonlyMap<string, RelationLabelPlan> {
    const signature = `${this.#routesCache?.signature ?? ''}|${this.layout?.width ?? 0}x${this.layout?.height ?? 0}`;
    const dragging = this.draggedNodeIds().size > 0;
    const cached = !dragging && this.#labelsCache?.signature === signature ? this.#labelsCache.result : null;
    if (cached !== null) return cached;
    const placedTables = visible.nodes.flatMap((node) => {
      const placed = this.placedNode(node.id);
      return placed === undefined ? [] : [{ id: node.id, box: placed }];
    });
    const groupable = visible.nodes.map((node) => ({
      id: node.id,
      aggregate: node.aggregate,
      boundedContext: node.boundedContext,
      box: this.placedNode(node.id) ?? null,
    }));
    const frames = [
      ...aggregateGroups(groupable).map((group) => ({ box: group.box })),
      ...boundedContextGroups(groupable).map((group) => ({ box: group.box })),
    ];
    const plans = relationLabelPlans(visible.edges, routed, {
      nodes: placedTables,
      frames,
      edges: [...routed.values()],
      width: this.layout?.width ?? 0,
      height: this.layout?.height ?? 0,
    });
    if (!dragging) this.#labelsCache = { signature, result: plans };
    return plans;
  }

  /** A change is recorded against the diagram's id, so without one there is nothing to offer. */
  get #recordable(): boolean {
    return this.id !== '';
  }

  #deleteColumn(table: string, field: string): void {
    const recorded = this.dispatchElementAction(DELETE_FIELD, ['node', table], { field });
    if (!recorded) {
      if (this.#editor !== null) this.#editor = { ...this.#editor, failed: true };
      this.requestUpdate();
      return;
    }
    this.#editor = null;
    this.#returnTo = 'add';
    this.requestUpdate();
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  /** A table's detail turns into a column's form while one is open; a relation's holds its cardinality. */
  protected override panelDetail(selection: GraphSelection): PanelDetail | null {
    const m = erDiagramMessages(this.locale);
    const items = this.items();
    if (selection.kind === 'edge') {
      const relation = items.edges.find((edge) => edge.id === selection.id);
      if (relation === undefined) return null;
      const spec = presentRelationDetail({
        relation,
        cardinality: this.#cardinalityEditor,
        recordable: this.#recordable,
        m,
        comment: this.commentRef('edge', relation.id),
      });
      return this.#panel(spec, () =>
        this.renderRoot.querySelector<SVGElement>(`[data-relation="${CSS.escape(relation.id)}"] .d-edge-hit`),
      );
    }
    const table = items.nodes.find((node) => node.id === selection.id);
    if (table === undefined) return null;
    const open = this.#editor !== null && this.#editor.table === table.id ? this.#editor : null;
    const spec = presentTableDetail({
      table,
      items,
      recordable: this.#recordable,
      returnTo: open === null ? this.#takeReturnTo() : null,
      editor: open,
      m,
      comment: this.commentRef('node', table.id),
    });
    return this.#panel(spec, () =>
      this.renderRoot.querySelector<HTMLElement>(`[data-er-table="${CSS.escape(table.id)}"] .er-head-select`),
    );
  }

  #takeReturnTo(): string | null {
    const returnTo = this.#returnTo;
    this.#returnTo = null;
    return returnTo;
  }

  #panel(spec: ErDetailSpec, target: () => Element | null): PanelDetail {
    const m = erDiagramMessages(this.locale);
    return {
      key: spec.key,
      kind: spec.kind,
      title: spec.title,
      render: () => renderDetail(spec.view, m, this.#detailActions),
      focus: () => {
        const element = target();
        if (element instanceof HTMLElement || element instanceof SVGElement) element.focus({ preventScroll: true });
      },
      comment: () => this.openComment(spec.comment),
    };
  }

  readonly #detailActions: ErDetailActions = {
    openColumn: (editor) => this.#open(editor),
    change: (patch) => this.#change(patch),
    submit: () => this.#submit(),
    close: (discard) => this.#close(discard, true),
    deleteColumn: (table, field) => this.#deleteColumn(table, field),
    pickCardinality: (value) => this.#pickCardinality(value),
  };

  /** A picked cardinality commits immediately: no separate Save. */
  #pickCardinality(value: string): void {
    const selection = this.selection;
    if (selection?.kind !== 'edge') return;
    const recorded = this.dispatchElementAction(EDIT_CARDINALITY, ['edge', selection.id], { cardinality: value });
    this.#cardinalityEditor = { edge: selection.id, cardinality: value, failed: !recorded };
    this.requestUpdate();
  }

  #park(): void {
    if (this.#editor === null || this.#base === null) return;
    this.#parked.set(editorKey(this.#editor), { draft: this.#editor, base: this.#base });
  }

  #hover(focus: ErFocus | null): void {
    if (JSON.stringify(this.#hovered) === JSON.stringify(focus)) return;
    this.#hovered = focus;
    // Hover changes only classes: re-rendering the template for it re-diffed ~2,800
    // elements per pointer move.
    this.#applyHighlight();
  }

  #applyHighlight(): void {
    const lit = this.#highlight(this.visible);
    const concealed = this.#concealed(this.visible);
    // A concealed line coming out (or going back) adds (or drops) the jumps over it.
    const paths = this.#paths(this.visible, lit);
    const root = this.renderRoot;
    for (const edge of root.querySelectorAll<SVGGElement>('.er-edge')) {
      const id = edge.getAttribute('data-relation') ?? '';
      edge.classList.toggle('is-lit', lit.edges.has(id));
      edge.classList.toggle('is-flowing', lit.edges.has(id));
      edge.classList.toggle('is-faded', lit.edges.size > 0 && !lit.edges.has(id));
      edge.classList.toggle('is-concealed', concealed.has(id) && !lit.edges.has(id));
      const d = paths.get(id);
      if (d === undefined) continue;
      for (const path of edge.querySelectorAll(EDGE_PATHS)) {
        if (path.getAttribute('d') !== d) path.setAttribute('d', d);
      }
    }
    for (const table of root.querySelectorAll<HTMLElement>('.er-table')) {
      const id = table.getAttribute('data-er-table') ?? '';
      table.classList.toggle('is-lit', lit.tables.has(id));
      for (const field of table.querySelectorAll<HTMLElement>('.er-field')) {
        const fieldId = field.getAttribute('data-field') ?? '';
        field.classList.toggle('is-lit', lit.columns.has(`${id}.${fieldId}`));
      }
    }
  }

  /** One already open elsewhere keeps its input for later. */
  #open(editor: ColumnEditor): void {
    this.#park();
    this.#editor = resumeEditor(this.#parked.get(editorKey(editor)), editor);
    this.#base = editor;
    this.#parked.delete(editorKey(editor));
    this.openSelection({ kind: 'node', id: editor.table });
    this.requestUpdate();
  }

  #change(patch: ColumnPatch): void {
    const editor = this.#editor;
    if (editor === null) return;
    const { name, ...rest } = patch;
    this.#editor =
      editor.kind === 'add'
        ? { ...editor, ...rest, ...(name === undefined ? {} : { name }), failed: false }
        : { ...editor, ...rest, failed: false };
    this.requestUpdate();
  }

  /**
   * Back to the table's detail. Cancel throws the input away; Escape and the row's
   * own trigger park it, so reopening brings it back. Closed from the panel, focus
   * goes to the control in the table's detail that opens the same form.
   */
  #close(discard: boolean, fromPanel: boolean): void {
    const editor = this.#editor;
    if (editor === null) return;
    if (!discard) this.#park();
    this.#editor = null;
    this.#returnTo = fromPanel ? columnControl(editor) : null;
    this.requestUpdate();
  }

  #submit(): void {
    const editor = this.#editor;
    const table = editor === null ? undefined : this.items().nodes.find((node) => node.id === editor.table);
    if (editor === null || table === undefined || !editorVerdict(editor, table).ready) return;
    const type = editor.type.trim();
    const description = editor.description.trim();
    const recorded =
      editor.kind === 'add'
        ? this.dispatchElementAction(ADD_FIELD, ['node', editor.table], {
            id: editor.name.trim(),
            type,
            nullable: editor.nullable,
            description,
          })
        : this.dispatchElementAction(EDIT_FIELD, ['node', editor.table], {
            field: editor.field,
            type,
            nullable: editor.nullable,
            description,
          });
    if (!recorded) {
      this.#editor = { ...editor, failed: true };
      this.requestUpdate();
      return;
    }
    this.#close(true, true);
  }
}
