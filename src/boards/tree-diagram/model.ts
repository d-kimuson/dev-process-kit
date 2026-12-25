import * as v from 'valibot';

import type { ElementActionResult } from '../../core/element-actions';
import type { DraftAction } from '../../core/types';
import type { TreeDirection } from '../../lib/layout/tree';
import type { TreeDiagramMessages } from './messages';

import { replayElementActions, type ElementActionStep } from '../../core/replay';
import { estimatedTextWidth } from '../base/card-map/labels';
import { elementRefSegments, type DiagramEdgeInput, type DiagramNodeInput } from '../base/model';

export const TREE_TONES = ['neutral', 'accent', 'blue', 'green', 'amber', 'violet', 'danger'] as const;
export type TreeTone = (typeof TREE_TONES)[number];

export const TREE_LINES = ['solid', 'dashed', 'dotted'] as const;
export type TreeLine = (typeof TREE_LINES)[number];

export type TreeNodeInput = {
  readonly id: string;
  readonly label: string;
  readonly kind?: string | undefined;
  readonly detail?: string | undefined;
  readonly description?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly questions?: string | undefined;
  readonly collapsed?: boolean | undefined;
  readonly edgeLabel?: string | undefined;
  readonly children?: readonly TreeNodeInput[] | undefined;
};

const idSchema = v.pipe(v.string(), v.minLength(1));

const nodeSchema: v.GenericSchema<TreeNodeInput> = v.lazy(() =>
  v.strictObject({
    id: idSchema,
    label: v.pipe(v.string(), v.minLength(1)),
    kind: v.optional(idSchema),
    detail: v.optional(v.string()),
    description: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    questions: v.optional(v.string()),
    collapsed: v.optional(v.boolean()),
    edgeLabel: v.optional(v.string()),
    children: v.optional(v.array(nodeSchema)),
  }),
);

const kindSchema = v.strictObject({
  id: idSchema,
  label: v.pipe(v.string(), v.minLength(1)),
  tone: v.optional(v.picklist(TREE_TONES)),
  emphasis: v.optional(v.boolean()),
});

const linkKindSchema = v.strictObject({
  id: idSchema,
  label: v.pipe(v.string(), v.minLength(1)),
  line: v.optional(v.picklist(TREE_LINES)),
  tone: v.optional(v.picklist(TREE_TONES)),
});

const linkSchema = v.strictObject({
  id: idSchema,
  from: idSchema,
  to: idSchema,
  kind: v.optional(idSchema),
  label: v.optional(v.string()),
  description: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  questions: v.optional(v.string()),
  end: v.optional(v.picklist(['arrow', 'none'])),
});

const treeSchema = v.strictObject({
  direction: v.optional(v.picklist(['down', 'right'])),
  levels: v.optional(v.array(v.string())),
  maxDepth: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
  kinds: v.optional(v.array(kindSchema)),
  linkKinds: v.optional(v.array(linkKindSchema)),
  root: nodeSchema,
  links: v.optional(v.array(linkSchema)),
});

export type TreeInput = v.InferOutput<typeof treeSchema>;

export type TreeKind = {
  readonly id: string;
  readonly label: string;
  readonly tone: TreeTone;
  readonly emphasis: boolean;
};

export type TreeLinkKind = {
  readonly id: string;
  readonly label: string;
  readonly line: TreeLine;
  readonly tone: TreeTone;
};

export type TreeNode = DiagramNodeInput & {
  readonly label: string;
  readonly kind: string | null;
  readonly detail: string | null;
  readonly description: string | null;
  readonly edgeLabel: string | null;
  readonly parent: string | null;
  /** 0 for the root. */
  readonly depth: number;
  readonly children: readonly string[];
  /** Authored initial folding. The element owns the live folding state. */
  readonly collapsed: boolean;
  /** Deeper than `maxDepth`. */
  readonly tooDeep: boolean;
  /** Added or moved by a draft action on this page, not authored yet. */
  readonly changed: boolean;
};

/** One edge per non-root node; its id is the child's id. */
export type TreeEdge = DiagramEdgeInput;

export type TreeLink = {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly kind: string | null;
  readonly label: string | null;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly questions?: string;
  readonly end: 'arrow' | 'none';
};

