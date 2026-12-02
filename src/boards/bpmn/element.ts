import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';
import type { LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/detail-fields';

import { BoardCanvasElement } from '../base/element';
import { EMPTY_REACH, tagStateMatches, type DiagramSelection, type GraphSelection, type Reach } from '../base/model';
import { diagramStyles } from '../base/styles';
import { CORNER_RADIUS } from '../base/view';
import { bpmnPlacement, type BpmnBands, type BpmnLayout } from './layout';
import { bpmnMessages } from './messages';
import { emptyBpmnData, parseBpmnData, type BpmnData } from './model';
import { nameOf, nodeName, presentCanvas, presentDetail, presentFlowPaths, type BpmnCanvasView } from './present';
import { renderCanvas, type BpmnHandlers } from './render/canvas';
import { withBpmnRoutes } from './route';
import { bpmnStyles } from './styles';

/** Jumped flow paths per drawn layout, so a selection reuses them. */
const PATHS = new WeakMap<LayoutResult, ReadonlyMap<string, string>>();

const EMPTY_BANDS: BpmnBands = { pools: [], contentLeft: 0 };

export class DpkBoardBpmn extends BoardCanvasElement<BpmnData> {
  protected boardName(): string {
    return 'bpmn';
  }

  static override styles: CSSResultGroup = [diagramStyles, bpmnStyles];

  #bands: BpmnBands = EMPTY_BANDS;

  get bands(): BpmnBands {
    return this.#bands;
  }

  protected override parseData(input: unknown): BpmnData {
    return parseBpmnData(input);
  }

  protected override emptyData(): BpmnData {
    return emptyBpmnData();
  }

  protected override defaultHeading(): string {
    return bpmnMessages(this.locale).heading;
  }

  protected override emptyMessage(): string {
    return bpmnMessages(this.locale).empty;
  }

  protected override computePlacement(visible: BpmnData): LayoutResult {
    const layout: BpmnLayout = bpmnPlacement(visible);
    this.#bands = layout.bands;
    return layout.placement;
  }

  protected override routePlacement(placement: LayoutResult, visible: BpmnData): LayoutResult {
    return withBpmnRoutes(placement, visible, this.#bands);
  }

  /** Pools and lanes always stay; the tag filter hides elements and the flows that would dangle. */
  protected override filtered(): BpmnData {
    const items = this.items();
    const tags = this.tagFilter;
    if (tags.active.length === 0) return items;
    const nodes = items.nodes.filter((node) => tagStateMatches(node.tags, tags));
    const visible = new Set(nodes.map((node) => node.id));
    const pools = new Set(items.pools.map((pool) => pool.id));
    const shown = (id: string): boolean => visible.has(id) || pools.has(id);
    return { ...items, nodes, edges: items.edges.filter((flow) => shown(flow.from) && shown(flow.to)) };
  }

  protected override layoutSignature(): string {
    const data = this.filtered();
    return JSON.stringify({
      pools: data.pools.map((pool) => [pool.id, pool.lanes.map((lane) => lane.id)]),
      lanes: data.nodes.map((node) => `${node.id}:${node.lane ?? ''}`),
      labels: data.edges.filter((flow) => flow.label !== null).map((flow) => `${flow.id}:${(flow.label ?? '').length}`),
    });
  }

  protected override relations(selection: DiagramSelection, visible: BpmnData): Reach {
    if (selection === null || selection.kind !== 'node') return EMPTY_REACH;
    const nodeIds = new Set(visible.nodes.map((node) => node.id));
    const nodes = new Map<string, number>();
    const edges = new Set<string>();
    for (const flow of visible.edges) {
      if (flow.from !== selection.id && flow.to !== selection.id) continue;
      edges.add(flow.id);
      const other = flow.from === selection.id ? flow.to : flow.from;
      if (nodeIds.has(other) && other !== selection.id) nodes.set(other, 1);
    }
    return { nodes, edges };
  }

  #m() {
    return bpmnMessages(this.locale);
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: GraphSelection): CanvasDetail | null {
    return presentDetail(this.items(), selection, this.#m());
  }

  protected override commentItems(): readonly CommentTargetOption[] {
    const data = this.items();
    const m = this.#m();
    return [
      ...data.nodes.map((node) => ({ value: this.commentRef('node', node.id), label: nodeName(node, m) })),
      ...data.edges.map((flow) => ({
        value: this.commentRef('edge', flow.id),
        label: `${nameOf(data, flow.from, m)} → ${nameOf(data, flow.to, m)} · ${m.flowKind(flow.kind)}${flow.label === null ? '' : ` (${flow.label})`}`,
      })),
      ...data.pools.map((pool) => ({ value: this.commentRef('pool', pool.id), label: pool.name })),
      ...data.pools.flatMap((pool) =>
        pool.lanes.map((lane) => ({
          value: this.commentRef('lane', lane.id),
          label: m.laneLabel(pool.name, lane.name),
        })),
      ),
    ];
  }

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), this.#handlers);
  }

  readonly #handlers: BpmnHandlers = {
    edges: (content) => this.renderEdges(content),
    openNode: (id) => this.openSelection({ kind: 'node', id }),
    openEdge: (id) => this.openSelection({ kind: 'edge', id }),
    openComment: (target) => this.openComment(target),
  };

  #canvasView(): BpmnCanvasView {
    const items = this.items();
    const visible = this.visible;
    return presentCanvas({
      data: items,
      visible: { ...items, nodes: visible.nodes, edges: visible.edges },
      bands: this.#bands,
      layout: this.layout,
      paths: this.#paths(),
      routeOf: (id) => this.routeOf(id),
      nodeState: (id) => this.nodeState(id),
      edgeState: (id) => this.edgeState(id),
      placed: (id) => this.placedNode(id),
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
      m: this.#m(),
    });
  }

  #paths(): ReadonlyMap<string, string> {
    const layout = this.layout;
    if (layout === null) return new Map();
    const cached = PATHS.get(layout);
    if (cached !== undefined) return cached;
    const dragging = this.draggedNodeIds().size > 0;
    const result = presentFlowPaths({
      layout,
      flows: this.visible.edges,
      nodes: this.items().nodes,
      nodeOf: (id) => this.items().nodes.find((node) => node.id === id),
      routeOf: (id) => this.routeOf(id),
      dragging,
      radius: CORNER_RADIUS,
    });
    if (!dragging) PATHS.set(layout, result);
    return result;
  }
}
