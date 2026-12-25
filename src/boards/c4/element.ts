import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';
import type { LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';

import { END_MARKERS, type EndMarker } from '../../components/diagram/edge';
import { openingCorner } from '../../lib/layout/viewport';
import { boundaryBoxes } from '../base/card-map/frames';
import { boundaryTitleBox, rateLinkLabels } from '../base/card-map/labels';
import { presentCardLinkPaths, type CardLinkPathCache } from '../base/card-map/links';
import { withFacingRoutes, type RoutedLinks } from '../base/card-map/route';
import { BoardCanvasElement } from '../base/graph/element';
import { EMPTY_REACH, reach, type DiagramSelection, type GraphSelection, type Reach } from '../base/model';
import { diagramStyles } from '../base/styles';
import { c4Messages } from './messages';
import { emptyC4Data, parseC4Data, type C4Data } from './model';
import {
  LEGEND,
  boundaryTitle,
  legendItems,
  legendWidth,
  presentCanvas,
  presentDetail,
  presentToolbar,
  relationshipDetail,
  type C4BoundaryBox,
  type C4CanvasView,
} from './present';
import { renderCanvas, renderToolbar, type C4Handlers } from './render/canvas';
import { c4Styles } from './styles';

/** Room around the cards: a boundary frame, its title, and two lanes for relationships going round it. */
const MAP_PADDING = 72;

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

export class DpkBoardC4 extends BoardCanvasElement<C4Data> {
  protected boardName(): string {
    return 'c4';
  }

  static override styles: CSSResultGroup = [diagramStyles, c4Styles];

  #showBoundaries = true;
  /** Jumped paths keyed by route signature; a selection reuses them. */
  #paths: CardLinkPathCache | null = null;

  protected override parseData(input: unknown): C4Data {
    return parseC4Data(input);
  }

  protected override emptyData(): C4Data {
    return emptyC4Data();
  }

  protected override defaultHeading(): string {
    return c4Messages(this.locale).heading;
  }

  protected override emptyMessage(): string {
    return c4Messages(this.locale).empty;
  }

  protected override get layoutMode(): 'fixed' {
    return 'fixed';
  }

  protected override layoutOptions(): { readonly padding: number } {
    return { padding: MAP_PADDING };
  }

  /** Routed from `routePlacement`, so a card the reader dragged gets the same route as the authored layout. */
  protected override routePlacement(placement: LayoutResult, visible: C4Data): LayoutResult {
    const positions = new Map(placement.nodes.map((node) => [node.id, node] as const));
    const placed = visible.nodes.flatMap((node) => {
      const position = positions.get(node.id);
      return position ? [{ ...node, position: { x: position.x, y: position.y } }] : [];
    });
    const frames = boundaryBoxes(placed, this.items().boundaries).map((box) => ({
      box,
      title: boundaryTitleBox(box, boundaryTitle(box.boundary)),
    }));
    const cards = placement.nodes.map((node) => ({ x: node.x, y: node.y, width: node.width, height: node.height }));
    const titles = frames.map((frame) => frame.title);
    const boxes = frames.map((frame) => frame.box);
    const labels = new Map(visible.edges.map((edge) => [edge.id, edge] as const));
    // A label left lying on another relationship or on a border asks the router for a lane with more room.
    const rate = (routed: RoutedLinks) => {
      const routes = [...routed].map(([id, points]) => ({ id, points }));
      const labelled = routes.flatMap((route) => {
        const edge = labels.get(route.id);
        if (edge === undefined) return [];
        const detail = relationshipDetail(edge);
        return [{ ...route, label: edge.label, ...(detail === null ? {} : { detail }) }];
      });
      return [...rateLinkLabels(labelled, { cards, titles, frames: boxes, routes })].map(([link, label]) => ({
        link,
        penalty: label.crossing.length + label.borders + (label.covering ? 1 : 0),
        crossing: label.crossing,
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
    const extents: Box[] = [...this.#boundaryBoxes()];
    const legend = this.#legendBox();
    if (legend !== null) extents.push({ ...legend, height: legend.height + MAP_PADDING / 2 });
    if (extents.length === 0) return size;
    return {
      width: Math.max(size.width, ...extents.map((box) => box.x + box.width)),
      height: Math.max(size.height, ...extents.map((box) => box.y + box.height)),
    };
  }

  /** Elements sit where the author put them, so the diagram opens on what the first screenful shows. */
  protected override initialView(): void {
    const canvas = this.renderRoot.querySelector('dpk-dialog-panel')?.shadowRoot?.querySelector('[part~="canvas"]');
    const corner = openingCorner(this.#placedCards(), canvas?.clientHeight ?? 0);
    this.viewport?.reset(corner ?? undefined);
  }

  protected override relations(selection: DiagramSelection, visible: C4Data): Reach {
    if (selection === null || selection.kind !== 'node') return EMPTY_REACH;
    const outgoing = reach(visible.edges, selection.id, 'outgoing', false);
    const incoming = reach(visible.edges, selection.id, 'incoming', false);
    return {
      nodes: new Map([...outgoing.nodes, ...incoming.nodes]),
      edges: new Set([...outgoing.edges, ...incoming.edges]),
    };
  }

  /** Element names and a `from → to · purpose` summary, so "Review comment" reads like the diagram does. */
  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    const name = (id: string) => items.nodes.find((node) => node.id === id)?.name ?? id;
    return [
      ...items.nodes.map((element) => ({ value: this.commentRef('node', element.id), label: element.name })),
      ...items.edges.map((edge) => ({
        value: this.commentRef('edge', edge.id),
        label: `${name(edge.from)} → ${name(edge.to)} · ${edge.label}`,
      })),
    ];
  }

  protected override renderToolbarActions(): TemplateResult | typeof nothing {
    return renderToolbar(presentToolbar(this.items(), c4Messages(this.locale), this.#showBoundaries), this.#handlers);
  }

  readonly #handlers: C4Handlers = {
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

  #boundaryBoxes(): readonly C4BoundaryBox[] {
    const placed = this.visible.nodes.flatMap((node) => {
      const position = this.placedNode(node.id);
      return position ? [{ ...node, position: { x: position.x, y: position.y } }] : [];
    });
    return boundaryBoxes(placed, this.items().boundaries);
  }

  #placedCards(): Box[] {
    const nodes = this.visible.nodes.flatMap((node) => {
      const placed = this.placedNode(node.id);
      return placed ? [{ x: placed.x, y: placed.y, width: node.width, height: node.height }] : [];
    });
    return [...nodes, ...(this.#showBoundaries ? this.#boundaryBoxes() : [])];
  }

  /** The legend keeps below the drawing, flush with its left edge, so it never lies on a card or a line. */
  #legendBox(): Box | null {
    const items = legendItems(this.visible, c4Messages(this.locale));
    const cards = this.#placedCards();
    if (items.length === 0 || cards.length === 0) return null;
    const routes = this.visible.edges.flatMap((edge) => this.routeOf(edge.id));
    const bottom = Math.max(...cards.map((box) => box.y + box.height), ...routes.map((point) => point.y));
    return {
      x: Math.min(...cards.map((box) => box.x)),
      y: bottom + LEGEND.gap,
      width: legendWidth(items),
      height: LEGEND.height,
    };
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: GraphSelection): CanvasDetail | null {
    return presentDetail(this.items(), selection, c4Messages(this.locale));
  }

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), this.#handlers);
  }

  #canvasView(): C4CanvasView {
    const items = this.items();
    const visible = this.visible;
    const data: C4Data = { ...items, nodes: visible.nodes, edges: visible.edges };
    const routes = new Map(visible.edges.map((edge) => [edge.id, this.routeOf(edge.id)] as const));
    const markers = new Map<string, EndMarker>(
      visible.edges.flatMap((edge) => (edge.interface === null ? [] : [[edge.id, END_MARKERS.circle] as const])),
    );
    const paths = presentCardLinkPaths({
      routes,
      dragging: this.draggedNodeIds().size > 0,
      cache: this.#paths,
      markers,
    });
    this.#paths = paths.cache;
    const legend = this.#legendBox();
    return presentCanvas({
      data,
      boundaries: this.#boundaryBoxes(),
      routes,
      drawn: paths.drawn,
      showBoundaries: this.#showBoundaries,
      legend: legend === null ? null : { x: legend.x, y: legend.y },
      placed: (id) => this.placedNode(id),
      nodeState: (id) => this.nodeState(id),
      edgeState: (id) => this.edgeState(id),
      isDragging: (id) => this.isDraggingNode(id),
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
      m: c4Messages(this.locale),
    });
  }
}
