import type { LayoutPoint, LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';
import type { StateDiagramMessages } from './messages';
import type { StateDiagramData, StateNode, StateTransition } from './model';

import { END_MARKERS, edgeSteps, lineStyleClass, type EdgeEndView, type EdgeSpec } from '../../components/diagram/edge';
import { jumpedPaths } from '../../lib/layout/line-jumps';
import { endFrame, stepsData, type PathStep } from '../../lib/layout/path-steps';
import { CORNER_RADIUS } from '../base/geometry';
import { classNames, routeLabelPoint, type ElementState } from '../base/model';
import { stateLabelPoint, stateLabelSize } from './route';

/** Solid and arrowed; dashed and flowing come from the state classes. */
const TRANSITION_SPEC: EdgeSpec = { line: 'solid', start: null, end: END_MARKERS.arrow, flow: 'active' };

/**
 * A transition's jump raises where another transition crosses it: the arrow
 * tip needs 10px kept straight, the start needs none.
 */
const JUMP_CLEARANCE = { start: 0, end: 10 } as const;

export type StatePathCache = {
  readonly signature: string;
  readonly paths: ReadonlyMap<string, string>;
};

/**
 * Memoised by route signature, so a selection (which only changes classes)
 * reuses its paths, and so does a drag once the routes settle. Mid-drag the
 * lines draw plain rather than redo every crossing per pointer move.
 */
export const presentPaths = (input: {
  readonly edges: readonly StateTransition[];
  readonly routeOf: (id: string) => readonly LayoutPoint[];
  readonly dragging: boolean;
  readonly cache: StatePathCache | null;
}): { readonly cache: StatePathCache | null; readonly paths: ReadonlyMap<string, string> } => {
  const lines = new Map<string, readonly PathStep[]>(
    input.edges.map((edge) => [edge.id, edgeSteps(input.routeOf(edge.id), TRANSITION_SPEC, { radius: CORNER_RADIUS })]),
  );
  if (input.dragging) {
    return {
      cache: null,
      paths: new Map([...lines].map(([id, steps]) => [id, stepsData(steps)] as const)),
    };
  }
  const signature = [...lines].map(([id, steps]) => `${id}:${stepsData(steps)}`).join('|');
  if (input.cache?.signature === signature) return { cache: input.cache, paths: input.cache.paths };
  const paths = jumpedPaths(lines, new Set(lines.keys()), { clearance: JUMP_CLEARANCE });
  return { cache: { signature, paths }, paths };
};

export type StateNameOf = (id: string) => string;

export const nameOf = (nodes: readonly StateNode[], id: string): string =>
  nodes.find((node) => node.id === id)?.name ?? id;

export const transitionTooltip = (edge: StateTransition): string =>
  [edge.guard, edge.effect].filter((value) => value !== null).join('\n') || edge.title;

export type StateTransitionView = {
  readonly id: string;
  readonly className: string;
  readonly title: string;
  readonly d: string;
  readonly ends: readonly EdgeEndView[];
  readonly ariaLabel: string;
};

export type StateNodeView = {
  readonly id: string;
  readonly className: string;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly selected: boolean;
  readonly titleText: string;
  readonly name: string;
  readonly code: string | null;
  readonly initial: boolean;
  readonly terminal: boolean;
};

export type StateLabelView = {
  readonly id: string;
  readonly className: string;
  readonly x: number;
  readonly y: number;
  readonly maxWidth: number;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly titleText: string;
  readonly title: string;
};

export type StateCanvasView = {
  readonly transitions: readonly StateTransitionView[];
  readonly states: readonly StateNodeView[];
  readonly labels: readonly StateLabelView[];
};

export type StateSource = {
  readonly data: StateDiagramData;
  readonly visible: StateDiagramData;
  readonly paths: ReadonlyMap<string, string>;
  readonly layout: LayoutResult | null;
  readonly routeOf: (id: string) => readonly LayoutPoint[];
  readonly placed: (id: string) => { readonly x: number; readonly y: number } | undefined;
  readonly nodeState: (id: string) => ElementState;
  readonly edgeState: (id: string) => ElementState;
  readonly isDragging: (id: string) => boolean;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
  readonly m: StateDiagramMessages;
};

const elementClass = (state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string =>
  classNames(...extra, state.selected && 'is-selected', state.related && 'is-related', state.dimmed && 'is-dimmed');

const endOf = (points: readonly LayoutPoint[]): EdgeEndView | null => {
  if (points.length < 2) return null;
  return { side: 'end', marker: END_MARKERS.arrow, frame: endFrame(points, 'end') };
};

export const presentCanvas = (source: StateSource): StateCanvasView => {
  const { m, data, visible } = source;
  return {
    transitions: visible.edges.map((edge): StateTransitionView => {
      const state = source.edgeState(edge.id);
      const points = source.routeOf(edge.id);
      const end = endOf(points);
      return {
        id: edge.id,
        className: elementClass(
          state,
          'd-edge',
          'state-edge',
          edge.kind === 'exception' && 'is-exception',
          lineStyleClass(edge.kind === 'exception' ? 'dashed' : 'solid'),
          (state.related || state.selected) && 'is-flowing',
        ),
        title: transitionTooltip(edge),
        d: source.paths.get(edge.id) ?? '',
        ends: end === null ? [] : [end],
        ariaLabel: m.transitionLabel(nameOf(data.nodes, edge.from), nameOf(data.nodes, edge.to), edge.title),
      };
    }),
    states: visible.nodes.flatMap((node) => {
      const placed = source.placed(node.id);
      if (placed === undefined) return [];
      const state = source.nodeState(node.id);
      return [
        {
          id: node.id,
          className: elementClass(
            state,
            'd-node',
            'state-node',
            `is-${node.kind}`,
            source.isDragging(node.id) && 'is-dragging',
          ),
          grillQuestions: source.questionsOf(node),
          target: source.commentRef('node', node.id),
          x: placed.x,
          y: placed.y,
          width: node.width,
          height: node.height,
          selected: state.selected,
          titleText: node.description ?? node.name,
          name: node.name,
          code: node.code,
          initial: node.kind === 'initial',
          terminal: node.kind === 'terminal',
        },
      ];
    }),
    labels: visible.edges.map((edge): StateLabelView => {
      const point = stateLabelPoint(source.layout, edge.id) ?? routeLabelPoint(source.routeOf(edge.id));
      return {
        id: edge.id,
        className: elementClass(source.edgeState(edge.id), 'state-label', edge.kind === 'exception' && 'is-exception'),
        x: point.x,
        y: point.y,
        maxWidth: stateLabelSize(edge.title).width,
        grillQuestions: source.questionsOf(edge),
        target: source.commentRef('edge', edge.id),
        titleText: transitionTooltip(edge),
        title: edge.title,
      };
    }),
  };
};

export const presentDetail = (
  data: StateDiagramData,
  selection: { readonly kind: 'node' | 'edge'; readonly id: string },
  m: StateDiagramMessages,
): CanvasDetail | null => {
  if (selection.kind === 'node') {
    const node = data.nodes.find((candidate) => candidate.id === selection.id);
    if (node === undefined) return null;
    return {
      kind: m.node,
      name: node.name,
      fields: [
        { label: m.detailCode, value: node.code },
        { label: m.detailDescription, value: node.description },
      ],
    };
  }
  const edge = data.edges.find((candidate) => candidate.id === selection.id);
  if (edge === undefined) return null;
  return {
    kind: m.edge,
    name: edge.title,
    fields: [
      { label: m.detailFrom, value: nameOf(data.nodes, edge.from) },
      { label: m.detailTo, value: nameOf(data.nodes, edge.to) },
      { label: m.detailGuard, value: edge.guard },
      { label: m.detailEffect, value: edge.effect },
    ],
  };
};
