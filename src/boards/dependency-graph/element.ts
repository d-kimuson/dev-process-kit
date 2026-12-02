import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';
import type { LayoutOptions, LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/detail-fields';

import { BoardCanvasElement } from '../base/element';
import {
  cycleMembership,
  findCycles,
  isCycleEdge,
  EMPTY_REACH,
  reach,
  tagStateMatches,
  type DiagramSelection,
  type GraphSelection,
  type Reach,
} from '../base/model';
import { diagramStyles } from '../base/styles';
import { CORNER_RADIUS } from '../base/view';
import { dependencyGraphMessages } from './messages';
import {
  emptyDependencyData,
  parseDependencyData,
  type DependencyData,
  type DependencyDirection,
  type DependencyModule,
} from './model';
import {
  presentCanvas,
  presentCommentLabel,
  presentDetail,
  presentDrawn,
  presentLegend,
  presentToolbar,
  type DependencyCanvasView,
  type DependencyDrawnLink,
  type DependencyPathCache,
} from './present';
import { renderCanvas, renderLegend, renderToolbar, type DependencyHandlers } from './render/canvas';
import { withDependencyRoutes } from './route';
import { dependencyStyles } from './styles';

export class DpkBoardDependencyGraph extends BoardCanvasElement<DependencyData> {
  protected boardName(): string {
    return 'dependency-graph';
  }

  static override styles: CSSResultGroup = [diagramStyles, dependencyStyles];

  #direction: DependencyDirection = 'both';
  #transitive = false;
  #cyclesOnly = false;
  #allCycles: readonly (readonly string[])[] = [];
  #outgoing: Reach = EMPTY_REACH;
  #incoming: Reach = EMPTY_REACH;
  #routed: { readonly key: string; readonly placement: LayoutResult } | null = null;
  /** Jumped paths keyed by route signature; a selection reuses them. */
  #paths: DependencyPathCache | null = null;

  protected override parseData(input: unknown): DependencyData {
    return parseDependencyData(input);
  }

  protected override emptyData(): DependencyData {
    return emptyDependencyData();
  }

  protected override defaultHeading(): string {
    return dependencyGraphMessages(this.locale).heading;
  }

  protected override emptyMessage(): string {
    const m = dependencyGraphMessages(this.locale);
    return this.#cyclesOnly ? m.emptyCycles : m.emptyModules;
  }

  protected override layoutOptions(): LayoutOptions {
    return { nodeSpacing: 60, layerSpacing: 132, padding: this.figurePadding(48) };
  }

  /** Routed once per arrangement: a render that moved nothing (a selection, a hover) reuses the routes. */
  protected override routePlacement(placement: LayoutResult, visible: DependencyData): LayoutResult {
    const key = JSON.stringify([
      placement.nodes.map((node) => [node.id, node.x, node.y, node.width, node.height]),
      visible.edges.map((edge) => [edge.id, edge.from, edge.to]),
    ]);
    if (this.#routed?.key !== key) this.#routed = { key, placement: withDependencyRoutes(placement, visible.edges) };
    return this.#routed.placement;
  }

  protected override relations(selection: DiagramSelection, _visible: DependencyData): Reach {
    if (selection === null || selection.kind !== 'node') return EMPTY_REACH;
    return {
      nodes: new Map([...this.#outgoing.nodes, ...this.#incoming.nodes]),
      edges: new Set([...this.#outgoing.edges, ...this.#incoming.edges]),
    };
  }

  /** Module names and a `from → to` summary, not raw ids, so "Review comment" reads like the graph does. */
  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    return [
      ...items.nodes.map((node) => ({ value: this.commentRef('node', node.id), label: node.name })),
      ...items.edges.map((link) => ({
        value: this.commentRef('edge', link.id),
        label: `${presentCommentLabel(items, link.from)} → ${presentCommentLabel(items, link.to)}`,
      })),
    ];
  }

  /** Cycles are computed over the tag-filtered graph, before the cycle filter. */
  protected override refreshContent(): void {
    const items = this.items();
    const tags = this.tagFilter;
    const nodes = items.nodes.filter((node) => tagStateMatches(node.tags, tags));
    const ids = new Set(nodes.map((node) => node.id));
    const edges = items.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to));
    this.#allCycles = findCycles(
      nodes.map((node) => node.id),
      edges,
    );
    const selection = this.selection;
    this.#outgoing =
      selection !== null && selection.kind === 'node' && this.#direction !== 'incoming'
        ? reach(edges, selection.id, 'outgoing', this.#transitive)
        : EMPTY_REACH;
    this.#incoming =
      selection !== null && selection.kind === 'node' && this.#direction !== 'outgoing'
        ? reach(edges, selection.id, 'incoming', this.#transitive)
        : EMPTY_REACH;
    super.refreshContent();
  }

  protected override matchesFilter(node: DependencyModule): boolean {
    if (!this.#cyclesOnly) return true;
    return cycleMembership(this.#allCycles).has(node.id);
  }

  protected override filtered(): DependencyData {
    const visible = super.filtered();
    if (!this.#cyclesOnly) return visible;
    const membership = cycleMembership(this.#allCycles);
    const edges = visible.edges.filter((edge) => isCycleEdge(edge, membership));
    const ids = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
    return { nodes: visible.nodes.filter((node) => ids.has(node.id)), edges };
  }

  protected override renderToolbarActions(): TemplateResult {
    return renderToolbar(
      presentToolbar(dependencyGraphMessages(this.locale), {
        direction: this.#direction,
        transitive: this.#transitive,
        cyclesOnly: this.#cyclesOnly,
        cycles: this.#allCycles.length,
      }),
      this.#handlers,
    );
  }

  protected override renderLegend(): TemplateResult {
    return renderLegend(presentLegend(dependencyGraphMessages(this.locale)));
  }

  readonly #handlers: DependencyHandlers = {
    edges: (content) => this.renderEdges(content),
    setDirection: (direction) => this.#setDirection(direction),
    toggleTransitive: () => {
      this.#transitive = !this.#transitive;
      this.requestUpdate();
    },
    toggleCycles: () => {
      this.#cyclesOnly = !this.#cyclesOnly;
      this.requestUpdate();
    },
    openNode: (id) => this.openSelection({ kind: 'node', id }),
    openEdge: (id) => this.openSelection({ kind: 'edge', id }),
    nodeDragStart: (event, id) => this.onNodeDragStart(event, id),
    consumeDragClick: () => this.consumeDragClick(),
  };

  #setDirection(direction: DependencyDirection): void {
    this.#direction = direction;
    this.requestUpdate();
  }

  /**
   * `bundle: link.from` keeps edges that leave one module from jumping each
   * other. Memoised by route signature, so a hover or a selection, which only
   * changes classes, reuses its own paths; mid-drag the lines draw plain.
   */
  #drawn(): ReadonlyMap<string, DependencyDrawnLink> {
    const result = presentDrawn({
      links: this.visible.edges,
      routeOf: (id) => this.routeOf(id),
      dragging: this.draggedNodeIds().size > 0,
      cache: this.#paths,
      radius: CORNER_RADIUS,
    });
    this.#paths = result.cache;
    return result.drawn;
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: GraphSelection): CanvasDetail | null {
    return presentDetail(this.items(), selection, dependencyGraphMessages(this.locale));
  }

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), this.#handlers);
  }

  #canvasView(): DependencyCanvasView {
    const items = this.items();
    const visible = this.visible;
    const membership = cycleMembership(this.#allCycles);
    return presentCanvas({
      data: items,
      visible: { ...items, nodes: visible.nodes, edges: visible.edges },
      membership,
      outgoing: this.#outgoing,
      incoming: this.#incoming,
      selection: this.selection,
      drawn: this.#drawn(),
      routeOf: (id) => this.routeOf(id),
      placed: (id) => this.placedNode(id),
      nodeState: (id) => this.nodeState(id),
      edgeState: (id) => this.edgeState(id),
      isDragging: (id) => this.isDraggingNode(id),
      isCycleEdge,
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
      m: dependencyGraphMessages(this.locale),
      layout: this.layout,
    });
  }
}
