import type { LayoutPoint } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/components/detail-fields';
import type { ArchitectureMapMessages } from './messages';
import type { ArchitectureData, ArchitectureService, BoundaryBox } from './model';

import { END_MARKERS, type EdgeEndView } from '../../components/diagram/edge';
import { jumpedPaths } from '../../lib/layout/line-jumps';
import { endFrame, stepsData, type PathStep } from '../../lib/layout/path-steps';
import { classNames, type ElementState } from '../base/model';
import { LINK_CHIP, boundaryTitleBox, linkChipWidth, placeLinkLabels } from './labels';
import { LANE } from './route';

/** Length of an arrowhead along its link. */
const ARROW_LENGTH = 11;

/**
 * Every bend rounded, and the run into the arrowhead kept straight for the
 * head's whole length. A corner takes at most half of the shorter run beside
 * it, so the lane-sized runs always fit.
 */
export const archLinkSteps = (points: readonly LayoutPoint[]): readonly PathStep[] => {
  const radius = LANE / 2;
  const steps: PathStep[] = [];
  points.forEach((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    if (before === undefined) {
      steps.push({ kind: 'move', to: point });
      return;
    }
    if (after === undefined) {
      steps.push({ kind: 'line', to: point });
      return;
    }
    const enter = Math.min(radius, (Math.abs(point.x - before.x) + Math.abs(point.y - before.y)) / 2);
    const ahead = Math.abs(after.x - point.x) + Math.abs(after.y - point.y);
    const leave = Math.min(radius, index === points.length - 2 ? Math.max(0, ahead - ARROW_LENGTH) : ahead / 2);
    const enterAt = {
      x: point.x - Math.sign(point.x - before.x) * enter,
      y: point.y - Math.sign(point.y - before.y) * enter,
    };
    const leaveAt = {
      x: point.x + Math.sign(after.x - point.x) * leave,
      y: point.y + Math.sign(after.y - point.y) * leave,
    };
    steps.push({ kind: 'line', to: enterAt }, { kind: 'quad', control: point, to: leaveAt });
  });
  return steps;
};

/** The tile's text for a service with neither artwork nor a symbol. */
export const monogram = (name: string): string => {
  const words = name
    .trim()
    .split(/[\s\-_/・]+/u)
    .filter((word) => word !== '');
  const glyph = (word: string | undefined): string => {
    const point = word?.codePointAt(0);
    return point === undefined ? '' : String.fromCodePoint(point);
  };
  const first = glyph(words[0]);
  if ((first.codePointAt(0) ?? 0) >= 0x2e80) return first;
  const second = glyph(words[1]);
  return `${first}${/^[A-Za-z0-9]$/u.test(second) ? second : ''}`.toUpperCase();
};

export type ArchDrawnLink = { readonly d: string; readonly end: EdgeEndView | null };

export type ArchPathCache = {
  readonly signature: string;
  readonly byId: ReadonlyMap<string, string>;
};

/**
 * The jump pass needs no bundle: no link shares a trunk with another here.
 * Memoised by route signature, so a selection reuses its own paths; mid-drag
 * the lines draw plain.
 */
export const presentLinkPaths = (input: {
  readonly routes: ReadonlyMap<string, readonly LayoutPoint[]>;
  readonly dragging: boolean;
  readonly cache: ArchPathCache | null;
}): { readonly cache: ArchPathCache | null; readonly drawn: ReadonlyMap<string, ArchDrawnLink> } => {
  const lines = new Map<string, readonly PathStep[]>();
  const ends = new Map<string, EdgeEndView>();
  for (const [id, route] of input.routes) {
    lines.set(id, archLinkSteps(route));
    if (route.length >= 2) ends.set(id, { side: 'end', marker: END_MARKERS.arrow, frame: endFrame(route, 'end') });
  }
  const assemble = (data: ReadonlyMap<string, string>): ReadonlyMap<string, ArchDrawnLink> =>
    new Map([...data].map(([id, d]) => [id, { d, end: ends.get(id) ?? null }] as const));
  if (input.dragging) {
    return {
      cache: null,
      drawn: assemble(new Map([...lines].map(([id, steps]) => [id, stepsData(steps)] as const))),
    };
  }
  const signature = [...lines].map(([id, steps]) => `${id}:${stepsData(steps)}`).join('|');
  if (input.cache?.signature === signature) return { cache: input.cache, drawn: assemble(input.cache.byId) };
  const jumped = jumpedPaths(lines, new Set(lines.keys()), { clearance: END_MARKERS.arrow.reach });
  return { cache: { signature, byId: jumped }, drawn: assemble(jumped) };
};

