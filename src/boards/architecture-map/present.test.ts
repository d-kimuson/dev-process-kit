import { describe, expect, it } from 'vitest';

import { presentCardLinkPaths } from '../base/card-map/links';
import { architectureMapMessages } from './messages';
import { boundaryBoxes, parseArchitectureData, type ArchitectureData } from './model';
import { monogram, presentCanvas, presentDetail, presentToolbar, type ArchCanvasSource } from './present';

const m = architectureMapMessages('en');

const data = (): ArchitectureData => {
  const items = parseArchitectureData({
    boundaries: [{ id: 'core', label: 'Core', kind: 'internal' }],
    services: [
      { id: 'web', name: 'Web App', boundary: 'core', description: 'The shop', position: { x: 0, y: 100 } },
      { id: 'api', name: 'Orders API', boundary: 'core', position: { x: 400, y: 100 } },
    ],
    links: [{ id: 'web-api', from: 'web', to: 'api', label: 'HTTPS' }],
  });
  return items;
};

const source = (overrides: Partial<ArchCanvasSource> = {}): ArchCanvasSource => {
  const items = data();
  return {
    data: items,
    boundaries: boundaryBoxes(items.nodes, items.boundaries),
    routes: new Map([
      [
        'web-api',
        [
          { x: 200, y: 140 },
          { x: 400, y: 140 },
        ],
      ],
    ]),
    drawn: new Map([['web-api', { d: 'M200,140L400,140', end: null }]]),
    showBoundaries: true,
    placed: (id) => ({ x: id === 'web' ? 0 : 400, y: 100 }),
    nodeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
    edgeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
    isDragging: () => false,
    commentRef: (kind, id) => `element:/arch/${kind}/${id}`,
    questionsOf: (item) => item.questions ?? null,
    m,
    ...overrides,
  };
};

describe('architecture-map presentation', () => {
  it('derives a monogram from the initials, or the first glyph of a Japanese name', () => {
    expect(monogram('Web App')).toBe('WA');
    expect(monogram('orders-api')).toBe('OA');
    expect(monogram('注文サービス')).toBe('注');
  });

  it('marks a selected service and its flowing link', () => {
    const view = presentCanvas(
      source({
        nodeState: (id) => ({ selected: id === 'web', related: false, dimmed: false, depth: null }),
        edgeState: () => ({ selected: true, related: true, dimmed: false, depth: null }),
      }),
    );
    const web = view.services.find((service) => service.id === 'web');
    expect(web?.className).toContain('is-selected');
    expect(web?.className).not.toContain('is-brief');
    expect(view.services.find((service) => service.id === 'api')?.className).toContain('is-brief');
    expect(view.links[0]?.className).toContain('is-flowing');
    expect(view.links[0]?.d).toBe('M200,140L400,140');
  });

  it('draws no boundary frame once it is toggled off', () => {
    expect(presentCanvas(source()).boundaries).toHaveLength(1);
    expect(presentCanvas(source({ showBoundaries: false })).boundaries).toEqual([]);
  });

  it('marks a wrapped or shortened label chip', () => {
    const view = presentCanvas(
      source({
        data: {
          ...data(),
          edges: [{ ...data().edges[0]!, label: 'A rather long protocol label that will not fit one line' }],
        },
      }),
    );
    const chip = view.chips[0];
    expect(chip?.label).toContain('A rather long');
    expect(chip?.wrapped || chip?.shortened).toBe(true);
  });

  it('memoises the drawn paths per route signature and skips jumps mid-drag', () => {
    const routes = new Map([
      [
        'web-api',
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
      ],
    ]);
    const first = presentCardLinkPaths({ routes, dragging: false, cache: null });
    expect(first.cache).not.toBeNull();
    const second = presentCardLinkPaths({ routes, dragging: false, cache: first.cache });
    expect(second.cache).toBe(first.cache);
    const dragged = presentCardLinkPaths({ routes, dragging: true, cache: first.cache });
    expect(dragged.cache).toBeNull();
    expect(dragged.drawn.get('web-api')?.end).not.toBeNull();
  });

  it('reports the boundary toggle state', () => {
    expect(presentToolbar(m, true)).toEqual({ label: m.boundaries, pressed: true });
  });

  it('describes the selected service and link', () => {
    const items = data();
    expect(presentDetail(items, { kind: 'node', id: 'web' }, m)).toEqual({
      kind: m.node,
      name: 'Web App',
      fields: [
        { label: m.detailDescription, value: 'The shop' },
        { label: m.detailBoundary, value: 'Core' },
      ],
    });
    expect(presentDetail(items, { kind: 'edge', id: 'web-api' }, m)).toEqual({
      kind: m.edge,
      name: 'HTTPS',
      fields: [
        { label: m.detailFrom, value: 'Web App' },
        { label: m.detailTo, value: 'Orders API' },
      ],
    });
  });
});
