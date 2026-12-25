import * as v from 'valibot';

import type { FrameBox } from '../base/card-map/frames';
import type { DiagramEdgeInput, DiagramNodeInput } from '../base/model';

/** Artwork is author-supplied so no icon set is shipped in the bundle, and the vendor terms stay the author's to honour. */
export const SERVICE_SIZE = { width: 220, height: 112 } as const;

const artworkSchema = v.strictObject({
  src: v.pipe(v.string(), v.minLength(1)),
  alt: v.pipe(v.string(), v.minLength(1)),
  license: v.optional(v.string()),
});

const serviceSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  name: v.pipe(v.string(), v.minLength(1)),
  description: v.optional(v.string()),
  boundary: v.optional(v.string()),
  /** Fallback glyph when there is no artwork, e.g. `DB`. */
  symbol: v.optional(v.string()),
  tags: v.optional(v.array(v.string()), []),
  artwork: v.optional(artworkSchema),
  position: v.strictObject({ x: v.number(), y: v.number() }),
  questions: v.optional(v.string()),
});

const boundarySchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  label: v.pipe(v.string(), v.minLength(1)),
  kind: v.optional(v.picklist(['internal', 'external']), 'internal'),
});

const linkSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  from: v.pipe(v.string(), v.minLength(1)),
  to: v.pipe(v.string(), v.minLength(1)),
  label: v.optional(v.string()),
});

const diagramSchema = v.strictObject({
  boundaries: v.optional(v.array(boundarySchema), []),
  services: v.array(serviceSchema),
  links: v.optional(v.array(linkSchema), []),
});

export type BoundaryKind = 'internal' | 'external';

export type ArchitectureBoundary = {
  readonly id: string;
  readonly label: string;
  readonly kind: BoundaryKind;
};

export type ServiceArtwork = {
  readonly src: string;
  readonly alt: string;
  readonly license: string | null;
};

export type ArchitectureService = DiagramNodeInput & {
  readonly name: string;
  readonly description: string | null;
  readonly boundary: string | null;
  readonly symbol: string | null;
  readonly artwork: ServiceArtwork | null;
};

export type ArchitectureLink = DiagramEdgeInput & {
  readonly label: string | null;
};

export type ArchitectureData = {
  readonly nodes: readonly ArchitectureService[];
  readonly edges: readonly ArchitectureLink[];
  readonly boundaries: readonly ArchitectureBoundary[];
};

export type BoundaryBox = FrameBox<ArchitectureBoundary>;

export const emptyArchitectureData = (): ArchitectureData => ({ nodes: [], edges: [], boundaries: [] });

export const parseArchitectureData = (input: unknown): ArchitectureData => {
  const parsed = v.parse(diagramSchema, input);
  const boundaryIds = new Set<string>();
  for (const boundary of parsed.boundaries) {
    if (boundaryIds.has(boundary.id)) throw new Error(`duplicate boundary id: ${boundary.id}`);
    boundaryIds.add(boundary.id);
  }
  const ids = new Set<string>();
  const nodes = parsed.services.map((service) => {
    if (ids.has(service.id)) throw new Error(`duplicate service id: ${service.id}`);
    ids.add(service.id);
    if (service.boundary !== undefined && !boundaryIds.has(service.boundary)) {
      throw new Error(`unknown boundary: ${service.boundary}`);
    }
    return {
      id: service.id,
      name: service.name,
      description: service.description ?? null,
      boundary: service.boundary ?? null,
      symbol: service.symbol ?? null,
      artwork: service.artwork
        ? { src: service.artwork.src, alt: service.artwork.alt, license: service.artwork.license ?? null }
        : null,
      tags: service.tags,
      width: SERVICE_SIZE.width,
      height: SERVICE_SIZE.height,
      position: service.position,
      ...(service.questions === undefined ? {} : { questions: service.questions }),
    } satisfies ArchitectureService;
  });
  const edgeIds = new Set<string>();
  const edges = parsed.links.map((link) => {
    if (edgeIds.has(link.id)) throw new Error(`duplicate link id: ${link.id}`);
    edgeIds.add(link.id);
    if (!ids.has(link.from)) throw new Error(`unknown link source: ${link.from}`);
    if (!ids.has(link.to)) throw new Error(`unknown link target: ${link.to}`);
    return {
      id: link.id,
      from: link.from,
      to: link.to,
      label: link.label ?? null,
      tags: [],
    } satisfies ArchitectureLink;
  });
  return {
    nodes,
    edges,
    boundaries: parsed.boundaries.map((boundary) => ({
      id: boundary.id,
      label: boundary.label,
      kind: boundary.kind,
    })),
  };
};

export { boundaryBoxes } from '../base/card-map/frames';
