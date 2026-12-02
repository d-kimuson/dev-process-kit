import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';
import type { LayoutOptions, LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/detail-fields';

import { BoardCanvasElement } from '../base/element';
import { EMPTY_REACH, reach, type DiagramSelection, type GraphSelection, type Reach } from '../base/model';
import { diagramStyles } from '../base/styles';
import { CORNER_RADIUS } from '../base/view';
import { stateDiagramMessages } from './messages';
import { emptyStateData, hasAuthoredPositions, parseStateData, type StateDiagramData } from './model';
import {
  nameOf,
  presentCanvas,
  presentDetail,
  presentPaths,
  type StateCanvasView,
  type StatePathCache,
} from './present';
import { renderCanvas, type StateHandlers } from './render/canvas';
import { stateLabelSize, withStateRoutes } from './route';
import { stateDiagramStyles } from './styles';

/** Room around the states for what is drawn outside them: self transitions, their labels, outer lanes. */
const CANVAS_PADDING = 72;
const NODE_SPACING = 56;
/** Gap between two ranks: the widest label plus the line that has to stay visible beside it. */
const LAYER_SPACING = { min: 112, max: 240, besideLabel: 72 } as const;

export class DpkBoardStateDiagram extends BoardCanvasElement<StateDiagramData> {
  protected boardName(): string {
    return 'state-diagram';
  }

  static override styles: CSSResultGroup = [diagramStyles, stateDiagramStyles];

  /**
   * Keyed by route, not by the layout object: the base element rebuilds the
   * layout on every override, so a drag would miss a layout-keyed cache.
   */
  #jumps: StatePathCache | null = null;

  protected override parseData(input: unknown): StateDiagramData {
    return parseStateData(input);
  }

  protected override emptyData(): StateDiagramData {
    return emptyStateData();
  }

  protected override defaultHeading(): string {
    return stateDiagramMessages(this.locale).heading;
  }

  protected override emptyMessage(): string {
    return stateDiagramMessages(this.locale).empty;
  }

  /** Transitions carry the tags here, so the filter decides which states exist. */
  protected override get tagDimension(): 'edge' {
    return 'edge';
  }

  protected override get layoutMode(): 'fixed' | 'layered' {
    return hasAuthoredPositions(this.filtered().nodes) ? 'fixed' : 'layered';
  }

  protected override layoutOptions(): LayoutOptions {
    if (this.layoutMode === 'fixed') return { padding: this.figurePadding(CANVAS_PADDING) };
    const widest = Math.max(0, ...this.filtered().edges.map((edge) => stateLabelSize(edge.title).width));
    return {
      nodeSpacing: NODE_SPACING,
      layerSpacing: Math.min(LAYER_SPACING.max, Math.max(LAYER_SPACING.min, widest + LAYER_SPACING.besideLabel)),
      padding: this.figurePadding(CANVAS_PADDING),
    };
  }

  /**
   * Transitions are routed by this board's own router (see `./route.ts`), from
   * `routePlacement` so a dragged placement gets the same route.
   */
  protected override routePlacement(placement: LayoutResult, visible: StateDiagramData): LayoutResult {
    return withStateRoutes(placement, visible.edges);
  }

  protected override relations(selection: DiagramSelection, visible: StateDiagramData): Reach {
    if (selection === null || selection.kind !== 'node') return EMPTY_REACH;
    const outgoing = reach(visible.edges, selection.id, 'outgoing', false);
    const incoming = reach(visible.edges, selection.id, 'incoming', false);
    return {
      nodes: new Map([...outgoing.nodes, ...incoming.nodes]),
      edges: new Set([...outgoing.edges, ...incoming.edges]),
    };
  }

  /** State and transition names, not raw ids, so "Review comment" reads like the diagram does. */
  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    return [
      ...items.nodes.map((node) => ({ value: this.commentRef('node', node.id), label: node.name })),
      ...items.edges.map((edge) => ({
        value: this.commentRef('edge', edge.id),
        label: `${nameOf(items.nodes, edge.from)} → ${nameOf(items.nodes, edge.to)} · ${edge.title}`,
      })),
    ];
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: GraphSelection): CanvasDetail | null {
    return presentDetail(this.items(), selection, stateDiagramMessages(this.locale));
  }

  readonly #handlers: StateHandlers = {
    edges: (content) => this.renderEdges(content),
    openNode: (id) => this.openSelection({ kind: 'node', id }),
    openEdge: (id) => this.openSelection({ kind: 'edge', id }),
    nodeDragStart: (event, id) => this.onNodeDragStart(event, id),
    consumeDragClick: () => this.consumeDragClick(),
  };

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), this.#handlers);
  }

  #canvasView(): StateCanvasView {
    const items = this.items();
    const visible = this.visible;
    return presentCanvas({
      data: items,
      visible: { ...items, nodes: visible.nodes, edges: visible.edges },
      paths: this.#paths(),
      layout: this.layout,
      routeOf: (id) => this.routeOf(id),
      placed: (id) => this.placedNode(id),
      nodeState: (id) => this.nodeState(id),
      edgeState: (id) => this.edgeState(id),
      isDragging: (id) => this.isDraggingNode(id),
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
      m: stateDiagramMessages(this.locale),
    });
  }

  #paths(): ReadonlyMap<string, string> {
    const result = presentPaths({
      edges: this.visible.edges,
      routeOf: (id) => this.routeOf(id),
      dragging: this.draggedNodeIds().size > 0,
      cache: this.#jumps,
      radius: CORNER_RADIUS,
    });
    this.#jumps = result.cache;
    return result.paths;
  }
}
