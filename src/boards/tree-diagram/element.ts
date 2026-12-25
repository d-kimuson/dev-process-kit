import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { ElementActionStep } from '../../core/replay';
import type { CommentTargetOption, DraftAction } from '../../core/types';
import type { LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';

import { END_MARKERS } from '../../components/diagram/edge';
import { createEntityId } from '../../core/target';
import { treeLinkRouteId, type TreeLevel } from '../../lib/layout/tree';
import { presentCardLinkPaths, type CardLinkPathCache } from '../base/card-map/links';
import { BoardCanvasElement } from '../base/graph/element';
import {
  EMPTY_REACH,
  reach,
  tagStateMatches,
  type DiagramSelection,
  type GraphSelection,
  type Reach,
} from '../base/model';
import { diagramStyles } from '../base/styles';
import { placeTree, routePlacedTree } from './layout';
import { treeDiagramMessages } from './messages';
import {
  ADD_CHILD,
  MOVE_NODE,
  ancestorsOf,
  applyTreeElementAction,
  emptyTreeData,
  parseTreeData,
  visibleTree,
  type TreeData,
  type TreeNode,
} from './model';
import { LEGEND, legendItems, legendWidth, presentCanvas, presentDetail, type TreeCanvasView } from './present';
import { renderCanvas, type TreeHandlers } from './render/canvas';
import { treeDiagramStyles } from './styles';

/** The smallest zoom the tree opens at: below it a node's label no longer reads. */
const READABLE_SCALE = 0.6;
const PADDING = 48;

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

export class DpkBoardTreeDiagram extends BoardCanvasElement<TreeData> {
  protected boardName(): string {
    return 'tree-diagram';
  }

  static override styles: CSSResultGroup = [diagramStyles, treeDiagramStyles];

  #collapsed = new Set<string>();
  #seededFrom: TreeData | null = null;
  #fitted = false;
  #levels: readonly TreeLevel[] = [];
  #paths: CardLinkPathCache | null = null;
  /** The child being typed under a node; `failed` when no template recorded it. */
  #adding: { readonly parent: string; readonly label: string; readonly failed: boolean } | null = null;
  /** The node whose last move no template recorded. */
  #moveFailed: string | null = null;

  /** Folds or unfolds the nodes under `id`; a leaf has nothing to fold. */
  toggle(id: string, collapsed?: boolean): void {
    const node = this.items().nodes.find((item) => item.id === id);
    if (node === undefined || node.children.length === 0) return;
    const next = collapsed ?? !this.#collapsed.has(id);
    if (next === this.#collapsed.has(id)) return;
    if (next) {
      this.#collapsed.add(id);
      const selection = this.selection;
      if (selection?.kind === 'node' && ancestorsOf(this.items(), selection.id).includes(id)) this.select(null);
    } else {
      this.#collapsed.delete(id);
    }
    this.requestUpdate();
  }

  get collapsed(): readonly string[] {
    return [...this.#collapsed];
  }

  /** A selected cross-link is an `edge` selection, but its comment target reads `link`. */
  protected override commentRef(kind: string, ...ids: readonly string[]): string {
    return super.commentRef(kind === 'edge' ? 'link' : kind, ...ids);
  }

  protected override parseData(input: unknown): TreeData {
    return parseTreeData(input);
  }

  protected override emptyData(): TreeData {
    return emptyTreeData();
  }

  protected override reduceElementAction(data: TreeData, action: DraftAction): ElementActionStep<TreeData> | null {
    return applyTreeElementAction(treeDiagramMessages(this.locale), data, action);
  }

  protected override defaultHeading(): string {
    return treeDiagramMessages(this.locale).heading;
  }

  protected override emptyMessage(): string {
    return treeDiagramMessages(this.locale).empty;
  }

  protected override tagItems(): readonly (readonly string[])[] {
    return this.items().nodes.map((node) => node.tags);
  }

  protected override filtered(): TreeData {
    const tags = this.tagFilter;
    const matches = tags.active.length === 0 ? null : (node: TreeNode) => tagStateMatches(node.tags, tags);
    return visibleTree(this.items(), matches, this.#collapsed);
  }

  protected override layoutSignature(): string {
    const visible = this.filtered();
    return [
      visible.direction,
      visible.levels.join('/'),
      visible.nodes.map((node) => `${node.id}<${node.parent ?? ''}`).join(','),
      visible.links.map((link) => `${link.id}:${link.from}>${link.to}`).join(','),
      visible.nodes.some((node) => node.edgeLabel !== null) ? 'labels' : '',
    ].join('|');
  }

  protected override computePlacement(visible: TreeData): LayoutResult {
    const layout = placeTree(visible, this.figurePadding(PADDING));
    this.#levels = layout.levels;
    return layout;
  }

  protected override routePlacement(placement: LayoutResult, visible: TreeData): LayoutResult {
    return routePlacedTree(placement, visible, this.figurePadding(PADDING));
  }

  /**
   * Authored folding seeds the live state when new data arrives; replayed
   * element actions keep the reader's folding and view.
   */
  protected override refreshContent(): void {
    const authored = this.authoredItems();
    if (authored !== this.#seededFrom) {
      this.#seededFrom = authored;
      this.#collapsed = new Set(authored.nodes.filter((node) => node.collapsed).map((node) => node.id));
      this.#fitted = false;
      this.#adding = null;
      this.#moveFailed = null;
    }
    super.refreshContent();
  }

  protected override contentSize(): { readonly width: number; readonly height: number } | null {
    const size = super.contentSize();
    if (size === null) return null;
    const legend = this.#legendBox();
    if (legend === null) return size;
    return {
      width: Math.max(size.width, legend.x + legend.width + PADDING / 2),
      height: Math.max(size.height, legend.y + legend.height + PADDING / 2),
    };
  }

  /**
   * Opening at 100% from the top-left corner would hide most of a wide tree,
   * so fit it once and then leave the reader's view alone while they fold.
   */
  protected override initialView(): void {
    const viewport = this.viewport;
    if (viewport === null) return;
    if (this.#fitted) {
      viewport.apply();
      return;
    }
    this.#fitted = true;
    viewport.fit();
    const { scale } = viewport.view();
    if (scale < READABLE_SCALE) viewport.zoom(READABLE_SCALE / scale);
  }

  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    const label = (id: string) => items.nodes.find((node) => node.id === id)?.label ?? id;
    return [
      ...items.nodes.map((node) => ({ value: this.commentRef('node', node.id), label: node.label })),
      ...items.links.map((link) => ({
        value: this.commentRef('link', link.id),
        label: `${label(link.from)} → ${label(link.to)}${link.label === null ? '' : ` · ${link.label}`}`,
      })),
    ];
  }

  protected override hasSelection(selection: GraphSelection): boolean {
    const items = this.items();
    return selection.kind === 'node'
      ? items.nodes.some((node) => node.id === selection.id)
      : items.links.some((link) => link.id === selection.id);
  }

  /** A node's path to the root and its whole subtree, and the links that touch it. */
  protected override relations(selection: DiagramSelection, visible: TreeData): Reach {
    if (selection === null) return EMPTY_REACH;
    if (selection.kind === 'edge') {
      const link = visible.links.find((item) => item.id === selection.id);
      return link === undefined
        ? EMPTY_REACH
        : {
            nodes: new Map([
              [link.from, 1],
              [link.to, 1],
            ]),
            edges: new Set(),
          };
    }
    const below = reach(visible.edges, selection.id, 'outgoing', true);
    const above = reach(visible.edges, selection.id, 'incoming', true);
    const touching = visible.links.filter((link) => link.from === selection.id || link.to === selection.id);
    return {
      nodes: new Map([...below.nodes, ...above.nodes]),
      edges: new Set([...below.edges, ...above.edges, ...touching.map((link) => link.id)]),
    };
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: GraphSelection): CanvasDetail | null {
    return presentDetail(this.items(), selection, treeDiagramMessages(this.locale));
  }

  readonly #handlers: TreeHandlers = {
    edges: (content) => this.renderEdges(content),
    openNode: (id) => this.openSelection({ kind: 'node', id }),
    openLink: (id) => this.openSelection({ kind: 'edge', id }),
    nodeKey: (event, id) => this.#onNodeKey(event, id),
    nodeDragStart: (event, id) => this.onNodeDragStart(event, id),
    consumeDragClick: () => this.consumeDragClick(),
    toggleNode: (id) => this.toggle(id),
    startAdding: (parent) => this.#startAdding(parent),
    changeAdding: (parent, value) => {
      if (this.#adding?.parent === parent) this.#adding = { ...this.#adding, label: value, failed: false };
    },
    addKey: (event, parent) => this.#onAddKey(event, parent),
    moveUnder: (id, parent) => this.#move(id, parent, undefined),
    moveBy: (id, step) => {
      const node = this.items().nodes.find((item) => item.id === id);
      const parent = this.items().nodes.find((item) => item.id === node?.parent);
      if (node === undefined || parent === undefined) return;
      const index = parent.children.indexOf(id) + step;
      if (index < 0 || index >= parent.children.length) return;
      this.#move(id, parent.id, index);
    },
  };

  /** Visible nodes in tree order, the order Up and Down walk. */
  #treeOrder(): readonly string[] {
    return this.visible.nodes.map((node) => node.id);
  }

  /** The tree pattern's keys: Up/Down walk the visible order, Right/Left open, close or step in and out. */
  #onNodeKey(event: KeyboardEvent, id: string): void {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
    const node = this.items().nodes.find((item) => item.id === id);
    if (node === undefined) return;
    const order = this.#treeOrder();
    const index = order.indexOf(id);
    const open = node.children.length > 0 && !this.#collapsed.has(id);
    let next: string | null = null;
    switch (event.key) {
      case 'Enter':
      case ' ':
        this.openSelection({ kind: 'node', id });
        break;
      case 'ArrowDown':
        next = order[index + 1] ?? null;
        break;
      case 'ArrowUp':
        next = index > 0 ? (order[index - 1] ?? null) : null;
        break;
      case 'Home':
        next = order[0] ?? null;
        break;
      case 'End':
        next = order.at(-1) ?? null;
        break;
      case 'ArrowRight':
        if (node.children.length === 0) break;
        if (!open) this.toggle(id, false);
        else next = node.children[0] ?? null;
        break;
      case 'ArrowLeft':
        if (open) this.toggle(id, true);
        else next = node.parent;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (next !== null) this.#focusNode(next);
  }

  #focusNode(id: string): void {
    void this.updateComplete.then(() =>
      this.renderRoot.querySelector<HTMLElement>(`.tree-node[data-node="${CSS.escape(id)}"]`)?.focus(),
    );
  }

  /** The legend keeps below the drawing, flush with its left edge, so it never lies on a node or a line. */
  #legendBox(): Box | null {
    const visible = this.visible;
    const items = legendItems(
      this.items(),
      { ...this.items(), nodes: visible.nodes, links: this.#visibleLinks() },
      treeDiagramMessages(this.locale),
    );
    const placed = visible.nodes.flatMap((node) => {
      const box = this.placedNode(node.id);
      return box === undefined ? [] : [box];
    });
    if (items.length === 0 || placed.length === 0) return null;
    const routes = this.#visibleLinks().flatMap((link) => this.routeOf(treeLinkRouteId(link.id)));
    const bottom = Math.max(...placed.map((box) => box.y + box.height), ...routes.map((point) => point.y));
    return {
      x: Math.min(...placed.map((box) => box.x)),
      y: bottom + LEGEND.gap,
      width: legendWidth(items),
      height: LEGEND.height,
    };
  }

  #visibleLinks(): TreeData['links'] {
    const ids = new Set(this.visible.nodes.map((node) => node.id));
    return this.items().links.filter(
      (link) => ids.has(link.from) && ids.has(link.to) && this.filtered().links.includes(link),
    );
  }

  #canvasView(): TreeCanvasView {
    const items = this.items();
    const filtered = this.filtered();
    const ids = new Set(this.visible.nodes.map((node) => node.id));
    const visible: TreeData = {
      ...filtered,
      nodes: filtered.nodes.filter((node) => ids.has(node.id)),
      links: filtered.links.filter((link) => ids.has(link.from) && ids.has(link.to)),
    };
    const routes = new Map(visible.links.map((link) => [link.id, this.routeOf(treeLinkRouteId(link.id))] as const));
    const paths = presentCardLinkPaths({
      routes,
      dragging: this.draggedNodeIds().size > 0,
      cache: this.#paths,
      markers: new Map(visible.links.map((link) => [link.id, END_MARKERS.arrow] as const)),
    });
    this.#paths = paths.cache;
    const legend = this.#legendBox();
    const size = super.contentSize() ?? { width: 0, height: 0 };
    return presentCanvas({
      data: items,
      visible,
      collapsed: this.#collapsed,
      levels: this.#levels,
      world: size,
      adding: this.#adding,
      moveFailed: this.#moveFailed,
      selection: this.selection,
      drawn: paths.drawn,
      linkRoute: (id) => routes.get(id) ?? [],
      routeOf: (id) => this.routeOf(id),
      placed: (id) => this.placedNode(id),
      legend: legend === null ? null : { x: legend.x, y: legend.y },
      nodeState: (id) => this.nodeState(id),
      edgeState: (id) => this.edgeState(id),
      isDragging: (id) => this.isDraggingNode(id),
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
      m: treeDiagramMessages(this.locale),
    });
  }

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), this.#handlers);
  }

  #startAdding(parent: string): void {
    this.#adding = { parent, label: '', failed: false };
    this.requestUpdate();
    void this.updateComplete.then(() =>
      this.renderRoot.querySelector<HTMLInputElement>('.tree-actions input')?.focus(),
    );
  }

  #onAddKey(event: KeyboardEvent, parent: string): void {
    event.stopPropagation();
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.#adding = null;
      this.requestUpdate();
      this.#focusNode(parent);
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const label = this.#adding?.label.trim() ?? '';
    if (label.length === 0) return;
    // Labels are often not ASCII; the prefix keeps such ids readable (`node-2`).
    const id = createEntityId(
      `node ${label}`,
      this.items().nodes.map((node) => node.id),
    );
    const accepted = this.dispatchElementAction(ADD_CHILD, ['node', parent], { id, label });
    if (!accepted) {
      this.#adding = { parent, label, failed: true };
      this.requestUpdate();
      return;
    }
    // The template replayed the action synchronously: the node exists now.
    this.#adding = null;
    this.#collapsed.delete(parent);
    this.select({ kind: 'node', id });
    this.requestUpdate();
  }

  #move(id: string, parent: string, index: number | undefined): void {
    const accepted = this.dispatchElementAction(MOVE_NODE, ['node', id], {
      parent,
      ...(index === undefined ? {} : { index }),
    });
    this.#moveFailed = accepted ? null : id;
    if (accepted) {
      this.#collapsed.delete(parent);
      this.select({ kind: 'node', id });
    }
    this.requestUpdate();
  }
}
