import { html, type TemplateResult } from 'lit';

import type { ContextMenuGroup, ContextMenuRequest } from '../../../core/context-menu/types';
import type { CommentTargetOption } from '../../../core/types';

import { contextMenuMessages } from '../../../core/context-menu/messages';
import {
  applyPositionOverrides,
  fixedLayout,
  layeredLayout,
  type LayoutEdgeSpec,
  type LayoutNodeSpec,
  type LayoutOptions,
  type LayoutPoint,
  type LayoutResult,
  type PlacedNode,
} from '../../../lib/layout/layered';
import { BoardCanvasChromeElement } from '../canvas/element';
import { beginGroupDrag, beginNodeDrag, IDLE_DRAG, updateDrag, type DragGesture } from '../drag-gesture';
import {
  EMPTY_REACH,
  stateOf,
  tagStateMatches,
  type DiagramData,
  type DiagramEdgeInput,
  type DiagramNodeInput,
  type DiagramSelection,
  type ElementState,
  type GraphSelection,
  type Reach,
} from '../model';
import { PositionController } from '../position-controller';

/** Screen pixels a press on a node may wander before it counts as a drag instead of a click. */
const DRAG_THRESHOLD_PX = 4;

/** Shared empty set for `draggedNodeIds()`'s idle case, so it never allocates one just to say "none". */
const EMPTY_IDS: ReadonlySet<string> = new Set();

/** A press on one of these, other than the node root itself, never starts a drag. */
const NODE_INTERACTIVE_SELECTOR = 'button,[role="button"],a,input,textarea,select';

