import * as v from 'valibot';

import type { DiagramEdgeInput, DiagramNodeInput } from '../base/model';

/**
 * Every card has one size, so a C4 diagram lines up on whatever grid the author
 * picks and the shared card router (`../base/card-map/route.ts`) routes it as is.
 */
export const C4_CARD_SIZE = { width: 240, height: 124 } as const;

export const C4_LEVELS = ['context', 'container', 'component'] as const;
export type C4Level = (typeof C4_LEVELS)[number];

export type C4ElementKind = 'person' | 'system' | 'container' | 'component';
export type C4BoundaryKind = 'enterprise' | 'system' | 'container';
export type C4ContainerShape = 'box' | 'database' | 'queue';

/** What each level may draw: a level shows its own kind and the coarser ones around it. */
const LEVEL_KINDS: Readonly<Record<C4Level, readonly C4ElementKind[]>> = {
  context: ['person', 'system'],
  container: ['person', 'system', 'container'],
  component: ['person', 'system', 'container', 'component'],
};

/** A boundary is the thing a level zooms into, so a level frames only what is coarser than its own kind. */
const LEVEL_BOUNDARIES: Readonly<Record<C4Level, readonly C4BoundaryKind[]>> = {
  context: ['enterprise'],
  container: ['enterprise', 'system'],
  component: ['enterprise', 'system', 'container'],
};

const id = v.pipe(v.string(), v.minLength(1));
const text = v.pipe(v.string(), v.minLength(1));

const elementBase = {
  id,
  name: text,
  description: v.optional(v.string()),
  boundary: v.optional(v.string()),
  tags: v.optional(v.array(v.string()), []),
  position: v.strictObject({ x: v.number(), y: v.number() }),
  questions: v.optional(v.string()),
};

const elementSchema = v.variant('kind', [
  v.strictObject({ kind: v.literal('person'), external: v.optional(v.boolean(), false), ...elementBase }),
  v.strictObject({ kind: v.literal('system'), external: v.optional(v.boolean(), false), ...elementBase }),
  v.strictObject({
    kind: v.literal('container'),
    external: v.optional(v.boolean(), false),
    technology: v.optional(v.string()),
    shape: v.optional(v.picklist(['box', 'database', 'queue']), 'box'),
    ...elementBase,
  }),
  v.strictObject({ kind: v.literal('component'), technology: v.optional(v.string()), ...elementBase }),
]);

const boundarySchema = v.variant('kind', [
  v.strictObject({ id, kind: v.literal('enterprise'), name: text }),
  v.strictObject({ id, kind: v.literal('system'), name: text }),
  v.strictObject({ id, kind: v.literal('container'), name: text, technology: v.optional(v.string()) }),
]);

const relationshipSchema = v.strictObject({
  id,
  from: id,
  to: id,
  /** What the relationship is for, read from the caller's side: "Reads records from". */
  label: text,
  technology: v.optional(v.string()),
  /** The interface the target provides; drawn as a ball at the target end. */
  interface: v.optional(v.string()),
  async: v.optional(v.boolean(), false),
  description: v.optional(v.string()),
  questions: v.optional(v.string()),
});

const diagramSchema = v.strictObject({
  level: v.picklist(C4_LEVELS),
  boundaries: v.optional(v.array(boundarySchema), []),
  elements: v.array(elementSchema),
  relationships: v.optional(v.array(relationshipSchema), []),
});

type C4ElementBase = DiagramNodeInput & {
  readonly name: string;
  readonly description: string | null;
  readonly boundary: string | null;
};

export type C4Element =
  | (C4ElementBase & { readonly kind: 'person' | 'system'; readonly external: boolean })
  | (C4ElementBase & {
      readonly kind: 'container';
      readonly external: boolean;
      readonly technology: string | null;
      readonly shape: C4ContainerShape;
    })
  | (C4ElementBase & { readonly kind: 'component'; readonly technology: string | null });

export type C4Boundary = {
  readonly id: string;
  readonly kind: C4BoundaryKind;
  readonly name: string;
  readonly technology: string | null;
};

