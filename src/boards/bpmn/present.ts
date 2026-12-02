import type { LayoutPoint, LayoutResult } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';
import type { BpmnBands } from './layout';
import type { BpmnMessages } from './messages';
import type { BpmnData, BpmnFlow, BpmnNode } from './model';

import {
  edgeSteps,
  lineStyleClass,
  type EdgeEndView,
  type EdgeSpec,
  type EndMarker,
} from '../../components/diagram/edge';
import { jumpedPaths } from '../../lib/layout/line-jumps';
import { endFrame, stepsData, type PathStep } from '../../lib/layout/path-steps';
import { CORNER_RADIUS } from '../base/geometry';
import { classNames, type ElementState } from '../base/model';
import { flowSpec } from './markers';
import { bpmnFlowLabelPoint, bpmnNodeLabelBox } from './route';
import { externalLabel, linesAreShortened } from './shapes';

/** Pools cycle through this many hues (`--bpmn-hue-<n>` in `styles.ts`). */
export const POOL_HUES = 5;

export const kindName = (node: BpmnNode, m: BpmnMessages): string => {
  if (node.kind === 'event') return m.eventKind(node.event, node.trigger);
  if (node.kind === 'task') return m.taskKind(node.task);
  if (node.kind === 'subprocess') return m.subprocessKind();
  if (node.kind === 'gateway') return m.gatewayKind(node.gateway);
  if (node.kind === 'dataObject') return m.dataObjectKind();
  return m.annotationKind();
};

export const nodeName = (node: BpmnNode, m: BpmnMessages): string => {
  if (node.kind === 'annotation') return node.text;
  return node.name ?? kindName(node, m);
};

/** A node's name, else the pool's, else the raw id. */
export const nameOf = (data: BpmnData, id: string, m: BpmnMessages): string => {
  const node = data.nodes.find((candidate) => candidate.id === id);
  if (node !== undefined) return nodeName(node, m);
  return data.pools.find((pool) => pool.id === id)?.name ?? id;
};

export const placeName = (data: BpmnData, node: BpmnNode, m: BpmnMessages): string | null => {
  for (const pool of data.pools) {
    const lane = pool.lanes.find((candidate) => candidate.id === node.lane);
    if (lane !== undefined) return m.laneLabel(pool.name, lane.name);
  }
  return data.pools.find((pool) => pool.id === node.pool)?.name ?? null;
};

export const presentDetail = (
  data: BpmnData,
  selection: { readonly kind: 'node' | 'edge'; readonly id: string },
  m: BpmnMessages,
): CanvasDetail | null => {
  if (selection.kind === 'node') {
    const node = data.nodes.find((candidate) => candidate.id === selection.id);
    if (node === undefined) return null;
    return {
      kind: m.node,
      name: nodeName(node, m),
      fields: [
        { label: m.detailKind, value: kindName(node, m) },
        { label: m.detailLane, value: placeName(data, node, m) },
        { label: m.detailDescription, value: node.description },
      ],
    };
  }
  const flow = data.edges.find((candidate) => candidate.id === selection.id);
  if (flow === undefined) return null;
  const kind = m.flowKind(flow.kind);
  return {
    kind: m.edge,
    name: flow.label ?? kind,
    fields: [
      { label: m.detailKind, value: flow.isDefault ? m.defaultFlow(kind) : kind },
      { label: m.detailFrom, value: nameOf(data, flow.from, m) },
      { label: m.detailTo, value: nameOf(data, flow.to, m) },
      { label: m.detailCondition, value: flow.condition === flow.label ? null : flow.condition },
    ],
  };
};