export abstract class BoardCanvasElement<D extends DiagramData> extends BoardCanvasChromeElement<D, GraphSelection> {
  #placement: LayoutResult | null = null;
  #placementSignature = '';
  /** `#placement` with the reader's dragged positions merged in. */
  #appliedPlacement: LayoutResult | null = null;
  /** What the view opens on: the nodes and links shown, not their measured sizes. */
  #viewSignature = '';
  #viewVersion = 0;
  #relations: Reach = EMPTY_REACH;
  readonly #positions = new PositionController(this, { host: () => this, diagram: () => this.id });
  /** `idle` is the only state in which a new gesture may begin. */
  #drag: DragGesture = IDLE_DRAG;
  /** Set after a drag's release, so the node's own `@click` can swallow the ghost click. */
  #dragConsumeClick = false;

  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    return [
      ...items.nodes.map((node) => ({ value: this.commentRef('node', node.id), label: node.id })),
      ...items.edges.map((edge) => ({
        value: this.commentRef('edge', edge.id),
        label: `${edge.from} → ${edge.to} (${edge.id})`,
      })),
    ];
  }

  get visible(): { readonly nodes: D['nodes']; readonly edges: D['edges'] } {
    const visible = this.filtered();
    return { nodes: visible.nodes, edges: visible.edges };
  }

  get layout(): LayoutResult | null {
    return this.#appliedPlacement;
  }

  protected abstract relations(selection: DiagramSelection, visible: D): Reach;

  /** `fixed` uses the authored `position` of every node. */
  protected get layoutMode(): 'layered' | 'fixed' {
    return 'layered';
  }

  /** Node diagrams hide nodes and the edges between them; transition diagrams hide edges and orphaned states. */
  protected get tagDimension(): 'node' | 'edge' {
    return 'node';
  }

  protected layoutOptions(): LayoutOptions {
    return {};
  }

  protected matchesFilter(_item: DiagramNodeInput | DiagramEdgeInput): boolean {
    return true;
  }

  /** Changes that affect layout but not the visible id set. */
  protected layoutSignature(): string {
    return '';
  }

  protected override tagItems(): readonly (readonly string[])[] {
    const items = this.items();
    return (this.tagDimension === 'edge' ? items.edges : items.nodes).map((item) => item.tags);
  }

  protected override contentSize(): { readonly width: number; readonly height: number } | null {
    const placement = this.#appliedPlacement;
    if (placement === null || placement.nodes.length === 0) return null;
    return { width: placement.width, height: placement.height };
  }

  /**
   * A re-measured card lays the content out again but must not move the
   * reader's view; only other nodes, links or layout re-open it.
   */
  protected override layoutVersion(): number {
    return this.#viewVersion;
  }

  protected override hasSelection(selection: GraphSelection): boolean {
    const items = this.items();
    return selection.kind === 'node'
      ? items.nodes.some((node) => node.id === selection.id)
      : items.edges.some((edge) => edge.id === selection.id);
  }

  protected placedNode(id: string): PlacedNode | undefined {
    return this.#appliedPlacement?.nodes.find((node) => node.id === id);
  }

  protected routeOf(id: string): readonly LayoutPoint[] {
    return this.#appliedPlacement?.routes.find((route) => route.id === id)?.points ?? [];
  }

  protected nodeState(id: string): ElementState {
    return stateOf(id, this.selection, 'node', this.#relations);
  }

  protected edgeState(id: string): ElementState {
    return stateOf(id, this.selection, 'edge', this.#relations);
  }

  protected renderEdges(content: unknown): TemplateResult {
    const width = this.#appliedPlacement?.width ?? 0;
    const height = this.#appliedPlacement?.height ?? 0;
    return html`<svg class="diagram-edges" width=${width} height=${height}>${content}</svg>`;
  }

  protected filtered(): D {
    const items = this.items();
    if (this.tagDimension === 'edge') {
      const edges = items.edges.filter(
        (edge) => tagStateMatches(edge.tags, this.tagFilter) && this.matchesFilter(edge),
      );
      const ids = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
      return { ...items, edges, nodes: items.nodes.filter((node) => ids.has(node.id)) };
    }
    const nodes = items.nodes.filter((node) => tagStateMatches(node.tags, this.tagFilter) && this.matchesFilter(node));
    const ids = new Set(nodes.map((node) => node.id));
    return { ...items, nodes, edges: items.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)) };
  }

  protected override refreshContent(): void {
    const visible = this.filtered();
    const signature = [
      this.layoutMode,
      this.chromeless ? 'figure' : 'chrome',
      visible.nodes.map((node) => `${node.id}:${node.width}x${node.height}`).join(','),
      visible.edges.map((edge) => `${edge.id}:${edge.from}>${edge.to}`).join(','),
      this.layoutSignature(),
    ].join('|');
    if (signature !== this.#placementSignature) {
      this.#placementSignature = signature;
      this.#placement = this.routePlacement(this.computePlacement(visible), visible);
    }
    const viewSignature = [
      this.layoutMode,
      visible.nodes.map((node) => node.id).join(','),
      visible.edges.map((edge) => edge.id).join(','),
    ].join('|');
    if (viewSignature !== this.#viewSignature) {
      this.#viewSignature = viewSignature;
      this.#viewVersion += 1;
    }
    this.#relations = this.relations(this.selection, visible);
    this.#applyPositions(visible);
  }

  protected computePlacement(visible: D): LayoutResult {
    const nodes = this.#nodeSpecs(visible);
    const edges = this.#edgeSpecs(visible);
    const options = this.layoutOptions();
    return this.layoutMode === 'fixed' ? fixedLayout(nodes, edges, options) : layeredLayout(nodes, edges, options);
  }

  /**
   * Overridden by a board whose own router beats the shared layout's. Called for
   * the computed layout and for the reader's dragged one, so a drag never falls
   * back to the coarser route.
   */
  protected routePlacement(placement: LayoutResult, _visible: D): LayoutResult {
    return placement;
  }

  #nodeSpecs(visible: D): LayoutNodeSpec[] {
    return visible.nodes.map((node) => ({
      id: node.id,
      width: node.width,
      height: node.height,
      ...(node.ports === undefined ? {} : { ports: node.ports }),
      ...(node.position === undefined ? {} : { position: node.position }),
      ...(node.group === undefined ? {} : { group: node.group }),
    }));
  }

  #edgeSpecs(visible: D): LayoutEdgeSpec[] {
    return visible.edges.map((edge) => ({
      id: edge.id,
      from: edge.from,
      to: edge.to,
      ...(edge.fromPort === undefined ? {} : { fromPort: edge.fromPort }),
      ...(edge.toPort === undefined ? {} : { toPort: edge.toPort }),
    }));
  }

  /**
   * Merges the reader's dragged positions without re-running the expensive
   * ranking/packing, and prunes overrides for nodes the data no longer has.
   *
   * A merged placement is routed again through {@link routePlacement}: the
   * shared override pass would otherwise leave a dragged card on the coarser
   * route.
   */
  #applyPositions(visible: D): void {
    this.#positions.prune(new Set(visible.nodes.map((node) => node.id)));
    let overrides = this.#positions.overrides();
    const drag = this.#drag;
    if (drag.kind === 'node' && drag.preview !== null) {
      overrides = new Map(overrides).set(drag.id, drag.preview);
    } else if (drag.kind === 'group' && drag.preview !== null) {
      const merged = new Map(overrides);
      for (const [id, point] of drag.preview) merged.set(id, point);
      overrides = merged;
    }
    const placement = this.#placement;
    this.#appliedPlacement =
      placement === null
        ? null
        : overrides.size === 0
          ? placement
          : this.routePlacement(
              applyPositionOverrides(
                placement,
                overrides,
                this.#nodeSpecs(visible),
                this.#edgeSpecs(visible),
                this.layoutOptions(),
              ),
              visible,
            );
  }

  protected hasPositionOverrides(): boolean {
    return this.#positions.hasOverrides();
  }

  /** Clears every reader-dragged position of this diagram, back to its computed layout. */
  resetPositions(): void {
    this.#positions.reset();
  }

  override getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null {
    const inherited = super.getContextMenuItems(request);
    // A disabled native <button> swallows the click and leaves the menu open,
    // so omit the action instead.
    if (!this.hasPositionOverrides()) return inherited;
    const cm = contextMenuMessages(this.locale);
    const resetPositions: ContextMenuGroup = {
      id: 'diagram-reset-positions',
      entries: [
        {
          kind: 'item',
          id: 'reset-positions',
          label: cm.resetPositions,
          run: () => this.resetPositions(),
        },
      ],
    };
    return [...(inherited ?? []), resetPositions];
  }

  /** For a subclass that shows drag feedback (e.g. an `is-dragging` class). */
  protected isDraggingNode(id: string): boolean {
    return this.#drag.kind === 'node' && this.#drag.moved && this.#drag.id === id;
  }

  /**
   * Call from a node's own `@click` first: a drag's release still synthesizes a
   * click on the node, so this swallows exactly that one ghost click and returns
   * `true` when the click must be ignored.
   */
  protected consumeDragClick(): boolean {
    if (!this.#dragConsumeClick) return false;
    this.#dragConsumeClick = false;
    return true;
  }

  /**
   * A plain click must still reach the node's `@click`, and a press that started
   * on a nested interactive control never starts a drag.
   */
  protected onNodeDragStart(event: PointerEvent, id: string): void {
    // A figure is placed by its layout alone: its nodes stay where they are.
    if (this.chromeless) return;
    if (event.button !== 0 || this.#drag.kind !== 'idle') return;
    const origin = event.target instanceof Element ? event.target.closest(NODE_INTERACTIVE_SELECTOR) : null;
    if (origin !== null && origin !== event.currentTarget) return;
    const node = this.placedNode(id);
    const target = event.currentTarget;
    if (!node || !(target instanceof HTMLElement)) return;
    // Stop here, not at the canvas: an un-captured press on a plain (non-button)
    // node root — the ER table body — would otherwise also start the canvas pan.
    event.stopPropagation();
    this.#beginDrag(
      beginNodeDrag({
        id,
        pointerId: event.pointerId,
        target,
        start: { x: node.x, y: node.y },
        origin: { screenX: event.clientX, screenY: event.clientY },
      }),
      target,
      event.pointerId,
    );
  }

  /** For a subclass that shows drag feedback on its own group outline. */
  protected isDraggingGroup(key: string): boolean {
    return this.#drag.kind === 'group' && this.#drag.moved && this.#drag.key === key;
  }

  /**
   * Empty outside a drag. For a subclass whose per-render work is too costly to
   * redo on every drag tick: route only the edges touching these ids while the
   * drag is live, and recompute in full once this goes empty again.
   */
  protected draggedNodeIds(): ReadonlySet<string> {
    const drag = this.#drag;
    if (drag.kind === 'node' && drag.moved) return new Set([drag.id]);
    if (drag.kind === 'group' && drag.moved) return new Set(drag.starts.keys());
    return EMPTY_IDS;
  }

  /** Every id in `ids` moves by the same delta. `key` only identifies the group for `isDraggingGroup`. */
  protected onGroupDragStart(event: PointerEvent, key: string, ids: readonly string[]): void {
    if (this.chromeless) return;
    if (event.button !== 0 || this.#drag.kind !== 'idle') return;
    const target = event.currentTarget;
    if (!(target instanceof HTMLElement) || ids.length === 0) return;
    const starts = new Map<string, LayoutPoint>();
    for (const id of ids) {
      const node = this.placedNode(id);
      if (node) starts.set(id, { x: node.x, y: node.y });
    }
    if (starts.size === 0) return;
    event.stopPropagation();
    this.#beginDrag(
      beginGroupDrag({
        key,
        pointerId: event.pointerId,
        target,
        starts,
        origin: { screenX: event.clientX, screenY: event.clientY },
      }),
      target,
      event.pointerId,
    );
  }

  /**
   * Pointer capture is engaged synchronously, before the method returns: a mouse
   * can leave a small node between two `pointermove` ticks, and losing that first
   * move would leave the drag state stuck forever.
   */
  #beginDrag(gesture: DragGesture, target: HTMLElement, pointerId: number): void {
    this.#drag = gesture;
    target.setPointerCapture(pointerId);
    target.addEventListener('pointermove', this.#onDragPointerMove);
    target.addEventListener('pointerup', this.#onDragPointerUp);
    target.addEventListener('pointercancel', this.#onDragPointerCancel);
    target.addEventListener('lostpointercapture', this.#onDragLostCapture);
  }

  readonly #onDragPointerMove = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    event.stopPropagation();
    const scale = this.viewport?.view().scale ?? 1;
    const next = updateDrag(drag, { screenX: event.clientX, screenY: event.clientY }, scale, DRAG_THRESHOLD_PX);
    if (next.kind === 'idle' || next === drag) return;
    if (!drag.moved && next.moved) next.target.style.userSelect = 'none';
    this.#drag = next;
    this.requestUpdate();
  };

  readonly #onDragPointerUp = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    event.stopPropagation();
    this.#endDrag(true);
  };

  readonly #onDragPointerCancel = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    event.stopPropagation();
    this.#endDrag(false);
  };

  /**
   * The browser can take pointer capture away mid-gesture (a context menu, an
   * OS-level gesture, devtools) without a `pointerup` or `pointercancel`, which
   * leaves the same stuck drag state. Never commits: a capture loss is never a
   * deliberate release.
   */
  readonly #onDragLostCapture = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    this.#endDrag(false);
  };

  #endDrag(commit: boolean): void {
    const drag = this.#drag;
    if (drag.kind === 'idle') return;
    const { target } = drag;
    target.removeEventListener('pointermove', this.#onDragPointerMove);
    target.removeEventListener('pointerup', this.#onDragPointerUp);
    target.removeEventListener('pointercancel', this.#onDragPointerCancel);
    target.removeEventListener('lostpointercapture', this.#onDragLostCapture);
    target.style.userSelect = '';
    this.#drag = IDLE_DRAG;
    if (commit && drag.moved) {
      if (drag.kind === 'node' && drag.preview !== null) {
        this.#positions.commit(drag.id, drag.preview);
        // The release still synthesizes a click on `id`'s node; `consumeDragClick` swallows it.
        this.#dragConsumeClick = true;
      } else if (drag.kind === 'group' && drag.preview !== null) {
        this.#positions.commitMany(drag.preview);
      }
    }
    this.requestUpdate();
  }
}