export type TreeData = {
  readonly direction: TreeDirection;
  readonly levels: readonly string[];
  readonly maxDepth: number | null;
  readonly kinds: readonly TreeKind[];
  readonly linkKinds: readonly TreeLinkKind[];
  readonly root: TreeNodeInput | null;
  readonly nodes: readonly TreeNode[];
  readonly edges: readonly TreeEdge[];
  readonly links: readonly TreeLink[];
};

export const emptyTreeData = (): TreeData => ({
  direction: 'down',
  levels: [],
  maxDepth: null,
  kinds: [],
  linkKinds: [],
  root: null,
  nodes: [],
  edges: [],
  links: [],
});

/** Node metrics, matching `.tree-node` in `./styles.ts`. */
export const NODE = {
  height: 36,
  detailHeight: 50,
  padding: 14,
  fontSize: 13,
  detailFontSize: 11,
  minWidth: 88,
  maxWidth: 220,
} as const;

export const nodeSize = (label: string, detail: string | null): { readonly width: number; readonly height: number } => {
  const text = Math.max(
    estimatedTextWidth(label, NODE.fontSize * 1.02, NODE.fontSize * 0.6),
    detail === null ? 0 : estimatedTextWidth(detail, NODE.detailFontSize * 1.02, NODE.detailFontSize * 0.62),
  );
  const width = Math.ceil(text + NODE.padding * 2 + 4);
  return {
    width: Math.min(NODE.maxWidth, Math.max(NODE.minWidth, width)),
    height: detail === null ? NODE.height : NODE.detailHeight,
  };
};

export const parseTreeData = (input: unknown): TreeData => {
  const parsed = v.parse(treeSchema, input);
  const kinds = (parsed.kinds ?? []).map((kind): TreeKind => ({
    id: kind.id,
    label: kind.label,
    tone: kind.tone ?? 'neutral',
    emphasis: kind.emphasis ?? false,
  }));
  const linkKinds = (parsed.linkKinds ?? []).map((kind): TreeLinkKind => ({
    id: kind.id,
    label: kind.label,
    line: kind.line ?? 'dashed',
    tone: kind.tone ?? 'neutral',
  }));
  unique(
    kinds.map((kind) => kind.id),
    'kind',
  );
  unique(
    linkKinds.map((kind) => kind.id),
    'link kind',
  );
  const base: TreeData = {
    ...emptyTreeData(),
    direction: parsed.direction ?? 'down',
    levels: parsed.levels ?? [],
    maxDepth: parsed.maxDepth ?? null,
    kinds,
    linkKinds,
    links: (parsed.links ?? []).map((link): TreeLink => ({
      id: link.id,
      from: link.from,
      to: link.to,
      kind: link.kind ?? null,
      label: link.label ?? null,
      description: link.description ?? null,
      tags: link.tags ?? [],
      ...(link.questions === undefined ? {} : { questions: link.questions }),
      end: link.end ?? 'arrow',
    })),
  };
  const data = flattenTree(base, parsed.root, new Set());
  const ids = new Set(data.nodes.map((node) => node.id));
  const kindIds = new Set(kinds.map((kind) => kind.id));
  const linkKindIds = new Set(linkKinds.map((kind) => kind.id));
  for (const node of data.nodes) {
    if (node.kind !== null && !kindIds.has(node.kind)) throw new Error(`unknown kind on node ${node.id}: ${node.kind}`);
  }
  unique(
    data.links.map((link) => link.id),
    'link',
  );
  for (const link of data.links) {
    if (ids.has(link.id)) throw new Error(`link id ${link.id} is already a node id`);
    if (!ids.has(link.from)) throw new Error(`link ${link.id} starts at an unknown node: ${link.from}`);
    if (!ids.has(link.to)) throw new Error(`link ${link.id} ends at an unknown node: ${link.to}`);
    if (link.kind !== null && !linkKindIds.has(link.kind)) {
      throw new Error(`unknown kind on link ${link.id}: ${link.kind}`);
    }
  }
  return data;
};

const unique = (ids: readonly string[], what: string): void => {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`duplicate ${what} id: ${id}`);
    seen.add(id);
  }
};

