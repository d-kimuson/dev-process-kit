import type { EdgeEndView } from '../../components/diagram/edge';
import type { LayoutPoint, PlacedNode } from '../../lib/layout/layered';
import type { TreeDirection, TreeLevel } from '../../lib/layout/tree';
import type { CanvasDetail } from '../base/components/detail-fields';
import type { TreeDiagramMessages } from './messages';

import { stepsData } from '../../lib/layout/path-steps';
import { LINK_CHIP, estimatedTextWidth, linkChipWidth, placeLinkLabels } from '../base/card-map/labels';
import { cardLinkSteps, type CardLinkPath } from '../base/card-map/links';
import { classNames, type ElementState } from '../base/model';
import {
  descendantsOf,
  moveTargets,
  type TreeData,
  type TreeKind,
  type TreeLine,
  type TreeLink,
  type TreeLinkKind,
  type TreeNode,
  type TreeTone,
} from './model';

/** Legend metrics, matching `.tree-legend` in `./styles.ts`. */
export const LEGEND = {
  gap: 36,
  height: 38,
  padding: 14,
  heading: 52,
  swatch: 22,
  itemGap: 18,
  fontSize: 11.5,
} as const;

export type TreeLevelView = {
  readonly depth: number;
  readonly className: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type TreeEdgeView = { readonly id: string; readonly className: string; readonly d: string };

export type TreeEdgeLabelView = {
  readonly id: string;
  readonly className: string;
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly anchor: 'start' | 'middle';
};

export type TreeLinkView = {
  readonly id: string;
  readonly className: string;
  readonly tone: TreeTone;
  readonly target: string;
  readonly title: string;
  readonly d: string;
  readonly end: EdgeEndView | null;
  readonly ariaLabel: string;
  readonly grillQuestions: string | null;
};

export type TreeChipView = {
  readonly id: string;
  readonly className: string;
  readonly tone: TreeTone;
  readonly label: string;
  readonly shortened: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type TreeToggleView = {
  readonly id: string;
  readonly className: string;
  readonly x: number;
  readonly y: number;
  readonly folded: boolean;
  readonly label: string;
  readonly text: string;
};

export type TreeNodeView = {
  readonly id: string;
  readonly className: string;
  readonly tone: TreeTone;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly selected: boolean;
  readonly titleText: string;
  readonly label: string;
  readonly detail: string | null;
  readonly tooDeep: string | null;
  readonly level: number;
  readonly setSize: number;
  readonly posInSet: number;
  /** `null` for a leaf. */
  readonly expanded: boolean | null;
  readonly toggle: TreeToggleView | null;
};

export type TreeAddView =
  | { readonly kind: 'button'; readonly label: string }
  | {
      readonly kind: 'input';
      readonly ariaLabel: string;
      readonly placeholder: string;
      readonly value: string;
      readonly failed: boolean;
      readonly error: string;
    };

export type TreeActionsView = {
  readonly id: string;
  readonly left: number;
  readonly top: number;
  readonly add: TreeAddView;
  /** `null` for the root, which has no parent to change. */
  readonly move: {
    readonly label: string;
    readonly ariaLabel: string;
    readonly options: readonly { readonly id: string; readonly label: string }[];
    readonly earlier: { readonly label: string; readonly enabled: boolean };
    readonly later: { readonly label: string; readonly enabled: boolean };
    readonly failed: boolean;
    readonly error: string;
  } | null;
};

export type TreeLegendItem =
  | {
      readonly key: string;
      readonly type: 'kind';
      readonly label: string;
      readonly tone: TreeTone;
      readonly emphasis: boolean;
    }
  | {
      readonly key: string;
      readonly type: 'line';
      readonly label: string;
      readonly tone: TreeTone;
      readonly line: TreeLine;
    }
  | { readonly key: 'too-deep'; readonly type: 'too-deep'; readonly label: string };

export type TreeLegendView = {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly items: readonly TreeLegendItem[];
};

export type TreeCanvasView = {
  readonly treeLabel: string;
  readonly levels: readonly TreeLevelView[];
  readonly edges: readonly TreeEdgeView[];
  readonly edgeLabels: readonly TreeEdgeLabelView[];
  readonly links: readonly TreeLinkView[];
  readonly chips: readonly TreeChipView[];
  readonly nodes: readonly TreeNodeView[];
  readonly actions: TreeActionsView | null;
  readonly legend: TreeLegendView | null;
};

export type TreeCanvasSource = {
  readonly data: TreeData;
  readonly visible: TreeData;
  readonly collapsed: ReadonlySet<string>;
  readonly levels: readonly TreeLevel[];
  readonly world: { readonly width: number; readonly height: number };
  readonly adding: { readonly parent: string; readonly label: string; readonly failed: boolean } | null;
  readonly moveFailed: string | null;
  readonly selection: { readonly kind: 'node' | 'edge'; readonly id: string } | null;
  readonly drawn: ReadonlyMap<string, CardLinkPath>;
  readonly linkRoute: (id: string) => readonly LayoutPoint[];
  readonly routeOf: (id: string) => readonly LayoutPoint[];
  readonly placed: (id: string) => PlacedNode | undefined;
  readonly legend: { readonly x: number; readonly y: number } | null;
  readonly nodeState: (id: string) => ElementState;
  readonly edgeState: (id: string) => ElementState;
  readonly isDragging: (id: string) => boolean;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
  readonly m: TreeDiagramMessages;
};

const stateClass = (state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string =>
  classNames(...extra, state.selected && 'is-selected', state.related && 'is-related', state.dimmed && 'is-dimmed');

const kindOf = (data: TreeData, node: TreeNode): TreeKind | undefined =>
  node.kind === null ? undefined : data.kinds.find((kind) => kind.id === node.kind);

const linkKindOf = (data: TreeData, link: TreeLink): TreeLinkKind | undefined =>
  link.kind === null ? undefined : data.linkKinds.find((kind) => kind.id === link.kind);

export const legendItems = (data: TreeData, visible: TreeData, m: TreeDiagramMessages): readonly TreeLegendItem[] => {
  const usedKinds = new Set(visible.nodes.map((node) => node.kind));
  const usedLinks = new Set(visible.links.map((link) => link.kind));
  const items: TreeLegendItem[] = [
    ...data.kinds
      .filter((kind) => usedKinds.has(kind.id))
      .map((kind): TreeLegendItem => ({
        key: `kind:${kind.id}`,
        type: 'kind',
        label: kind.label,
        tone: kind.tone,
        emphasis: kind.emphasis,
      })),
    ...data.linkKinds
      .filter((kind) => usedLinks.has(kind.id))
      .map((kind): TreeLegendItem => ({
        key: `link:${kind.id}`,
        type: 'line',
        label: kind.label,
        tone: kind.tone,
        line: kind.line,
      })),
  ];
  if (data.maxDepth !== null && visible.nodes.some((node) => node.tooDeep)) {
    items.push({ key: 'too-deep', type: 'too-deep', label: m.tooDeepLegend(data.maxDepth) });
  }
  return items;
};

/** The room the legend's single row reserves: a heading, then one swatch and label per item. */
export const legendWidth = (items: readonly TreeLegendItem[]): number =>
  LEGEND.padding * 2 +
  LEGEND.heading +
  items.reduce(
    (sum, item) =>
      sum + LEGEND.swatch + 8 + estimatedTextWidth(item.label, LEGEND.fontSize, LEGEND.fontSize * 0.6) + LEGEND.itemGap,
    0,
  );

const levelLabel = (data: TreeData, depth: number): string => data.levels[depth] ?? '';

const presentLevels = (source: TreeCanvasSource): readonly TreeLevelView[] => {
  const { data, world } = source;
  if (data.levels.length === 0) return [];
  const down = data.direction === 'down';
  return source.levels.flatMap((level): TreeLevelView[] => {
    const label = levelLabel(data, level.depth);
    if (label === '') return [];
    const overflow = data.maxDepth !== null && level.depth > data.maxDepth;
    const pad = 10;
    return [
      {
        depth: level.depth,
        className: classNames('tree-level', down ? 'is-row' : 'is-column', overflow && 'is-too-deep'),
        label,
        ...(down
          ? { x: 16, y: level.start - pad, width: world.width - 32, height: level.end - level.start + pad * 2 }
          : { x: level.start - pad, y: 14, width: level.end - level.start + pad * 2, height: world.height - 28 }),
      },
    ];
  });
};

const toggleOf = (
  node: TreeNode,
  placed: PlacedNode,
  folded: boolean,
  dimmed: boolean,
  source: TreeCanvasSource,
): TreeToggleView | null => {
  if (node.children.length === 0) return null;
  const hidden = folded ? descendantsOf(source.data, node.id).length : 0;
  const down = source.data.direction === 'down';
  return {
    id: node.id,
    className: classNames('tree-toggle', folded && 'is-folded', dimmed && 'is-dimmed'),
    x: down ? placed.x + placed.width / 2 : placed.x + placed.width,
    y: down ? placed.y + placed.height : placed.y + placed.height / 2,
    folded,
    label: folded ? source.m.toggleOpen(node.label, hidden) : source.m.toggleClose(node.label),
    text: folded ? source.m.hiddenCount(hidden) : '−',
  };
};

const presentNode = (node: TreeNode, source: TreeCanvasSource): TreeNodeView | null => {
  const placed = source.placed(node.id);
  if (placed === undefined) return null;
  const state = source.nodeState(node.id);
  const kind = kindOf(source.data, node);
  const folded = source.collapsed.has(node.id);
  const siblings =
    node.parent === null ? [node.id] : (source.data.nodes.find((item) => item.id === node.parent)?.children ?? []);
  return {
    id: node.id,
    className: stateClass(
      state,
      'd-node',
      'tree-node',
      node.detail !== null && 'has-detail',
      kind?.emphasis === true && 'is-emphasis',
      node.tooDeep && 'is-too-deep',
      node.changed && 'is-changed',
      folded && 'is-folded',
      source.isDragging(node.id) && 'is-dragging',
    ),
    tone: kind?.tone ?? 'neutral',
    grillQuestions: source.questionsOf(node),
    target: source.commentRef('node', node.id),
    x: placed.x,
    y: placed.y,
    width: placed.width,
    height: placed.height,
    selected: state.selected,
    titleText: [node.label, node.detail, node.description].filter((part) => part !== null).join('\n'),
    label: node.label,
    detail: node.detail,
    tooDeep: node.tooDeep ? source.m.tooDeep : null,
    level: node.depth + 1,
    setSize: siblings.length,
    posInSet: siblings.indexOf(node.id) + 1,
    expanded: node.children.length === 0 ? null : !folded,
    toggle: toggleOf(node, placed, folded, state.dimmed, source),
  };
};

/** A label on the run into its child: beside it going down, over it going right. */
const presentEdgeLabel = (
  node: TreeNode,
  direction: TreeDirection,
  points: readonly LayoutPoint[],
  state: ElementState,
): TreeEdgeLabelView | null => {
  if (node.edgeLabel === null || points.length < 2) return null;
  const end = points.at(-1)!;
  const before = points.at(-2)!;
  const className = stateClass(state, 'tree-edge-label');
  return direction === 'down'
    ? { id: node.id, className, text: node.edgeLabel, x: end.x + 6, y: (before.y + end.y) / 2 + 3.5, anchor: 'start' }
    : { id: node.id, className, text: node.edgeLabel, x: (before.x + end.x) / 2, y: end.y - 6, anchor: 'middle' };
};

const presentActions = (source: TreeCanvasSource): TreeActionsView | null => {
  const selection = source.selection;
  if (selection === null || selection.kind !== 'node') return null;
  const node = source.data.nodes.find((item) => item.id === selection.id);
  const placed = source.placed(selection.id);
  if (node === undefined || placed === undefined) return null;
  const { m } = source;
  const draft = source.adding?.parent === node.id ? source.adding : null;
  const add: TreeAddView =
    draft === null
      ? { kind: 'button', label: m.addChildButton }
      : {
          kind: 'input',
          ariaLabel: m.addChildAriaLabel(node.label),
          placeholder: m.addChildPlaceholder,
          value: draft.label,
          failed: draft.failed,
          error: m.notRecorded,
        };
  const parent = source.data.nodes.find((item) => item.id === node.parent);
  const index = parent?.children.indexOf(node.id) ?? -1;
  const toggleRoom = node.children.length > 0 && source.data.direction === 'down' ? 12 : 0;
  return {
    id: node.id,
    left: placed.x,
    top: placed.y + placed.height + 8 + toggleRoom,
    add,
    move:
      parent === undefined
        ? null
        : {
            label: m.moveUnder,
            ariaLabel: m.moveUnderAriaLabel(node.label),
            options: moveTargets(source.data, node.id)
              .filter((target) => target.id !== parent.id)
              .map((target) => ({ id: target.id, label: `${'  '.repeat(target.depth)}${target.label}` })),
            earlier: { label: m.moveEarlier, enabled: index > 0 },
            later: { label: m.moveLater, enabled: index >= 0 && index < parent.children.length - 1 },
            failed: source.moveFailed === node.id,
            error: m.notRecorded,
          },
  };
};

export const presentCanvas = (source: TreeCanvasSource): TreeCanvasView => {
  const { data, visible, m } = source;
  const label = (id: string) => data.nodes.find((node) => node.id === id)?.label ?? id;
  const edges = visible.edges.map((edge): TreeEdgeView => ({
    id: edge.id,
    className: stateClass(source.edgeState(edge.id), 'tree-edge'),
    d: stepsData(cardLinkSteps(source.routeOf(edge.id))),
  }));
  const edgeLabels = visible.nodes.flatMap((node) => {
    const view = presentEdgeLabel(node, data.direction, source.routeOf(node.id), source.edgeState(node.id));
    return view === null ? [] : [view];
  });
  const cards = visible.nodes.flatMap((node) => {
    const placed = source.placed(node.id);
    return placed === undefined ? [] : [{ x: placed.x, y: placed.y, width: placed.width, height: placed.height }];
  });
  const linkRoutes = visible.links.map((link) => ({ id: link.id, points: source.linkRoute(link.id) }));
  const treeRoutes = visible.edges.map((edge) => ({ id: `tree:${edge.id}`, points: source.routeOf(edge.id) }));
  const labelled = visible.links.flatMap((link) =>
    link.label === null ? [] : [{ id: link.id, label: link.label, points: source.linkRoute(link.id) }],
  );
  const chips = placeLinkLabels(labelled, {
    cards,
    titles: edgeLabels.map((item) => ({
      x: item.anchor === 'start' ? item.x : item.x - estimatedTextWidth(item.text, 11, 6.2) / 2,
      y: item.y - 11,
      width: estimatedTextWidth(item.text, 11, 6.2),
      height: 14,
    })),
    frames: [],
    routes: [...linkRoutes, ...treeRoutes],
  });
  const items = legendItems(data, visible, m);
  return {
    treeLabel: m.treeLabel,
    levels: presentLevels(source),
    edges,
    edgeLabels,
    links: visible.links.map((link): TreeLinkView => {
      const state = source.edgeState(link.id);
      const kind = linkKindOf(data, link);
      const body = source.drawn.get(link.id);
      return {
        id: link.id,
        className: stateClass(state, 'd-edge', 'tree-link', `is-${kind?.line ?? 'dashed'}`),
        tone: kind?.tone ?? 'neutral',
        target: source.commentRef('link', link.id),
        title: link.description ?? link.label ?? m.linkLabel(label(link.from), label(link.to)),
        d: body?.d ?? '',
        end: link.end === 'none' ? null : (body?.end ?? null),
        ariaLabel: [m.linkLabel(label(link.from), label(link.to)), link.label]
          .filter((part) => part !== null)
          .join(': '),
        grillQuestions: source.questionsOf(link),
      };
    }),
    chips: labelled.flatMap((route) => {
      const chip = chips.get(route.id);
      const link = visible.links.find((item) => item.id === route.id);
      if (chip === undefined || link === undefined) return [];
      return [
        {
          id: route.id,
          className: stateClass(source.edgeState(route.id), 'tree-link-chip'),
          tone: linkKindOf(data, link)?.tone ?? 'neutral',
          label: route.label,
          shortened: chip.width < linkChipWidth(route.label),
          x: chip.x,
          y: chip.y,
          width: chip.width,
          height: Math.max(chip.height, LINK_CHIP.height),
        },
      ];
    }),
    nodes: visible.nodes.flatMap((node) => {
      const view = presentNode(node, source);
      return view === null ? [] : [view];
    }),
    actions: presentActions(source),
    legend:
      source.legend === null || items.length === 0
        ? null
        : { label: m.legend, x: source.legend.x, y: source.legend.y, items },
  };
};

export const presentDetail = (
  data: TreeData,
  selection: { readonly kind: 'node' | 'edge'; readonly id: string },
  m: TreeDiagramMessages,
): CanvasDetail | null => {
  const label = (id: string | null) => (id === null ? null : (data.nodes.find((node) => node.id === id)?.label ?? id));
  if (selection.kind === 'node') {
    const node = data.nodes.find((candidate) => candidate.id === selection.id);
    if (node === undefined) return null;
    const level = levelLabel(data, node.depth);
    return {
      kind: kindOf(data, node)?.label ?? m.node,
      name: node.label,
      fields: [
        { label: m.detailDetail, value: node.detail },
        { label: m.detailParent, value: label(node.parent) },
        { label: m.detailEdgeLabel, value: node.edgeLabel },
        {
          label: m.detailDepth,
          value: `${m.depthValue(node.depth, level === '' ? null : level)}${node.tooDeep ? ` · ${m.tooDeep}` : ''}`,
        },
        { label: m.detailChildren, value: node.children.length === 0 ? null : node.children.map(label).join(', ') },
        { label: m.detailDescription, value: node.description },
        { label: m.detailTags, value: node.tags.length === 0 ? null : node.tags.join(', ') },
      ],
    };
  }
  const link = data.links.find((candidate) => candidate.id === selection.id);
  if (link === undefined) return null;
  return {
    kind: linkKindOf(data, link)?.label ?? m.link,
    name: link.label ?? m.linkLabel(label(link.from) ?? link.from, label(link.to) ?? link.to),
    fields: [
      { label: m.detailFrom, value: label(link.from) },
      { label: m.detailTo, value: label(link.to) },
      { label: m.detailDescription, value: link.description },
      { label: m.detailTags, value: link.tags.length === 0 ? null : link.tags.join(', ') },
    ],
  };
};