export type ArchBoundaryView = {
  readonly id: string;
  readonly className: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type ArchLinkView = {
  readonly id: string;
  readonly className: string;
  readonly target: string;
  readonly title: string;
  readonly d: string;
  readonly end: EdgeEndView | null;
  readonly ariaLabel: string;
};

export type ArchChipView = {
  readonly id: string;
  readonly className: string;
  readonly label: string;
  readonly wrapped: boolean;
  readonly shortened: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type ArchServiceView = {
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
  readonly description: string | null;
  readonly symbol: string | null;
  readonly monogram: string;
  readonly artwork: { readonly src: string; readonly alt: string; readonly credit: string | null } | null;
};

export type ArchCanvasView = {
  readonly boundaries: readonly ArchBoundaryView[];
  readonly links: readonly ArchLinkView[];
  readonly chips: readonly ArchChipView[];
  readonly services: readonly ArchServiceView[];
};

export type ArchCanvasSource = {
  readonly data: ArchitectureData;
  readonly boundaries: readonly BoundaryBox[];
  readonly routes: ReadonlyMap<string, readonly LayoutPoint[]>;
  readonly drawn: ReadonlyMap<string, ArchDrawnLink>;
  readonly showBoundaries: boolean;
  readonly placed: (id: string) => { readonly x: number; readonly y: number } | undefined;
  readonly nodeState: (id: string) => ElementState;
  readonly edgeState: (id: string) => ElementState;
  readonly isDragging: (id: string) => boolean;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
  readonly m: ArchitectureMapMessages;
};

const elementClass = (state: ElementState, ...extra: readonly (string | false | null | undefined)[]): string =>
  classNames(...extra, state.selected && 'is-selected', state.related && 'is-related', state.dimmed && 'is-dimmed');

const presentService = (service: ArchitectureService, source: ArchCanvasSource): ArchServiceView | null => {
  const placed = source.placed(service.id);
  if (placed === undefined) return null;
  const state = source.nodeState(service.id);
  return {
    id: service.id,
    className: elementClass(
      state,
      'd-node',
      'arch-service',
      service.description === null && 'is-brief',
      source.isDragging(service.id) && 'is-dragging',
    ),
    grillQuestions: source.questionsOf(service),
    target: source.commentRef('node', service.id),
    x: placed.x,
    y: placed.y,
    width: service.width,
    height: service.height,
    selected: state.selected,
    titleText: service.description ?? service.name,
    name: service.name,
    description: service.description,
    symbol: service.symbol,
    monogram: monogram(service.name),
    artwork:
      service.artwork === null
        ? null
        : {
            src: service.artwork.src,
            alt: service.artwork.alt,
            credit: service.artwork.license === null ? null : source.m.artworkCredit(service.artwork.license),
          },
  };
};

export const presentCanvas = (source: ArchCanvasSource): ArchCanvasView => {
  const { data, m } = source;
  const name = (id: string) => data.nodes.find((node) => node.id === id)?.name ?? id;
  const routes = data.edges.map((link) => ({
    id: link.id,
    label: link.label,
    points: source.routes.get(link.id) ?? [],
  }));
  const cards = data.nodes.flatMap((node) => {
    const placed = source.placed(node.id);
    return placed === undefined ? [] : [{ x: placed.x, y: placed.y, width: node.width, height: node.height }];
  });
  const titles = source.boundaries.map((box) => boundaryTitleBox(box, box.boundary.label));
  const chips = placeLinkLabels(
    routes.flatMap((route) => (route.label === null ? [] : [{ ...route, label: route.label }])),
    { cards, titles, frames: source.boundaries, routes },
  );
  return {
    boundaries: source.showBoundaries
      ? source.boundaries.map((box) => ({
          id: box.boundary.id,
          className: `arch-boundary ${box.boundary.kind === 'external' ? 'is-external' : ''}`,
          label: box.boundary.label,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        }))
      : [],
    links: data.edges.map((link) => {
      const state = source.edgeState(link.id);
      const body = source.drawn.get(link.id);
      return {
        id: link.id,
        className: elementClass(state, 'd-edge', 'arch-link', (state.related || state.selected) && 'is-flowing'),
        target: source.commentRef('edge', link.id),
        title: link.label ?? link.id,
        d: body?.d ?? '',
        end: body?.end ?? null,
        ariaLabel: m.edgeLabel(name(link.from), name(link.to)),
      };
    }),
    chips: data.edges.flatMap((link) => {
      const chip = chips.get(link.id);
      if (chip === undefined || link.label === null) return [];
      return [
        {
          id: link.id,
          className: elementClass(source.edgeState(link.id), 'arch-link-chip'),
          label: link.label,
          wrapped: chip.height > LINK_CHIP.height,
          shortened: chip.height === LINK_CHIP.height && chip.width < linkChipWidth(link.label),
          x: chip.x,
          y: chip.y,
          width: chip.width,
          height: chip.height,
        },
      ];
    }),
    services: data.nodes.flatMap((service) => {
      const view = presentService(service, source);
      return view === null ? [] : [view];
    }),
  };
};

export type ArchToolbarView = {
  readonly label: string;
  readonly pressed: boolean;
};

export const presentToolbar = (m: ArchitectureMapMessages, showBoundaries: boolean): ArchToolbarView => ({
  label: m.boundaries,
  pressed: showBoundaries,
});

export const presentDetail = (
  data: ArchitectureData,
  selection: { readonly kind: 'node' | 'edge'; readonly id: string },
  m: ArchitectureMapMessages,
): CanvasDetail | null => {
  const name = (id: string) => data.nodes.find((node) => node.id === id)?.name ?? id;
  if (selection.kind === 'node') {
    const service = data.nodes.find((candidate) => candidate.id === selection.id);
    if (service === undefined) return null;
    const boundary = data.boundaries.find((candidate) => candidate.id === service.boundary);
    return {
      kind: m.node,
      name: service.name,
      fields: [
        { label: m.detailDescription, value: service.description },
        { label: m.detailBoundary, value: boundary?.label ?? null },
      ],
    };
  }
  const link = data.edges.find((candidate) => candidate.id === selection.id);
  if (link === undefined) return null;
  return {
    kind: m.edge,
    name: link.label ?? m.edgeLabel(name(link.from), name(link.to)),
    fields: [
      { label: m.detailFrom, value: name(link.from) },
      { label: m.detailTo, value: name(link.to) },
    ],
  };
};
