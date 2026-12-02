import * as v from 'valibot';

import type { ElementActionResult } from '../../core/element-actions';
import type { DraftAction } from '../../core/types';
import type { MindMapMessages } from './messages';

import { replayElementActions, type ElementActionStep } from '../../core/replay';
import { elementRefSegments, type DiagramEdgeInput, type DiagramNodeInput } from '../base/model';

export type MindMapSide = 'left' | 'right';

export type TopicInput = {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly questions?: string | undefined;
  readonly collapsed?: boolean | undefined;
  readonly side?: MindMapSide | undefined;
  readonly children?: readonly TopicInput[] | undefined;
};

const topicSchema: v.GenericSchema<TopicInput> = v.lazy(() =>
  v.strictObject({
    id: v.pipe(v.string(), v.minLength(1)),
    label: v.pipe(v.string(), v.minLength(1)),
    description: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    questions: v.optional(v.string()),
    collapsed: v.optional(v.boolean()),
    side: v.optional(v.picklist(['left', 'right'])),
    children: v.optional(v.array(topicSchema)),
  }),
);

const mindMapSchema = v.strictObject({ root: topicSchema });

export type MindMapNode = DiagramNodeInput & {
  readonly label: string;
  readonly description: string | null;
  readonly parent: string | null;
  /** 0 for the central topic. */
  readonly depth: number;
  /** Index of the main topic this node hangs under; `-1` for the central topic. */
  readonly branch: number;
  /** Which half of the map the node lives in; `null` for the central topic. */
  readonly side: MindMapSide | null;
  readonly children: readonly string[];
  /** Authored initial folding. The element owns the live folding state. */
  readonly collapsed: boolean;
  /** Added by a draft action on this page, not authored yet. */
  readonly added: boolean;
};

/** One edge per non-central topic; its id is the child's id. */
export type MindMapEdge = DiagramEdgeInput;

export type MindMapGraph = {
  readonly nodes: readonly MindMapNode[];
  readonly edges: readonly MindMapEdge[];
};

export type MindMapData = MindMapGraph & {
  readonly root: TopicInput | null;
};

export const emptyMindMapData = (): MindMapData => ({ root: null, nodes: [], edges: [] });

type TopicMetrics = {
  readonly fontSize: number;
  readonly padding: number;
  readonly height: number;
  readonly min: number;
  readonly max: number;
};

const METRICS: readonly TopicMetrics[] = [
  { fontSize: 16, padding: 22, height: 48, min: 120, max: 280 },
  { fontSize: 13.5, padding: 15, height: 34, min: 80, max: 240 },
  { fontSize: 12.5, padding: 12, height: 28, min: 56, max: 220 },
];

const metricsFor = (depth: number): TopicMetrics =>
  METRICS[Math.min(depth, METRICS.length - 1)] ?? { fontSize: 12.5, padding: 12, height: 28, min: 56, max: 220 };

/**
 * Deterministic estimate (no DOM measurement), so the layout stays a pure
 * function of the data; the rendered label ellipsizes what it misses.
 */
export const estimateTextWidth = (text: string, fontSize: number): number => {
  let width = 0;
  for (const char of text) width += (char.codePointAt(0) ?? 0) >= 0x2e80 ? fontSize : fontSize * 0.62;
  return width;
};

export const topicSize = (label: string, depth: number): { readonly width: number; readonly height: number } => {
  const metrics = metricsFor(depth);
  const width = Math.ceil(estimateTextWidth(label, metrics.fontSize) + metrics.padding * 2 + 4);
  return { width: Math.min(metrics.max, Math.max(metrics.min, width)), height: metrics.height };
};

/**
 * Both of a topic's side-middle points. `layoutMindMap` routes branches itself
 * and never reads these; they exist for the generic reroute a drag triggers,
 * which otherwise falls back to a left-to-right default that is wrong for a
 * topic fanning out to its left.
 */