export const presentFlowPaths = (input: {
  readonly layout: LayoutResult;
  readonly flows: readonly BpmnFlow[];
  readonly nodes: readonly BpmnNode[];
  readonly nodeOf: (id: string) => BpmnNode | undefined;
  readonly routeOf: (id: string) => readonly LayoutPoint[];
  readonly dragging: boolean;
}): ReadonlyMap<string, string> => {
  void input.layout;
  const specs = new Map(input.flows.map((flow) => [flow.id, flowSpec(flow, input.nodeOf(flow.from) ?? null)] as const));
  const plain = new Map<string, readonly PathStep[]>(
    input.flows.map((flow) => [
      flow.id,
      edgeSteps(input.routeOf(flow.id), specs.get(flow.id) ?? flowSpec(flow, null), { radius: CORNER_RADIUS }),
    ]),
  );
  if (input.dragging) return new Map([...plain].map(([id, steps]) => [id, stepsData(steps)] as const));
  return jumpedPaths(plain, new Set(plain.keys()), {
    clearance: (id) => {
      const spec = specs.get(id);
      return { start: spec?.start?.reach ?? 0, end: spec?.end?.reach ?? 0 };
    },
  });
};

export type BpmnPoolView = {
  readonly id: string;
  readonly className: string;
  readonly hue: string;
  readonly top: number;
  readonly height: number;
  readonly name: string;
  readonly target: string;
  readonly grillQuestions: string | null;
  readonly lanes: readonly BpmnLaneView[];
};

export type BpmnLaneView = {
  readonly id: string;
  readonly top: number;
  readonly height: number;
  readonly name: string;
  readonly target: string;
  readonly grillQuestions: string | null;
};

export type BpmnBandsView = {
  readonly width: number;
  readonly pools: readonly BpmnPoolView[];
};

export type BpmnFlowView = {
  readonly id: string;
  readonly className: string;
  readonly title: string;
  readonly d: string;
  readonly ends: readonly EdgeEndView[];
  readonly flow: boolean;
  readonly ariaLabel: string;
  readonly grillQuestions: string | null;
};

export type BpmnNodeView = {
  readonly id: string;
  readonly className: string;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly ariaLabel: string | null;
  readonly selected: boolean;
  readonly titleText: string;
  readonly label: string | null;
  readonly annotationLines: readonly string[] | null;
  /** The whole annotation when its drawn lines end in an ellipsis. */
  readonly annotationFullText: string | null;
  readonly node: BpmnNode;
};

export type BpmnNodeLabelView = {
  readonly id: string;
  readonly className: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly titleText: string;
  readonly lines: readonly string[];
  /** The whole name when the drawn lines end in an ellipsis. */
  readonly fullText: string | null;
};

export type BpmnFlowLabelView = {
  readonly id: string;
  readonly className: string;
  readonly x: number;
  readonly y: number;
  readonly target: string;
  readonly titleText: string;
  readonly label: string;
};

export type BpmnCanvasView = {
  readonly bands: BpmnBandsView | null;
  readonly flows: readonly BpmnFlowView[];
  readonly nodes: readonly BpmnNodeView[];
  readonly nodeLabels: readonly BpmnNodeLabelView[];
  readonly flowLabels: readonly BpmnFlowLabelView[];
};

export type BpmnSource = {
  readonly data: BpmnData;
  readonly visible: BpmnData;
  readonly bands: BpmnBands;
  readonly layout: LayoutResult | null;
  readonly paths: ReadonlyMap<string, string>;
  readonly routeOf: (id: string) => readonly LayoutPoint[];
  readonly nodeState: (id: string) => ElementState;
  readonly edgeState: (id: string) => ElementState;
  readonly placed: (id: string) => { readonly x: number; readonly y: number } | undefined;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
  readonly m: BpmnMessages;
};

