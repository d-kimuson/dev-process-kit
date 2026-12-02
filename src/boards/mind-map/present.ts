import type { PlacedNode } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';
import type { MindMapMessages } from './messages';

import { classNames, type ElementState } from '../base/model';
import { branchPath } from './layout';
import { descendantCount, type MindMapData, type MindMapEdge, type MindMapNode } from './model';

/** Must match the number of `.branch-N` accents in the styles. */
export const BRANCH_COLORS = 5;

export type MindMapNotes = {
  readonly collapsed: ReadonlySet<string>;
  readonly countBelow: (id: string) => number;
};

export const branchClass = (node: MindMapNode | undefined): string => {
  if (node === undefined || node.branch < 0) return 'branch-root';
  return `branch-${node.branch % BRANCH_COLORS}`;
};

export type MindMapBranchView = {
  readonly id: string;
  readonly className: string;
  readonly d: string;
};

export type MindMapToggleView = {
  readonly id: string;
  readonly className: string;
  readonly x: number;
  readonly y: number;
  readonly folded: boolean;
  readonly label: string;
  readonly count: string;
};

export type MindMapTopicView = {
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
  readonly label: string;
  readonly toggle: MindMapToggleView | null;
};

export type MindMapAddView =
  | { readonly kind: 'button'; readonly label: string }
  | {
      readonly kind: 'input';
      readonly ariaLabel: string;
      readonly placeholder: string;
      readonly value: string;
      readonly failed: boolean;
      readonly error: string;
    };

export type MindMapActionsView = {
  readonly id: string;
  readonly left: number;
  readonly top: number;
  readonly add: MindMapAddView;
};

export type MindMapCanvasView = {
  readonly branches: readonly MindMapBranchView[];
  readonly topics: readonly MindMapTopicView[];
  readonly actions: MindMapActionsView | null;
};

export type MindMapSource = {
  readonly data: MindMapData;
  readonly visible: MindMapData;
  readonly collapsed: ReadonlySet<string>;
  readonly adding: { readonly parent: string; readonly label: string; readonly failed: boolean } | null;
  readonly selection: { readonly kind: 'node'; readonly id: string } | null;
  readonly routeOf: (id: string) => readonly { readonly x: number; readonly y: number }[];
  readonly placed: (id: string) => PlacedNode | undefined;
  readonly nodeState: (id: string) => ElementState;
  readonly edgeState: (id: string) => ElementState;
  readonly isDragging: (id: string) => boolean;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
  readonly m: MindMapMessages;
};

const elementClass = (state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string =>
  classNames(...extra, state.selected && 'is-selected', state.related && 'is-related', state.dimmed && 'is-dimmed');

const presentToggle = (
  node: MindMapNode,
  placed: PlacedNode,
  folded: boolean,
  dimmed: boolean,
  source: MindMapSource,
): MindMapToggleView | null => {
  if (node.depth === 0 || node.children.length === 0) return null;
  const hidden = folded ? descendantCount(source.data, node.id) : 0;
  const label = folded ? source.m.toggleOpen(node.label, hidden) : source.m.toggleClose(node.label);
  return {
    id: node.id,
    className: classNames(
      'mind-toggle',
      branchClass(node),
      folded && 'is-folded',
      stateClass({ selected: false, related: false, dimmed, depth: null }),
    ),
    x: node.side === 'left' ? placed.x : placed.x + placed.width,
    y: placed.y + placed.height / 2,
    folded,
    label,
    count: String(hidden),
  };
};

const stateClass = (state: ElementState): string => (elementClass(state).trim() === '' ? '' : elementClass(state));

/** Left-side topics grow leftwards, so their actions hug the topic's right edge. */
const actionsLeft = (node: MindMapNode, placed: PlacedNode): number =>
  node.side === 'left' ? placed.x + placed.width - 220 : placed.x;

const presentAdd = (node: MindMapNode, source: MindMapSource, adding: boolean): MindMapAddView => {
  const draft = adding && source.adding?.parent === node.id ? source.adding : null;
  if (draft === null) return { kind: 'button', label: source.m.addSubtopicButton };
  return {
    kind: 'input',
    ariaLabel: source.m.addSubtopicAriaLabel(node.label),
    placeholder: source.m.addSubtopicPlaceholder,
    value: draft.label,
    failed: draft.failed,
    error: source.m.notRecorded,
  };
};

export const presentCanvas = (source: MindMapSource): MindMapCanvasView => {
  const branches = source.visible.edges.map((edge: MindMapEdge): MindMapBranchView => {
    const child = source.data.nodes.find((node) => node.id === edge.to);
    return {
      id: edge.id,
      className: elementClass(
        source.edgeState(edge.id),
        'd-edge',
        'mind-branch',
        branchClass(child),
        `depth-${Math.min(child?.depth ?? 1, 3)}`,
      ),
      d: branchPath(source.routeOf(edge.id)),
    };
  });
  const topics = source.visible.nodes.flatMap((node): MindMapTopicView[] => {
    const placed = source.placed(node.id);
    if (placed === undefined) return [];
    const state = source.nodeState(node.id);
    const folded = source.collapsed.has(node.id);
    return [
      {
        id: node.id,
        className: elementClass(
          state,
          'd-node',
          'mind-topic',
          `depth-${Math.min(node.depth, 3)}`,
          branchClass(node),
          folded && 'is-folded',
          node.added && 'is-added',
          source.isDragging(node.id) && 'is-dragging',
        ),
        grillQuestions: source.questionsOf(node),
        target: source.commentRef('node', node.id),
        x: placed.x,
        y: placed.y,
        width: placed.width,
        height: placed.height,
        selected: state.selected,
        titleText: node.description ?? node.label,
        label: node.label,
        toggle: presentToggle(node, placed, folded, state.dimmed, source),
      },
    ];
  });
  return { branches, topics, actions: presentActions(source) };
};

const presentActions = (source: MindMapSource): MindMapActionsView | null => {
  const selection = source.selection;
  if (selection === null) return null;
  const node = source.data.nodes.find((item) => item.id === selection.id);
  const placed = source.placed(selection.id);
  if (node === undefined || placed === undefined) return null;
  const adding = source.adding?.parent === node.id;
  return {
    id: node.id,
    left: actionsLeft(node, placed),
    top: placed.y + placed.height + 8,
    add: presentAdd(node, source, adding),
  };
};

export const presentDetail = (
  data: MindMapData,
  selection: { readonly kind: string; readonly id: string },
  m: MindMapMessages,
): CanvasDetail | null => {
  const node = selection.kind === 'node' ? data.nodes.find((candidate) => candidate.id === selection.id) : undefined;
  if (node === undefined) return null;
  return {
    kind: m.topics,
    name: node.label,
    fields: [
      { label: m.detailParent, value: data.nodes.find((candidate) => candidate.id === node.parent)?.label ?? null },
      { label: m.detailDescription, value: node.description },
      { label: m.detailTags, value: node.tags.join(', ') },
    ],
  };
};

export const countBelow = (data: MindMapData, id: string): number => descendantCount(data, id);