/** A node may hang under one parent only: a second appearance of its id is an error. */
const flattenTree = (base: TreeData, root: TreeNodeInput, changed: ReadonlySet<string>): TreeData => {
  const nodes: TreeNode[] = [];
  const edges: TreeEdge[] = [];
  const ids = new Set<string>();
  const visit = (input: TreeNodeInput, parent: string | null, depth: number): void => {
    if (ids.has(input.id)) throw new Error(`duplicate node id: ${input.id}`);
    ids.add(input.id);
    const children = input.children ?? [];
    const detail = input.detail ?? null;
    nodes.push({
      id: input.id,
      label: input.label,
      kind: input.kind ?? null,
      detail,
      description: input.description ?? null,
      edgeLabel: parent === null ? null : (input.edgeLabel ?? null),
      parent,
      depth,
      children: children.map((child) => child.id),
      collapsed: input.collapsed ?? false,
      tooDeep: base.maxDepth !== null && depth > base.maxDepth,
      changed: changed.has(input.id),
      tags: input.tags ?? [],
      ...nodeSize(input.label, detail),
      ...(input.questions === undefined ? {} : { questions: input.questions }),
    });
    if (parent !== null) edges.push({ id: input.id, from: parent, to: input.id, tags: [] });
    for (const child of children) visit(child, input.id, depth + 1);
  };
  visit(root, null, 0);
  return { ...base, root, nodes, edges };
};

export const ADD_CHILD = 'ADD_CHILD';
export const MOVE_NODE = 'MOVE_NODE';

const addChildPayloadSchema = v.object({
  id: idSchema,
  label: v.pipe(v.string(), v.trim(), v.minLength(1)),
  index: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});

const moveNodePayloadSchema = v.object({
  parent: idSchema,
  index: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});

/** `<tree-id>/node/<node-id>` → the node id. */
const nodeOfTarget = (targetId: string): string | null => {
  const segments = elementRefSegments(targetId);
  return segments?.length === 3 && segments[1] === 'node' ? (segments[2] ?? null) : null;
};

const withoutNode = (input: TreeNodeInput, id: string): TreeNodeInput =>
  input.children === undefined
    ? input
    : { ...input, children: input.children.filter((child) => child.id !== id).map((child) => withoutNode(child, id)) };

const insertChild = (
  input: TreeNodeInput,
  parent: string,
  child: TreeNodeInput,
  index: number | undefined,
): TreeNodeInput => {
  if (input.id === parent) {
    const children = [...(input.children ?? [])];
    children.splice(Math.min(index ?? children.length, children.length), 0, child);
    return { ...input, children };
  }
  return input.children === undefined
    ? input
    : { ...input, children: input.children.map((next) => insertChild(next, parent, child, index)) };
};

const findInput = (input: TreeNodeInput, id: string): TreeNodeInput | null => {
  if (input.id === id) return input;
  for (const child of input.children ?? []) {
    const found = findInput(child, id);
    if (found !== null) return found;
  }
  return null;
};

const changedIds = (data: TreeData): Set<string> =>
  new Set(data.nodes.filter((node) => node.changed).map((node) => node.id));

type Step = ElementActionStep<TreeData>;

const addChild = (m: TreeDiagramMessages, data: TreeData, action: DraftAction): Step => {
  const title = m.addChildTitle;
  const parentId = nodeOfTarget(action.target.id);
  const parent = parentId === null ? undefined : data.nodes.find((node) => node.id === parentId);
  if (data.root === null || parentId === null || parent === undefined) return { stale: 'target-missing', title };
  const payload = v.safeParse(addChildPayloadSchema, action.payload);
  if (!payload.success || data.nodes.some((node) => node.id === payload.output.id)) {
    return { stale: 'constraint-violated', title };
  }
  const { id, label, index } = payload.output;
  const changed = changedIds(data);
  changed.add(id);
  return {
    data: flattenTree(data, insertChild(data.root, parentId, { id, label }, index), changed),
    title,
    summary: m.addSummary(parent.label, label),
    tone: 'create',
  };
};