const elementClass = (state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string =>
  classNames(...extra, state.selected && 'is-selected', state.related && 'is-related', state.dimmed && 'is-dimmed');

const end = (points: readonly LayoutPoint[], side: 'start' | 'end', marker: EndMarker): EdgeEndView => ({
  side,
  marker,
  frame: endFrame(points, side),
});

export const presentBands = (source: BpmnSource): BpmnBandsView | null => {
  if (source.layout === null) return null;
  const lanesOf = (pool: BpmnBands['pools'][number]): readonly BpmnLaneView[] =>
    pool.lanes.map((lane) => ({
      id: lane.id,
      top: lane.y - pool.y,
      height: lane.height,
      name: lane.name,
      target: source.commentRef('lane', lane.id),
      grillQuestions: lane.questions === undefined ? null : source.questionsOf(lane),
    }));
  return {
    width: source.layout.width,
    pools: source.bands.pools.map((pool, index) => ({
      id: pool.id,
      className: pool.blackBox ? 'bpmn-pool is-black-box' : 'bpmn-pool',
      hue: `--bpmn-hue-${index % POOL_HUES}`,
      top: pool.y,
      height: pool.height,
      name: pool.name,
      target: source.commentRef('pool', pool.id),
      grillQuestions: pool.questions === undefined ? null : source.questionsOf(pool),
      lanes: lanesOf(pool),
    })),
  };
};

export const presentCanvas = (source: BpmnSource): BpmnCanvasView => {
  const { m, data, visible } = source;
  const specOf = (flow: BpmnFlow): EdgeSpec => flowSpec(flow, data.nodes.find((node) => node.id === flow.from) ?? null);
  return {
    bands: presentBands(source),
    flows: visible.edges.map((flow) => {
      const state = source.edgeState(flow.id);
      const points = source.routeOf(flow.id);
      const spec = specOf(flow);
      const ends: EdgeEndView[] = [];
      if (spec.start !== null && points.length >= 2) ends.push(end(points, 'start', spec.start));
      if (spec.end !== null && points.length >= 2) ends.push(end(points, 'end', spec.end));
      return {
        id: flow.id,
        className: elementClass(
          state,
          'd-edge',
          'bpmn-flow',
          `is-${flow.kind}`,
          lineStyleClass(spec.line),
          state.related && 'is-flowing',
        ),
        title: flow.condition ?? flow.label ?? m.flowKind(flow.kind),
        d: source.paths.get(flow.id) ?? '',
        ends,
        flow: spec.flow === 'active',
        ariaLabel: m.flowLabel(m.flowKind(flow.kind), nameOf(data, flow.from, m), nameOf(data, flow.to, m), flow.label),
        grillQuestions: flow.questions === undefined ? null : source.questionsOf(flow),
      };
    }),
    nodes: visible.nodes.flatMap((node) => {
      const placed = source.placed(node.id);
      if (placed === undefined) return [];
      const state = source.nodeState(node.id);
      const label = node.name ?? (node.kind === 'annotation' ? node.text : kindName(node, m));
      const named = node.kind === 'event' || node.kind === 'gateway' || node.kind === 'dataObject';
      return [
        {
          id: node.id,
          className: elementClass(
            state,
            'd-node',
            'bpmn-node',
            `is-${node.kind}`,
            node.kind === 'task' && node.task !== 'none' && 'has-icon',
          ),
          grillQuestions: source.questionsOf(node),
          target: source.commentRef('node', node.id),
          x: placed.x,
          y: placed.y,
          width: node.width,
          height: node.height,
          ariaLabel: named ? `${label} (${kindName(node, m)})` : null,
          selected: state.selected,
          titleText: node.description ?? label,
          label: node.kind === 'task' || node.kind === 'subprocess' ? (node.name ?? null) : null,
          annotationLines: node.kind === 'annotation' ? node.lines : null,
          annotationFullText: node.kind === 'annotation' && linesAreShortened(node.lines) ? node.text : null,
          node,
        },
      ];
    }),
    nodeLabels: visible.nodes.flatMap((node) => {
      const label = externalLabel(node);
      const box = bpmnNodeLabelBox(source.layout, node.id);
      if (label === null || box === null) return [];
      return [
        {
          id: node.id,
          className: elementClass(source.nodeState(node.id), 'bpmn-node-label'),
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          titleText: node.name ?? '',
          lines: label.lines,
          fullText: label.shortened ? (node.name ?? null) : null,
        },
      ];
    }),
    flowLabels: visible.edges.flatMap((flow) => {
      const label = flow.label ?? flow.condition;
      const point = bpmnFlowLabelPoint(source.layout, flow.id);
      if (label === null || point === null) return [];
      return [
        {
          id: flow.id,
          className: elementClass(source.edgeState(flow.id), 'bpmn-flow-label', `is-${flow.kind}`),
          x: point.x,
          y: point.y,
          target: source.commentRef('edge', flow.id),
          titleText: flow.condition ?? label,
          label,
        },
      ];
    }),
  };
};
