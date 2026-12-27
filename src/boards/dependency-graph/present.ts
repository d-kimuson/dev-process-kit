import type { LayoutPoint, LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';
import type { DependencyGraphMessages } from './messages';
import type { DependencyData, DependencyDirection, DependencyLink, DependencyModule } from './model';

import { END_MARKERS, edgeSteps, type EdgeEndView, type EdgeSpec } from '../../components/diagram/edge';
import { jumpedPaths } from '../../lib/layout/line-jumps';
import { endFrame, stepsData, type PathStep } from '../../lib/layout/path-steps';
import { CORNER_RADIUS } from '../base/geometry';
import { classNames, type ElementState, type Reach } from '../base/model';
import { branchPoint } from './route';

/** Every dependency is a solid line ending in an arrowhead; the kind's colour comes from `--d-edge-line`. */
const DEPENDENCY_SPEC: EdgeSpec = { line: 'solid', start: null, end: END_MARKERS.arrow, flow: 'active' };

/** Paint order: a highlighted edge is drawn over the plain ones it shares a trunk with. */
const EDGE_KINDS = ['neutral', 'cycle', 'incoming', 'outgoing', 'selected'] as const;

type EdgeKind = (typeof EDGE_KINDS)[number];

export type DependencyToolbarView = {
  readonly directionLabel: string;
  readonly directions: readonly {
    readonly id: DependencyDirection;
    readonly label: string;
    readonly pressed: boolean;
  }[];
  readonly transitive: { readonly label: string; readonly pressed: boolean };
  readonly cycles: {
    readonly label: string;
    readonly pressed: boolean;
    readonly ariaLabel: string;
    readonly disabled: boolean;
  };
};

export const presentToolbar = (
  m: DependencyGraphMessages,
  state: {
    readonly direction: DependencyDirection;
    readonly transitive: boolean;
    readonly cyclesOnly: boolean;
    readonly cycles: number;
  },
): DependencyToolbarView => ({
  directionLabel: m.directionGroup,
  directions: (
    [
      ['outgoing', m.directionOutgoing],
      ['incoming', m.directionIncoming],
      ['both', m.directionBoth],
    ] as const
  ).map(([id, label]) => ({ id, label, pressed: state.direction === id })),
  transitive: { label: m.transitive, pressed: state.transitive },
  cycles: {
    label: m.cyclesCount(state.cycles),
    pressed: state.cyclesOnly,
    ariaLabel: m.cyclesToggleLabel(state.cycles),
    disabled: !state.cyclesOnly && state.cycles === 0,
  },
});

export type DependencyLegendView = {
  readonly direction: string;
  readonly outgoing: string;
  readonly incoming: string;
  readonly cycle: string;
};

export const presentLegend = (m: DependencyGraphMessages): DependencyLegendView => ({
  direction: m.legendDirection,
  outgoing: m.legendOutgoing,
  incoming: m.legendIncoming,
  cycle: m.legendCycle,
});

/** What the selection says about an edge wins over what the graph says about it. */
export const presentEdgeKind = (input: {
  readonly link: DependencyLink;
  readonly membership: ReadonlyMap<string, number>;
  readonly selection: { readonly kind: 'node' | 'edge'; readonly id: string } | null;
  readonly outgoing: Reach;
  readonly incoming: Reach;
  readonly isCycleEdge: (link: DependencyLink, membership: ReadonlyMap<string, number>) => boolean;
}): EdgeKind => {
  const { link, selection, membership } = input;
  if (selection !== null && selection.kind === 'edge' && selection.id === link.id) return 'selected';
  if (input.outgoing.edges.has(link.id)) return 'outgoing';
  if (input.incoming.edges.has(link.id)) return 'incoming';
  if (input.isCycleEdge(link, membership)) return 'cycle';
  return 'neutral';
};

export type DependencyDrawnLink = { readonly d: string; readonly end: EdgeEndView | null };

export type DependencyPathCache = {
  readonly signature: string;
  readonly byId: ReadonlyMap<string, string>;
};

/**
 * `bundle: link.from` keeps edges that leave one module from jumping each
 * other. Memoised by route signature, so a selection, which only changes
 * classes, reuses its own paths; mid-drag the lines draw plain.
 */
export const presentDrawn = (input: {
  readonly links: readonly DependencyLink[];
  readonly routeOf: (id: string) => readonly LayoutPoint[];
  readonly dragging: boolean;
  readonly cache: DependencyPathCache | null;
}): { readonly cache: DependencyPathCache | null; readonly drawn: ReadonlyMap<string, DependencyDrawnLink> } => {
  const lines = new Map<string, readonly PathStep[]>();
  const ends = new Map<string, EdgeEndView>();
  const bundles = new Map<string, string>();
  for (const link of input.links) {
    const route = input.routeOf(link.id);
    lines.set(link.id, edgeSteps(route, DEPENDENCY_SPEC, { radius: CORNER_RADIUS }));
    bundles.set(link.id, link.from);
    if (route.length >= 2) ends.set(link.id, { side: 'end', marker: END_MARKERS.arrow, frame: endFrame(route, 'end') });
  }
  const assemble = (data: ReadonlyMap<string, string>): ReadonlyMap<string, DependencyDrawnLink> =>
    new Map([...data].map(([id, d]) => [id, { d, end: ends.get(id) ?? null }] as const));
  if (input.dragging) {
    return {
      cache: null,
      drawn: assemble(new Map([...lines].map(([id, steps]) => [id, stepsData(steps)] as const))),
    };
  }
  const signature = [...lines].map(([id, steps]) => `${id}:${stepsData(steps)}`).join('|');
  if (input.cache?.signature === signature) return { cache: input.cache, drawn: assemble(input.cache.byId) };
  const jumped = jumpedPaths(lines, new Set(lines.keys()), {
    clearance: END_MARKERS.arrow.reach,
    bundle: (id) => bundles.get(id) ?? null,
  });
  return { cache: { signature, byId: jumped }, drawn: assemble(jumped) };
};

export type DependencyEdgeView = {
  readonly id: string;
  readonly className: string;
  readonly target: string;
  readonly title: string;
  readonly d: string;
  readonly end: EdgeEndView | null;
  readonly ariaLabel: string;
  readonly junction: LayoutPoint | null;
};

export type DependencyNodeView = {
  readonly id: string;
  readonly className: string;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly selected: boolean;
  readonly ariaLabel: string;
  readonly titleText: string;
  readonly layer: string;
  readonly name: string;
  readonly path: string;
  readonly cyclic: boolean;
  readonly cycleBadge: string;
};

export type DependencyCanvasView = {
  readonly edges: readonly DependencyEdgeView[];
  readonly nodes: readonly DependencyNodeView[];
};

export type DependencySource = {
  readonly data: DependencyData;
  readonly visible: DependencyData;
  readonly membership: ReadonlyMap<string, number>;
  readonly outgoing: Reach;
  readonly incoming: Reach;
  readonly selection: { readonly kind: 'node' | 'edge'; readonly id: string } | null;
  readonly drawn: ReadonlyMap<string, DependencyDrawnLink>;
  readonly routeOf: (id: string) => readonly LayoutPoint[];
  readonly placed: (id: string) => { readonly x: number; readonly y: number } | undefined;
  readonly nodeState: (id: string) => ElementState;
  readonly edgeState: (id: string) => ElementState;
  readonly isDragging: (id: string) => boolean;
  readonly isCycleEdge: (link: DependencyLink, membership: ReadonlyMap<string, number>) => boolean;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
  readonly m: DependencyGraphMessages;
  readonly layout: LayoutResult | null;
};

const elementClass = (state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string =>
  classNames(...extra, state.selected && 'is-selected', state.related && 'is-related', state.dimmed && 'is-dimmed');

export const presentCanvas = (source: DependencySource): DependencyCanvasView => {
  const { m, visible, membership } = source;
  const name = (id: string) => visible.nodes.find((node) => node.id === id)?.name ?? id;
  const routesBySource = new Map<string, (readonly LayoutPoint[])[]>();
  const edges = visible.edges
    .map((link) => {
      const route = source.routeOf(link.id);
      const siblings = routesBySource.get(link.from) ?? [];
      routesBySource.set(link.from, [...siblings, route]);
      return {
        link,
        junction: branchPoint(route, siblings),
        kind: presentEdgeKind({
          link,
          membership,
          selection: source.selection,
          outgoing: source.outgoing,
          incoming: source.incoming,
          isCycleEdge: source.isCycleEdge,
        }),
      };
    })
    .sort((a, b) => EDGE_KINDS.indexOf(a.kind) - EDGE_KINDS.indexOf(b.kind))
    .map(({ link, junction, kind }): DependencyEdgeView => {
      const state = source.edgeState(link.id);
      const body = source.drawn.get(link.id);
      return {
        id: link.id,
        className: elementClass(
          state,
          'd-edge',
          'dep-edge',
          `is-${kind}`,
          (kind === 'outgoing' || kind === 'incoming' || state.selected) && 'is-flowing',
        ),
        target: source.commentRef('edge', link.id),
        title: [link.contract, link.description].filter((value) => value !== null).join('\n') || link.id,
        d: body?.d ?? '',
        end: body?.end ?? null,
        ariaLabel: m.edgeLabel(name(link.from), name(link.to)),
        junction,
      };
    });
  return {
    edges,
    nodes: visible.nodes.flatMap((node) => {
      const placed = source.placed(node.id);
      if (placed === undefined) return [];
      const state = source.nodeState(node.id);
      const cyclic = membership.has(node.id);
      return [
        {
          id: node.id,
          className: elementClass(
            state,
            'd-node',
            'dep-module',
            cyclic && 'is-cyclic',
            source.outgoing.nodes.has(node.id) && 'is-dependency',
            source.incoming.nodes.has(node.id) && 'is-dependent',
            source.isDragging(node.id) && 'is-dragging',
          ),
          grillQuestions: source.questionsOf(node),
          target: source.commentRef('node', node.id),
          x: placed.x,
          y: placed.y,
          width: node.width,
          height: node.height,
          selected: state.selected,
          ariaLabel: cyclic ? m.cyclicSuffix(node.name) : node.name,
          titleText: [node.path ?? node.name, node.description].filter((value) => value !== null).join('\n'),
          layer: node.layer ?? '',
          name: node.name,
          path: node.path ?? '',
          cyclic,
          cycleBadge: m.cycleBadge,
        },
      ];
    }),
  };
};

export const presentDetail = (
  data: DependencyData,
  selection: { readonly kind: 'node' | 'edge'; readonly id: string },
  m: DependencyGraphMessages,
): CanvasDetail | null => {
  const name = (id: string) => data.nodes.find((node) => node.id === id)?.name ?? id;
  if (selection.kind === 'node') {
    const module: DependencyModule | undefined = data.nodes.find((candidate) => candidate.id === selection.id);
    if (module === undefined) return null;
    return {
      kind: m.node,
      name: module.name,
      fields: [
        { label: m.detailPath, value: module.path },
        { label: m.detailLayer, value: module.layer },
        { label: m.detailDescription, value: module.description },
      ],
    };
  }
  const link = data.edges.find((candidate) => candidate.id === selection.id);
  if (link === undefined) return null;
  return {
    kind: m.edge,
    name: m.edgeLabel(name(link.from), name(link.to)),
    fields: [
      { label: m.detailFrom, value: name(link.from) },
      { label: m.detailTo, value: name(link.to) },
      { label: m.detailContract, value: link.contract },
      { label: m.detailDescription, value: link.description },
    ],
  };
};

export const presentCommentLabel = (data: DependencyData, id: string): string =>
  data.nodes.find((node) => node.id === id)?.name ?? id;

export { presentEdgeKind as edgeKindOf };