export type C4Relationship = DiagramEdgeInput & {
  readonly label: string;
  readonly technology: string | null;
  readonly interface: string | null;
  readonly async: boolean;
  readonly description: string | null;
};

export type C4Data = {
  readonly level: C4Level;
  readonly nodes: readonly C4Element[];
  readonly edges: readonly C4Relationship[];
  readonly boundaries: readonly C4Boundary[];
};

export const emptyC4Data = (): C4Data => ({ level: 'context', nodes: [], edges: [], boundaries: [] });

export const isExternal = (element: C4Element): boolean => element.kind !== 'component' && element.external;

export const technologyOf = (element: C4Element): string | null =>
  element.kind === 'container' || element.kind === 'component' ? element.technology : null;

export const shapeOf = (element: C4Element): C4ContainerShape => (element.kind === 'container' ? element.shape : 'box');

type ParsedElement = v.InferOutput<typeof elementSchema>;

const toElement = (parsed: ParsedElement): C4Element => {
  const base = {
    id: parsed.id,
    name: parsed.name,
    description: parsed.description ?? null,
    boundary: parsed.boundary ?? null,
    tags: parsed.tags,
    width: C4_CARD_SIZE.width,
    height: C4_CARD_SIZE.height,
    position: parsed.position,
    ...(parsed.questions === undefined ? {} : { questions: parsed.questions }),
  };
  switch (parsed.kind) {
    case 'person':
    case 'system':
      return { ...base, kind: parsed.kind, external: parsed.external };
    case 'container':
      return {
        ...base,
        kind: 'container',
        external: parsed.external,
        technology: parsed.technology ?? null,
        shape: parsed.shape,
      };
    case 'component':
      return { ...base, kind: 'component', technology: parsed.technology ?? null };
  }
};

const unique = (label: string, ids: readonly string[]): void => {
  const seen = new Set<string>();
  for (const value of ids) {
    if (seen.has(value)) throw new Error(`duplicate ${label} id: ${value}`);
    seen.add(value);
  }
};

export const parseC4Data = (input: unknown): C4Data => {
  const parsed = v.parse(diagramSchema, input);
  const { level } = parsed;
  unique(
    'boundary',
    parsed.boundaries.map((boundary) => boundary.id),
  );
  unique(
    'element',
    parsed.elements.map((element) => element.id),
  );
  unique(
    'relationship',
    parsed.relationships.map((relationship) => relationship.id),
  );
  const boundaries = parsed.boundaries.map((boundary): C4Boundary => {
    if (!LEVEL_BOUNDARIES[level].includes(boundary.kind)) {
      throw new Error(`a ${level} diagram has no ${boundary.kind} boundary: ${boundary.id}`);
    }
    return {
      id: boundary.id,
      kind: boundary.kind,
      name: boundary.name,
      technology: boundary.kind === 'container' ? (boundary.technology ?? null) : null,
    };
  });
  const boundaryIds = new Set(boundaries.map((boundary) => boundary.id));
  const nodes = parsed.elements.map((element) => {
    if (!LEVEL_KINDS[level].includes(element.kind)) {
      throw new Error(`a ${level} diagram has no ${element.kind}: ${element.id}`);
    }
    if (element.boundary !== undefined && !boundaryIds.has(element.boundary)) {
      throw new Error(`unknown boundary: ${element.boundary}`);
    }
    return toElement(element);
  });
  const elementIds = new Set(nodes.map((node) => node.id));
  const edges = parsed.relationships.map((relationship): C4Relationship => {
    if (!elementIds.has(relationship.from)) throw new Error(`unknown relationship source: ${relationship.from}`);
    if (!elementIds.has(relationship.to)) throw new Error(`unknown relationship target: ${relationship.to}`);
    if (relationship.from === relationship.to) throw new Error(`relationship to itself: ${relationship.id}`);
    return {
      id: relationship.id,
      from: relationship.from,
      to: relationship.to,
      label: relationship.label,
      technology: relationship.technology ?? null,
      interface: relationship.interface ?? null,
      async: relationship.async,
      description: relationship.description ?? null,
      tags: [],
      ...(relationship.questions === undefined ? {} : { questions: relationship.questions }),
    };
  });
  return { level, nodes, edges, boundaries };
};