const sidePorts = (size: {
  readonly width: number;
  readonly height: number;
}): Readonly<Record<MindMapSide, { readonly x: number; readonly y: number }>> => ({
  left: { x: 0, y: size.height / 2 },
  right: { x: size.width, y: size.height / 2 },
});

/**
 * Which named port a branch leaves its parent from and arrives at its child on:
 * `layoutMindMap` computes the same rule inline from `child.side`, kept in sync
 * here so a dragged map's edges still land right.
 */
const edgePorts = (side: MindMapSide): { readonly fromPort: MindMapSide; readonly toPort: MindMapSide } =>
  side === 'left' ? { fromPort: 'left', toPort: 'right' } : { fromPort: 'right', toPort: 'left' };

const leafCount = (topic: TopicInput): number =>
  topic.children === undefined || topic.children.length === 0
    ? 1
    : topic.children.reduce((sum, child) => sum + leafCount(child), 0);

export const assignSides = (topics: readonly TopicInput[]): readonly MindMapSide[] => {
  const weight = { left: 0, right: 0 };
  for (const topic of topics) if (topic.side !== undefined) weight[topic.side] += leafCount(topic);
  return topics.map((topic) => {
    if (topic.side !== undefined) return topic.side;
    const side: MindMapSide = weight.right <= weight.left ? 'right' : 'left';
    weight[side] += leafCount(topic);
    return side;
  });
};

export const parseMindMapData = (input: unknown): MindMapData => flattenMindMap(v.parse(mindMapSchema, input).root);

const flattenMindMap = (root: TopicInput, added: ReadonlySet<string> = new Set()): MindMapData => {
  const nodes: MindMapNode[] = [];
  const edges: MindMapEdge[] = [];
  const ids = new Set<string>();

  const visit = (
    topic: TopicInput,
    parent: string | null,
    depth: number,
    branch: number,
    side: MindMapSide | null,
  ): void => {
    if (ids.has(topic.id)) throw new Error(`duplicate topic id: ${topic.id}`);
    ids.add(topic.id);
    if (topic.side !== undefined && depth !== 1) {
      throw new Error(`side is only allowed on a main topic (a child of the root): ${topic.id}`);
    }
    const children = topic.children ?? [];
    const size = topicSize(topic.label, depth);
    nodes.push({
      id: topic.id,
      label: topic.label,
      description: topic.description ?? null,
      parent,
      depth,
      branch,
      side,
      children: children.map((child) => child.id),
      collapsed: topic.collapsed ?? false,
      added: added.has(topic.id),
      tags: topic.tags ?? [],
      ...size,
      ports: sidePorts(size),
      ...(topic.questions === undefined ? {} : { questions: topic.questions }),
    });
    if (parent !== null && side !== null)
      edges.push({ id: topic.id, from: parent, to: topic.id, tags: [], ...edgePorts(side) });
    const sides = depth === 0 ? assignSides(children) : [];
    children.forEach((child, index) =>
      visit(child, topic.id, depth + 1, depth === 0 ? index : branch, depth === 0 ? (sides[index] ?? 'right') : side),
    );
  };

  visit(root, null, 0, -1, null);
  return { root, nodes, edges };
};

export const ADD_TOPIC = 'ADD_TOPIC';

const addTopicPayloadSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  label: v.pipe(v.string(), v.trim(), v.minLength(1)),
});

/** `<map-id>/node/<topic-id>` → the topic id. */
const topicOfTarget = (targetId: string): string | null => {
  const segments = elementRefSegments(targetId);
  return segments?.length === 3 && segments[1] === 'node' ? (segments[2] ?? null) : null;
};

const appendChild = (topic: TopicInput, parent: string, child: TopicInput): TopicInput =>
  topic.id === parent
    ? { ...topic, children: [...(topic.children ?? []), child] }
    : topic.children === undefined
      ? topic
      : { ...topic, children: topic.children.map((next) => appendChild(next, parent, child)) };

