import type { EdgeEndView } from '../../components/diagram/edge';
import type { LayoutPoint } from '../../lib/layout/layered';
import type { FrameBox } from '../base/card-map/frames';
import type { CardLinkPath } from '../base/card-map/links';
import type { CanvasDetail } from '../base/components/detail-fields';
import type { C4Messages } from './messages';

import {
  LINK_CHIP,
  boundaryTitleBox,
  estimatedTextWidth,
  linkChipWidth,
  placeLinkLabels,
} from '../base/card-map/labels';
import { classNames, type ElementState } from '../base/model';
import {
  isExternal,
  shapeOf,
  technologyOf,
  type C4Boundary,
  type C4Data,
  type C4Element,
  type C4Relationship,
} from './model';

export type C4BoundaryBox = FrameBox<C4Boundary>;

/** The glyph a card leads with; the element draws it from this key. */
export type C4Glyph = 'person' | 'system' | 'container' | 'database' | 'queue' | 'component';

export type C4LegendKey =
  | 'person'
  | 'external-person'
  | 'system'
  | 'external-system'
  | 'container'
  | 'external-container'
  | 'database'
  | 'queue'
  | 'component'
  | 'async'
  | 'interface';

export type C4BoundaryView = {
  readonly id: string;
  readonly className: string;
  readonly name: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type C4LinkView = {
  readonly id: string;
  readonly className: string;
  readonly target: string;
  readonly title: string;
  readonly d: string;
  readonly end: EdgeEndView | null;
  readonly ariaLabel: string;
  readonly grillQuestions: string | null;
};

export type C4ChipView = {
  readonly id: string;
  readonly className: string;
  readonly label: string;
  readonly detail: string | null;
  readonly shortened: boolean;
  readonly title: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type C4ElementView = {
  readonly id: string;
  readonly className: string;
  readonly glyph: C4Glyph;
  readonly shape: 'box' | 'database' | 'queue';
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly selected: boolean;
  readonly titleText: string;
  readonly name: string;
  readonly type: string;
  readonly description: string | null;
};

export type C4LegendView = {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly items: readonly { readonly key: C4LegendKey; readonly label: string }[];
};

export type C4CanvasView = {
  readonly boundaries: readonly C4BoundaryView[];
  readonly links: readonly C4LinkView[];
  readonly chips: readonly C4ChipView[];
  readonly elements: readonly C4ElementView[];
  readonly legend: C4LegendView | null;
};

/** Legend metrics, matching `.c4-legend` in `./styles.ts`. */
export const LEGEND = {
  gap: 36,
  height: 40,
  padding: 14,
  heading: 56,
  swatch: 22,
  itemGap: 18,
  fontSize: 11.5,
} as const;

const kindLabel = (element: C4Element, m: C4Messages): string => {
  switch (element.kind) {
    case 'person':
      return element.external ? m.externalPerson : m.person;
    case 'system':
      return element.external ? m.externalSystem : m.system;
    case 'container':
      return element.external ? m.externalContainer : m.container;
    case 'component':
      return m.component;
  }
};

/**
 * The bracketed type line is C4 notation, kept in its own English words in
 * every locale, the way the notation is written in any language.
 */
const NOTATION = {
  person: 'Person',
  externalPerson: 'External Person',
  system: 'Software System',
  externalSystem: 'External System',
  container: 'Container',
  externalContainer: 'External Container',
  component: 'Component',
  enterprise: 'Enterprise',
} as const;

const notationOf = (element: C4Element): string => {
  switch (element.kind) {
    case 'person':
      return element.external ? NOTATION.externalPerson : NOTATION.person;
    case 'system':
      return element.external ? NOTATION.externalSystem : NOTATION.system;
    case 'container':
      return element.external ? NOTATION.externalContainer : NOTATION.container;
    case 'component':
      return NOTATION.component;
  }
};

const typeLabel = (kind: string, technology: string | null): string =>
  technology === null ? `[${kind}]` : `[${kind}: ${technology}]`;

export const elementType = (element: C4Element): string => typeLabel(notationOf(element), technologyOf(element));

const BOUNDARY_NOTATION = {
  enterprise: NOTATION.enterprise,
  system: NOTATION.system,
  container: NOTATION.container,
} as const;

export const boundaryType = (boundary: C4Boundary): string =>
  typeLabel(BOUNDARY_NOTATION[boundary.kind], boundary.technology);

/** A boundary's title as its frame reserves room for it: the name, then the type in brackets. */
export const boundaryTitle = (boundary: C4Boundary): string => `${boundary.name} ${boundaryType(boundary)}`;

/** The mono line under a relationship's purpose: the interface it calls, then the technology. */
export const relationshipDetail = (relationship: C4Relationship): string | null => {
  const parts = [relationship.interface, relationship.technology === null ? null : `[${relationship.technology}]`];
  const shown = parts.filter((part): part is string => part !== null);
  return shown.length === 0 ? null : shown.join(' ');
};

const glyphOf = (element: C4Element): C4Glyph => {
  const shape = shapeOf(element);
  if (shape !== 'box') return shape;
  return element.kind;
};

const legendKey = (element: C4Element): C4LegendKey => {
  const shape = shapeOf(element);
  if (shape !== 'box') return shape;
  if (element.kind === 'component') return 'component';
  return isExternal(element) ? `external-${element.kind}` : element.kind;
};

const LEGEND_ORDER: readonly C4LegendKey[] = [
  'person',
  'external-person',
  'system',
  'external-system',
  'container',
  'external-container',
  'database',
  'queue',
  'component',
  'async',
  'interface',
];

const legendLabel = (key: C4LegendKey, m: C4Messages): string => {
  switch (key) {
    case 'person':
      return m.person;
    case 'external-person':
      return m.externalPerson;
    case 'system':
      return m.system;
    case 'external-system':
      return m.externalSystem;
    case 'container':
      return m.container;
    case 'external-container':
      return m.externalContainer;
    case 'database':
      return m.database;
    case 'queue':
      return m.queue;
    case 'component':
      return m.component;
    case 'async':
      return m.asyncRelationship;
    case 'interface':
      return m.providedInterface;
  }
};

export const legendItems = (data: Pick<C4Data, 'nodes' | 'edges'>, m: C4Messages): C4LegendView['items'] => {
  const present = new Set<C4LegendKey>(data.nodes.map(legendKey));
  if (data.edges.some((edge) => edge.async)) present.add('async');
  if (data.edges.some((edge) => edge.interface !== null)) present.add('interface');
  return LEGEND_ORDER.filter((key) => present.has(key)).map((key) => ({ key, label: legendLabel(key, m) }));
};

/** The room the legend's single row reserves: a heading, then one swatch and label per item. */
export const legendWidth = (items: C4LegendView['items']): number =>
  LEGEND.padding * 2 +
  LEGEND.heading +
  items.reduce(
    (sum, item) =>
      sum + LEGEND.swatch + 8 + estimatedTextWidth(item.label, LEGEND.fontSize, LEGEND.fontSize * 0.6) + LEGEND.itemGap,
    0,
  );

export type C4CanvasSource = {
  readonly data: C4Data;
  readonly boundaries: readonly C4BoundaryBox[];
  readonly routes: ReadonlyMap<string, readonly LayoutPoint[]>;
  readonly drawn: ReadonlyMap<string, CardLinkPath>;
  readonly showBoundaries: boolean;
  readonly legend: { readonly x: number; readonly y: number } | null;
  readonly placed: (id: string) => { readonly x: number; readonly y: number } | undefined;
  readonly nodeState: (id: string) => ElementState;
  readonly edgeState: (id: string) => ElementState;
  readonly isDragging: (id: string) => boolean;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
  readonly m: C4Messages;
};

const stateClass = (state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string =>
  classNames(...extra, state.selected && 'is-selected', state.related && 'is-related', state.dimmed && 'is-dimmed');

const presentElement = (element: C4Element, source: C4CanvasSource): C4ElementView | null => {
  const placed = source.placed(element.id);
  if (placed === undefined) return null;
  const state = source.nodeState(element.id);
  const shape = shapeOf(element);
  return {
    id: element.id,
    className: stateClass(
      state,
      'd-node',
      'c4-element',
      `c4-${element.kind}`,
      isExternal(element) && 'is-external',
      shape !== 'box' && `is-${shape}`,
      element.description === null && 'is-brief',
      source.isDragging(element.id) && 'is-dragging',
    ),
    glyph: glyphOf(element),
    shape,
    grillQuestions: source.questionsOf(element),
    target: source.commentRef('node', element.id),
    x: placed.x,
    y: placed.y,
    width: element.width,
    height: element.height,
    selected: state.selected,
    titleText: element.description ?? element.name,
    name: element.name,
    type: elementType(element),
    description: element.description,
  };
};

export const presentCanvas = (source: C4CanvasSource): C4CanvasView => {
  const { data, m } = source;
  const name = (id: string) => data.nodes.find((node) => node.id === id)?.name ?? id;
  const routes = data.edges.map((edge) => {
    const detail = relationshipDetail(edge);
    return {
      id: edge.id,
      label: edge.label,
      ...(detail === null ? {} : { detail }),
      points: source.routes.get(edge.id) ?? [],
    };
  });
  const cards = data.nodes.flatMap((node) => {
    const placed = source.placed(node.id);
    return placed === undefined ? [] : [{ x: placed.x, y: placed.y, width: node.width, height: node.height }];
  });
  const titles = source.boundaries.map((box) => boundaryTitleBox(box, boundaryTitle(box.boundary)));
  const chips = placeLinkLabels(routes, { cards, titles, frames: source.boundaries, routes });
  const items = legendItems(data, m);
  return {
    boundaries: source.showBoundaries
      ? source.boundaries.map((box) => ({
          id: box.boundary.id,
          className: `c4-boundary is-${box.boundary.kind}`,
          name: box.boundary.name,
          type: boundaryType(box.boundary),
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        }))
      : [],
    links: data.edges.map((edge) => {
      const state = source.edgeState(edge.id);
      const body = source.drawn.get(edge.id);
      return {
        id: edge.id,
        className: stateClass(
          state,
          'd-edge',
          'c4-link',
          edge.async && 'is-dashed',
          (state.related || state.selected) && 'is-flowing',
        ),
        target: source.commentRef('edge', edge.id),
        title: edge.description ?? edge.label,
        d: body?.d ?? '',
        end: body?.end ?? null,
        ariaLabel: `${m.edgeLabel(name(edge.from), name(edge.to))}: ${edge.label}`,
        grillQuestions: source.questionsOf(edge),
      };
    }),
    chips: routes.flatMap((route) => {
      const chip = chips.get(route.id);
      if (chip === undefined) return [];
      const detail = route.detail ?? null;
      const full = linkChipWidth(route.label, route.detail);
      return [
        {
          id: route.id,
          className: stateClass(source.edgeState(route.id), 'c4-link-chip', detail !== null && 'is-detailed'),
          label: route.label,
          detail,
          shortened: chip.width < full,
          title: detail === null ? route.label : `${route.label}\n${detail}`,
          x: chip.x,
          y: chip.y,
          width: chip.width,
          height: detail === null ? Math.max(chip.height, LINK_CHIP.height) : chip.height,
        },
      ];
    }),
    elements: data.nodes.flatMap((element) => {
      const view = presentElement(element, source);
      return view === null ? [] : [view];
    }),
    legend:
      source.legend === null || items.length === 0
        ? null
        : { label: m.legend, x: source.legend.x, y: source.legend.y, items },
  };
};

export type C4ToolbarView = { readonly label: string; readonly pressed: boolean } | null;

/** The boundary toggle only shows when the diagram has a boundary to hide. */
export const presentToolbar = (data: C4Data, m: C4Messages, showBoundaries: boolean): C4ToolbarView =>
  data.boundaries.length === 0 ? null : { label: m.boundaries, pressed: showBoundaries };

export const presentDetail = (
  data: C4Data,
  selection: { readonly kind: 'node' | 'edge'; readonly id: string },
  m: C4Messages,
): CanvasDetail | null => {
  const name = (id: string) => data.nodes.find((node) => node.id === id)?.name ?? id;
  if (selection.kind === 'node') {
    const element = data.nodes.find((candidate) => candidate.id === selection.id);
    if (element === undefined) return null;
    const boundary = data.boundaries.find((candidate) => candidate.id === element.boundary);
    return {
      kind: kindLabel(element, m),
      name: element.name,
      fields: [
        { label: m.detailTechnology, value: technologyOf(element) },
        { label: m.detailDescription, value: element.description },
        { label: m.detailBoundary, value: boundary === undefined ? null : boundaryTitle(boundary) },
      ],
    };
  }
  const edge = data.edges.find((candidate) => candidate.id === selection.id);
  if (edge === undefined) return null;
  return {
    kind: m.relationship,
    name: edge.label,
    fields: [
      { label: m.detailFrom, value: name(edge.from) },
      { label: m.detailTo, value: name(edge.to) },
      { label: m.detailTechnology, value: edge.technology },
      { label: m.detailInterface, value: edge.interface },
      { label: m.detailStyle, value: edge.async ? m.asynchronous : m.synchronous },
      { label: m.detailDescription, value: edge.description },
    ],
  };
};