const moveNode = (m: TreeDiagramMessages, data: TreeData, action: DraftAction): Step => {
  const title = m.moveNodeTitle;
  const id = nodeOfTarget(action.target.id);
  const node = id === null ? undefined : data.nodes.find((candidate) => candidate.id === id);
  if (data.root === null || id === null || node === undefined) return { stale: 'target-missing', title };
  const payload = v.safeParse(moveNodePayloadSchema, action.payload);
  if (!payload.success || node.parent === null) return { stale: 'constraint-violated', title };
  const parent = data.nodes.find((candidate) => candidate.id === payload.output.parent);
  const subtree = findInput(data.root, id);
  if (parent === undefined || subtree === null || parent.id === id || ancestorsOf(data, parent.id).includes(id)) {
    return { stale: 'constraint-violated', title };
  }
  const changed = changedIds(data);
  changed.add(id);
  const root = insertChild(withoutNode(data.root, id), parent.id, subtree, payload.output.index);
  return {
    data: flattenTree(data, root, changed),
    title,
    summary: m.moveSummary(node.label, parent.label),
    tone: 'move',
  };
};

const STEPS: Readonly<Record<string, (m: TreeDiagramMessages, data: TreeData, action: DraftAction) => Step>> = {
  [ADD_CHILD]: addChild,
  [MOVE_NODE]: moveNode,
};

/** One action applied to the tree; `null` leaves a type outside the vocabulary unsupported. */
export const applyTreeElementAction = (
  m: TreeDiagramMessages,
  data: TreeData,
  action: DraftAction,
): ElementActionStep<TreeData> | null => STEPS[action.type]?.(m, data, action) ?? null;

export const reduceTreeActions = (
  m: TreeDiagramMessages,
  data: TreeData,
  actions: readonly DraftAction[],
): { readonly data: TreeData; readonly results: readonly ElementActionResult[] } => {
  const replayed = replayElementActions(data, actions, (state, action) => applyTreeElementAction(m, state, action));
  return { data: replayed.data, results: replayed.results };
};

/** Ancestor ids, nearest first. */
export const ancestorsOf = (data: Pick<TreeData, 'nodes'>, id: string): readonly string[] => {
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const ancestors: string[] = [];
  let parent = byId.get(id)?.parent ?? null;
  while (parent !== null && !ancestors.includes(parent)) {
    ancestors.push(parent);
    parent = byId.get(parent)?.parent ?? null;
  }
  return ancestors;
};

/** Descendant ids in tree order. */
export const descendantsOf = (data: Pick<TreeData, 'nodes'>, id: string): readonly string[] => {
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const out: string[] = [];
  const visit = (current: string): void => {
    for (const child of byId.get(current)?.children ?? []) {
      out.push(child);
      visit(child);
    }
  };
  visit(id);
  return out;
};

/**
 * A tree cannot drop a parent without orphaning its children, so a tag match
 * keeps its path to the root and its subtree; no match shows nothing. Links
 * show while both their ends do.
 */
export const visibleTree = (
  data: TreeData,
  matches: ((node: TreeNode) => boolean) | null,
  collapsed: ReadonlySet<string>,
): TreeData => {
  let included: ReadonlySet<string> | null = null;
  if (matches !== null) {
    const matched = data.nodes.filter(matches);
    if (matched.length === 0) return { ...data, nodes: [], edges: [], links: [] };
    const keep = new Set<string>();
    for (const node of matched) {
      keep.add(node.id);
      for (const ancestor of ancestorsOf(data, node.id)) keep.add(ancestor);
      for (const descendant of descendantsOf(data, node.id)) keep.add(descendant);
    }
    included = keep;
  }
  const nodes = data.nodes.filter(
    (node) =>
      (included === null || included.has(node.id)) &&
      !ancestorsOf(data, node.id).some((ancestor) => collapsed.has(ancestor)),
  );
  const ids = new Set(nodes.map((node) => node.id));
  return {
    ...data,
    nodes,
    edges: data.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)),
    links: data.links.filter((link) => ids.has(link.from) && ids.has(link.to)),
  };
};

/** Nodes a node may move under: any but itself and its own subtree. */
export const moveTargets = (data: Pick<TreeData, 'nodes'>, id: string): readonly TreeNode[] => {
  const excluded = new Set([id, ...descendantsOf(data, id)]);
  return data.nodes.filter((node) => !excluded.has(node.id));
};