/** The authored balance is fixed before actions apply, so a reviewer's topic never flips an existing branch. */
const pinSides = (root: TopicInput): TopicInput => {
  if (root.children === undefined) return root;
  const sides = assignSides(root.children);
  return { ...root, children: root.children.map((child, index) => ({ ...child, side: sides[index] ?? 'right' })) };
};

/**
 * One action applied to the authored tree; `null` leaves a type outside the
 * vocabulary unsupported. The authored balance is pinned before every step, so
 * a reviewer's topic never flips an existing branch.
 */
export const applyMindMapElementAction = (
  m: MindMapMessages,
  data: MindMapData,
  action: DraftAction,
): ElementActionStep<MindMapData> | null => {
  if (action.type !== ADD_TOPIC) return null;
  const title = m.addTopicTitle;
  const parent = topicOfTarget(action.target.id);
  const parentLabel = parent === null ? undefined : data.nodes.find((node) => node.id === parent)?.label;
  const payload = v.safeParse(addTopicPayloadSchema, action.payload);
  const root = data.root === null ? null : pinSides(data.root);
  if (root === null || parent === null || parentLabel === undefined) return { stale: 'target-missing', title };
  if (!payload.success || data.nodes.some((node) => node.id === payload.output.id)) {
    return { stale: 'constraint-violated', title };
  }
  const { id, label } = payload.output;
  const added = new Set(data.nodes.filter((node) => node.added).map((node) => node.id));
  added.add(id);
  return {
    data: { ...data, ...flattenMindMap(appendChild(root, parent, { id, label }), added) },
    title,
    summary: m.addSummary(parentLabel, label),
    tone: 'create',
  };
};

export const reduceMindMapActions = (
  m: MindMapMessages,
  data: MindMapData,
  actions: readonly DraftAction[],
): { readonly data: MindMapData; readonly results: readonly ElementActionResult[] } => {
  const replayed = replayElementActions(data, actions, (state, action) => applyMindMapElementAction(m, state, action));
  return {
    data: replayed.data.nodes.some((node) => node.added) ? replayed.data : data,
    results: replayed.results,
  };
};

/** Ancestor ids, nearest first. */
export const ancestorsOf = (data: MindMapData, id: string): readonly string[] => {
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const ancestors: string[] = [];
  let parent = byId.get(id)?.parent ?? null;
  while (parent !== null && !ancestors.includes(parent)) {
    ancestors.push(parent);
    parent = byId.get(parent)?.parent ?? null;
  }
  return ancestors;
};

export const descendantCount = (data: MindMapData, id: string): number => {
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  let count = 0;
  const stack = [...(byId.get(id)?.children ?? [])];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    count += 1;
    stack.push(...(byId.get(next)?.children ?? []));
  }
  return count;
};

/**
 * A tree cannot drop a parent without orphaning its children, so a tag match
 * keeps its path to the central topic and its subtree; no match shows nothing.
 */
export const visibleMindMap = (
  data: MindMapData,
  matches: ((node: MindMapNode) => boolean) | null,
  collapsed: ReadonlySet<string>,
): MindMapData => {
  let included: ReadonlySet<string> | null = null;
  if (matches !== null) {
    const matched = data.nodes.filter(matches);
    if (matched.length === 0) return emptyMindMapData();
    const byId = new Map(data.nodes.map((node) => [node.id, node]));
    const keep = new Set<string>();
    for (const node of matched) {
      keep.add(node.id);
      for (const ancestor of ancestorsOf(data, node.id)) keep.add(ancestor);
      const stack = [...node.children];
      for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
        keep.add(next);
        stack.push(...(byId.get(next)?.children ?? []));
      }
    }
    included = keep;
  }
  const nodes = data.nodes.filter(
    (node) =>
      (included === null || included.has(node.id)) &&
      !ancestorsOf(data, node.id).some((ancestor) => collapsed.has(ancestor)),
  );
  const ids = new Set(nodes.map((node) => node.id));
  return { ...data, nodes, edges: data.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)) };
};
