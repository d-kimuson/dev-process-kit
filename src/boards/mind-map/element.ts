import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { ElementActionStep } from '../../core/replay';
import type { CommentTargetOption, DraftAction } from '../../core/types';
import type { LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';

import { createEntityId } from '../../core/target';
import { BoardCanvasElement } from '../base/graph/element';
import { reach, tagStateMatches, type DiagramSelection, type GraphSelection, type Reach } from '../base/model';
import { diagramStyles } from '../base/styles';
import { layoutMindMap } from './layout';
import { mindMapMessages } from './messages';
import {
  ADD_TOPIC,
  ancestorsOf,
  emptyMindMapData,
  parseMindMapData,
  applyMindMapElementAction,
  visibleMindMap,
  type MindMapData,
  type MindMapNode,
} from './model';
import { presentCanvas, presentDetail, type MindMapCanvasView } from './present';
import { renderCanvas, type MindMapHandlers } from './render/canvas';
import { mindMapStyles } from './styles';

/** The smallest zoom the map opens at: below it a topic's label no longer reads. */
const READABLE_SCALE = 0.6;

export class DpkBoardMindMap extends BoardCanvasElement<MindMapData> {
  protected boardName(): string {
    return 'mind-map';
  }

  static override styles: CSSResultGroup = [diagramStyles, mindMapStyles];

  #collapsed = new Set<string>();
  #seededFrom: MindMapData | null = null;
  #fitted = false;
  /** The subtopic being typed under a topic; `failed` when no template recorded it. */
  #adding: { readonly parent: string; readonly label: string; readonly failed: boolean } | null = null;

  toggle(id: string, collapsed?: boolean): void {
    const node = this.items().nodes.find((item) => item.id === id);
    if (node === undefined || node.children.length === 0) return;
    const next = collapsed ?? !this.#collapsed.has(id);
    if (next === this.#collapsed.has(id)) return;
    if (next) {
      this.#collapsed.add(id);
      const selection = this.selection;
      if (selection !== null && ancestorsOf(this.items(), selection.id).includes(id)) this.select(null);
    } else {
      this.#collapsed.delete(id);
    }
    this.requestUpdate();
  }

  get collapsed(): readonly string[] {
    return [...this.#collapsed];
  }

  protected override parseData(input: unknown): MindMapData {
    return parseMindMapData(input);
  }

  protected override emptyData(): MindMapData {
    return emptyMindMapData();
  }

  protected override reduceElementAction(
    data: MindMapData,
    action: DraftAction,
  ): ElementActionStep<MindMapData> | null {
    return applyMindMapElementAction(mindMapMessages(this.locale), data, action);
  }

  protected override defaultHeading(): string {
    return mindMapMessages(this.locale).heading;
  }

  protected override emptyMessage(): string {
    return mindMapMessages(this.locale).empty;
  }

  protected override filtered(): MindMapData {
    const tags = this.tagFilter;
    const matches = tags.active.length === 0 ? null : (node: MindMapNode) => tagStateMatches(node.tags, tags);
    return visibleMindMap(this.items(), matches, this.#collapsed);
  }

  protected override layoutSignature(): string {
    return this.filtered()
      .nodes.map((node) => `${node.id}<${node.parent ?? ''}:${node.side ?? ''}`)
      .join(',');
  }

  protected override computePlacement(visible: MindMapData): LayoutResult {
    return layoutMindMap(visible, { padding: this.figurePadding(40) });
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
    }
    super.refreshContent();
  }

  /**
   * Opening at 100% from the top-left corner would hide half the map, so fit it
   * once and then leave the reader's view alone while they fold and filter.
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
    return this.items().nodes.map((node) => ({ value: this.commentRef('node', node.id), label: node.label }));
  }

  protected override hasSelection(selection: { readonly kind: string; readonly id: string }): boolean {
    return selection.kind === 'node' && this.items().nodes.some((node) => node.id === selection.id);
  }

  protected override relations(selection: DiagramSelection, visible: MindMapData): Reach {
    if (selection === null || selection.kind !== 'node') return { nodes: new Map(), edges: new Set() };
    const below = reach(visible.edges, selection.id, 'outgoing', true);
    const above = reach(visible.edges, selection.id, 'incoming', true);
    return {
      nodes: new Map([...below.nodes, ...above.nodes]),
      edges: new Set([...below.edges, ...above.edges]),
    };
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: GraphSelection): CanvasDetail | null {
    return presentDetail(this.items(), selection, mindMapMessages(this.locale));
  }

  readonly #handlers: MindMapHandlers = {
    edges: (content) => this.renderEdges(content),
    openTopic: (id) => this.openSelection({ kind: 'node', id }),
    nodeDragStart: (event, id) => this.onNodeDragStart(event, id),
    consumeDragClick: () => this.consumeDragClick(),
    toggleTopic: (id) => this.toggle(id),
    startAdding: (parent) => this.#startAdding(parent),
    changeAdding: (parent, value) => {
      if (this.#adding?.parent === parent) this.#adding = { ...this.#adding, label: value, failed: false };
    },
    addKey: (event, parent) => this.#onAddKey(event, parent),
  };

  #canvasView(): MindMapCanvasView {
    const visible = this.filtered();
    return presentCanvas({
      data: this.items(),
      visible,
      collapsed: this.#collapsed,
      adding: this.#adding,
      selection: this.selection?.kind === 'node' ? { kind: 'node', id: this.selection.id } : null,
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
      m: mindMapMessages(this.locale),
    });
  }

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), this.#handlers);
  }
  #startAdding(parent: string): void {
    this.#adding = { parent, label: '', failed: false };
    this.requestUpdate();
    void this.updateComplete.then(() =>
      this.renderRoot.querySelector<HTMLInputElement>('.mind-actions input')?.focus(),
    );
  }

  #onAddKey(event: KeyboardEvent, parent: string): void {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.#adding = null;
      this.requestUpdate();
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const label = this.#adding?.label.trim() ?? '';
    if (label.length === 0) return;
    // Labels are often not ASCII; the prefix keeps such ids readable (`topic-2`).
    const id = createEntityId(
      `topic ${label}`,
      this.items().nodes.map((node) => node.id),
    );
    const accepted = this.dispatchElementAction(ADD_TOPIC, ['node', parent], { id, label });
    if (!accepted) {
      this.#adding = { parent, label, failed: true };
      this.requestUpdate();
      return;
    }
    // The template replayed the action synchronously: the topic exists now.
    this.#adding = null;
    this.#collapsed.delete(parent);
    this.select({ kind: 'node', id });
    this.requestUpdate();
  }
}
