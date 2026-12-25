import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';
import type { LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';

import { openingCorner } from '../../lib/layout/viewport';
import { boundaryTitleBox, rateLinkLabels } from '../base/card-map/labels';
import { presentCardLinkPaths, type CardLinkPathCache } from '../base/card-map/links';
import { withFacingRoutes, type RoutedLinks } from '../base/card-map/route';
import { BoardCanvasElement } from '../base/graph/element';
import { EMPTY_REACH, reach, type DiagramSelection, type GraphSelection, type Reach } from '../base/model';
import { diagramStyles } from '../base/styles';
import { architectureMapMessages } from './messages';
import {
  boundaryBoxes,
  emptyArchitectureData,
  parseArchitectureData,
  type ArchitectureData,
  type BoundaryBox,
} from './model';
import { presentCanvas, presentDetail, presentToolbar, type ArchCanvasView } from './present';
import { renderCanvas, renderToolbar, type ArchHandlers } from './render/canvas';
import { architectureStyles } from './styles';

/** Room around the cards: a boundary frame, its title, and two lanes for links going round it. */
const MAP_PADDING = 72;

export class DpkBoardArchitectureMap extends BoardCanvasElement<ArchitectureData> {
  protected boardName(): string {
    return 'architecture-map';
  }

  static override styles: CSSResultGroup = [diagramStyles, architectureStyles];

  #showBoundaries = true;
  /** Jumped paths keyed by route signature; a selection reuses them. */
  #paths: CardLinkPathCache | null = null;

  protected override parseData(input: unknown): ArchitectureData {
    return parseArchitectureData(input);
  }

  protected override emptyData(): ArchitectureData {
    return emptyArchitectureData();
  }

  protected override defaultHeading(): string {
    return architectureMapMessages(this.locale).heading;
  }

  protected override emptyMessage(): string {
    return architectureMapMessages(this.locale).empty;
  }

  protected override get layoutMode(): 'fixed' {
    return 'fixed';
  }

  protected override layoutOptions(): { readonly padding: number } {
    // A boundary frame reaches about 45px above its cards, so this padding is
    // frame room, not a blank band: a chrome-less figure keeps it too.
    return { padding: MAP_PADDING };
  }

  /**
   * Routed from `routePlacement`, so a card the reader dragged gets the same
   * route as the computed layout (see `./route.ts`).
   */
  protected override routePlacement(placement: LayoutResult, visible: ArchitectureData): LayoutResult {
    const positions = new Map(placement.nodes.map((node) => [node.id, node] as const));
    const placed = visible.nodes.flatMap((node) => {
      const position = positions.get(node.id);
      return position ? [{ ...node, position: { x: position.x, y: position.y } }] : [];
    });
    const frames = boundaryBoxes(placed, this.items().boundaries).map((box) => ({
      box,
      title: boundaryTitleBox(box, box.boundary.label),
    }));
    const cards = placement.nodes.map((node) => ({ x: node.x, y: node.y, width: node.width, height: node.height }));
    const titles = frames.map((frame) => frame.title);
    const boxes = frames.map((frame) => frame.box);
    const labels = new Map(
      visible.edges.flatMap((link) => (link.label === null ? [] : [[link.id, link.label] as const])),
    );
    // A label left lying on another link or on a border asks the router for a lane with more room.
    const rate = (routed: RoutedLinks) => {
      const routes = [...routed].map(([id, points]) => ({ id, points }));
      const labelled = routes.flatMap((route) => {
        const label = labels.get(route.id);
        return label === undefined ? [] : [{ ...route, label }];
      });
      return [...rateLinkLabels(labelled, { cards, titles, frames: boxes, routes })].map(([link, placed]) => ({
        link,
        penalty: placed.crossing.length + placed.borders + (placed.covering ? 1 : 0),
        crossing: placed.crossing,
      }));
    };
    return withFacingRoutes(placement, visible.edges, { frames, ...(labels.size === 0 ? {} : { rate }) });
  }

  protected override isEmpty(): boolean {
    return this.visible.nodes.length === 0;
  }

  protected override contentSize(): { readonly width: number; readonly height: number } | null {
    const size = super.contentSize();
    if (size === null) return null;
    const boxes = this.#boundaryBoxes();
    if (boxes.length === 0) return size;
    return {
      width: Math.max(size.width, ...boxes.map((box) => box.x + box.width)),
      height: Math.max(size.height, ...boxes.map((box) => box.y + box.height)),
    };
  }

  /**
   * Services sit where the author put them, so one far down the left must not
   * open the map on empty space: it opens on what the first screenful shows.
   */
  protected override initialView(): void {
    const nodes = this.visible.nodes.flatMap((node) => {
      const placed = this.placedNode(node.id);
      return placed ? [placed] : [];
    });
    const canvas = this.renderRoot.querySelector('dpk-dialog-panel')?.shadowRoot?.querySelector('[part~="canvas"]');
    const corner = openingCorner([...nodes, ...this.#boundaryBoxes()], canvas?.clientHeight ?? 0);
    this.viewport?.reset(corner ?? undefined);
  }

  protected override relations(selection: DiagramSelection, visible: ArchitectureData): Reach {
    if (selection === null || selection.kind !== 'node') return EMPTY_REACH;
    const outgoing = reach(visible.edges, selection.id, 'outgoing', false);
    const incoming = reach(visible.edges, selection.id, 'incoming', false);
    return {
      nodes: new Map([...outgoing.nodes, ...incoming.nodes]),
      edges: new Set([...outgoing.edges, ...incoming.edges]),
    };
  }

  /** Service names and a `from → to` summary, not raw ids, so "Review comment" reads like the map does. */
  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    const name = (id: string) => items.nodes.find((node) => node.id === id)?.name ?? id;
    return [
      ...items.nodes.map((service) => ({ value: this.commentRef('node', service.id), label: service.name })),
      ...items.edges.map((link) => ({
        value: this.commentRef('edge', link.id),
        label: `${name(link.from)} → ${name(link.to)}${link.label === null ? '' : ` · ${link.label}`}`,
      })),
    ];
  }

  protected override renderToolbarActions(): TemplateResult {
    return renderToolbar(presentToolbar(architectureMapMessages(this.locale), this.#showBoundaries), this.#handlers);
  }

  readonly #handlers: ArchHandlers = {
    edges: (content) => this.renderEdges(content),
    toggleBoundaries: () => {
      this.#showBoundaries = !this.#showBoundaries;
      this.requestUpdate();
    },
    openNode: (id) => this.openSelection({ kind: 'node', id }),
    openEdge: (id) => this.openSelection({ kind: 'edge', id }),
    nodeDragStart: (event, id) => this.onNodeDragStart(event, id),
    consumeDragClick: () => this.consumeDragClick(),
  };

  #boundaryBoxes(): readonly BoundaryBox[] {
    const placed = this.visible.nodes.flatMap((node) => {
      const position = this.placedNode(node.id);
      return position ? [{ ...node, position: { x: position.x, y: position.y } }] : [];
    });
    return boundaryBoxes(placed, this.items().boundaries);
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: GraphSelection): CanvasDetail | null {
    return presentDetail(this.items(), selection, architectureMapMessages(this.locale));
  }

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), this.#handlers);
  }

  #canvasView(): ArchCanvasView {
    const items = this.items();
    const visible = this.visible;
    const data: ArchitectureData = { ...items, nodes: visible.nodes, edges: visible.edges };
    const routes = new Map(visible.edges.map((link) => [link.id, this.routeOf(link.id)] as const));
    const paths = presentCardLinkPaths({ routes, dragging: this.draggedNodeIds().size > 0, cache: this.#paths });
    this.#paths = paths.cache;
    return presentCanvas({
      data,
      boundaries: this.#boundaryBoxes(),
      routes,
      drawn: paths.drawn,
      showBoundaries: this.#showBoundaries,
      placed: (id) => this.placedNode(id),
      nodeState: (id) => this.nodeState(id),
      edgeState: (id) => this.edgeState(id),
      isDragging: (id) => this.isDraggingNode(id),
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
      m: architectureMapMessages(this.locale),
    });
  }
}
