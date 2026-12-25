import { afterEach, describe, expect, it } from 'vitest';

import type { ContextMenuRequest } from '../../core/context-menu/types';

import { parseTargetRef } from '../../core/target';
import { clickIn, mountInPanelOwner, selectedDetail, shownDetail } from '../base/components/detail-fields.testing';
import { DpkBoardC4 } from './element';
import { defineC4 } from './index';
import { c4Messages } from './messages';
import { C4_CARD_SIZE, parseC4Data } from './model';
import { boundaryTitle, legendItems, relationshipDetail } from './present';

defineC4();

const m = c4Messages('en');

const containerRaw = {
  level: 'container',
  boundaries: [{ id: 'taskly', kind: 'system', name: 'Taskly' }],
  elements: [
    {
      id: 'member',
      kind: 'person',
      name: 'Project member',
      description: 'Updates tasks.',
      position: { x: 0, y: 0 },
    },
    {
      id: 'web',
      kind: 'container',
      name: 'Web app',
      technology: 'React, Vite',
      description: 'Screens for tasks.',
      boundary: 'taskly',
      tags: ['frontend'],
      position: { x: 0, y: 300 },
    },
    {
      id: 'api',
      kind: 'container',
      name: 'API',
      technology: 'Node.js, Hono',
      boundary: 'taskly',
      tags: ['backend'],
      position: { x: 400, y: 300 },
    },
    {
      id: 'db',
      kind: 'container',
      shape: 'database',
      name: 'Tasks DB',
      technology: 'PostgreSQL 16',
      boundary: 'taskly',
      tags: ['backend'],
      position: { x: 400, y: 560 },
    },
    {
      id: 'queue',
      kind: 'container',
      shape: 'queue',
      name: 'Job queue',
      technology: 'Amazon SQS',
      boundary: 'taskly',
      tags: ['backend'],
      position: { x: 800, y: 300 },
    },
    { id: 'mail', kind: 'system', name: 'Mail service', external: true, position: { x: 800, y: 0 } },
  ],
  relationships: [
    { id: 'member-web', from: 'member', to: 'web', label: 'Updates tasks', technology: 'HTTPS' },
    { id: 'web-api', from: 'web', to: 'api', label: 'Calls', technology: 'REST / JSON' },
    { id: 'api-db', from: 'api', to: 'db', label: 'Reads and writes', technology: 'SQL' },
    { id: 'api-queue', from: 'api', to: 'queue', label: 'Enqueues jobs', async: true },
    { id: 'api-mail', from: 'api', to: 'mail', label: 'Sends mail', interface: 'Notifier' },
  ],
};

const settle = async (element: DpkBoardC4): Promise<void> => {
  for (let index = 0; index < 3; index++) await element.updateComplete;
};

const mount = async (raw: unknown = containerRaw): Promise<DpkBoardC4> => {
  const element = new DpkBoardC4();
  element.data = parseC4Data(raw);
  document.body.append(element);
  await settle(element);
  return element;
};

const card = (element: DpkBoardC4, id: string): HTMLElement | null =>
  element.renderRoot.querySelector<HTMLElement>(`[data-element="${id}"]`);

const reviewComment = (element: DpkBoardC4, ref: string): void => {
  const request: ContextMenuRequest = { clientX: 0, clientY: 0, target: parseTargetRef(ref) };
  const groups = element.getContextMenuItems(request) ?? [];
  const entry = groups.flatMap((group) => group.entries).find((candidate) => candidate.id === 'review-comment');
  if (entry?.kind === 'item') entry.run();
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('C4 data', () => {
  it('gives every element the one card size and fills the defaults', () => {
    const data = parseC4Data(containerRaw);
    expect(data.level).toBe('container');
    expect(data.nodes.every((node) => node.width === C4_CARD_SIZE.width && node.height === C4_CARD_SIZE.height)).toBe(
      true,
    );
    expect(data.nodes.find((node) => node.id === 'web')).toMatchObject({
      kind: 'container',
      shape: 'box',
      external: false,
      technology: 'React, Vite',
      boundary: 'taskly',
    });
    expect(data.edges.find((edge) => edge.id === 'api-queue')).toMatchObject({
      async: true,
      technology: null,
      interface: null,
    });
  });

  it('refuses an element finer than its level', () => {
    expect(() =>
      parseC4Data({
        level: 'context',
        elements: [{ id: 'web', kind: 'container', name: 'Web', position: { x: 0, y: 0 } }],
      }),
    ).toThrow('a context diagram has no container: web');
    expect(() =>
      parseC4Data({
        level: 'container',
        elements: [{ id: 'auth', kind: 'component', name: 'Auth', position: { x: 0, y: 0 } }],
      }),
    ).toThrow('a container diagram has no component: auth');
  });

  it('refuses a boundary its level does not zoom into', () => {
    expect(() =>
      parseC4Data({
        level: 'context',
        boundaries: [{ id: 'taskly', kind: 'system', name: 'Taskly' }],
        elements: [],
      }),
    ).toThrow('a context diagram has no system boundary: taskly');
  });

  it('refuses fields another kind owns, unknown references and duplicates', () => {
    const at = { x: 0, y: 0 };
    expect(() =>
      parseC4Data({
        level: 'context',
        elements: [{ id: 'taskly', kind: 'system', name: 'Taskly', technology: 'Node', position: at }],
      }),
    ).toThrow();
    expect(() =>
      parseC4Data({
        level: 'component',
        elements: [{ id: 'auth', kind: 'component', name: 'Auth', external: true, position: at }],
      }),
    ).toThrow();
    expect(() =>
      parseC4Data({
        level: 'context',
        elements: [{ id: 'a', kind: 'person', name: 'A', boundary: 'x', position: at }],
      }),
    ).toThrow('unknown boundary: x');
    expect(() =>
      parseC4Data({
        level: 'context',
        elements: [{ id: 'a', kind: 'person', name: 'A', position: at }],
        relationships: [{ id: 'r', from: 'a', to: 'b', label: 'Uses' }],
      }),
    ).toThrow('unknown relationship target: b');
    expect(() =>
      parseC4Data({
        level: 'context',
        elements: [
          { id: 'a', kind: 'person', name: 'A', position: at },
          { id: 'a', kind: 'system', name: 'B', position: at },
        ],
      }),
    ).toThrow('duplicate element id: a');
    expect(() => parseC4Data({ elements: [] })).toThrow();
  });
});

describe('C4 presentation', () => {
  it('writes a relationship’s interface and technology under its purpose', () => {
    const data = parseC4Data(containerRaw);
    const detail = (id: string) => relationshipDetail(data.edges.find((edge) => edge.id === id) ?? data.edges[0]!);
    expect(detail('member-web')).toBe('[HTTPS]');
    expect(detail('api-queue')).toBeNull();
    expect(detail('api-mail')).toBe('Notifier');
  });

  it('titles a boundary with its name and type', () => {
    expect(boundaryTitle({ id: 'api', kind: 'container', name: 'API', technology: 'Node.js' })).toBe(
      'API [Container: Node.js]',
    );
    expect(boundaryTitle({ id: 'taskly', kind: 'system', name: 'Taskly', technology: null })).toBe(
      'Taskly [Software System]',
    );
  });

  it('keys only what the diagram draws, in notation order', () => {
    expect(legendItems(parseC4Data(containerRaw), m).map((item) => item.key)).toEqual([
      'person',
      'external-system',
      'container',
      'database',
      'queue',
      'async',
      'interface',
    ]);
  });
});

describe('dpk-board-c4', () => {
  it('draws each element with its C4 type, shape and boundary', async () => {
    const element = await mount();
    expect(card(element, 'web')?.querySelector('.c4-type-text')?.textContent).toBe('[Container: React, Vite]');
    expect(card(element, 'member')?.querySelector('.c4-type-text')?.textContent).toBe('[Person]');
    expect(card(element, 'mail')?.classList).toContain('is-external');
    expect(card(element, 'mail')?.querySelector('.c4-type-text')?.textContent).toBe('[External System]');
    expect(card(element, 'db')?.classList).toContain('is-database');
    expect(card(element, 'db')?.querySelector('.c4-shape')).not.toBeNull();
    expect(card(element, 'queue')?.classList).toContain('is-queue');
    expect(element.renderRoot.querySelector('[data-boundary="taskly"]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Taskly [Software System]',
    );
    expect(element.renderRoot.querySelectorAll('[data-legend]')).toHaveLength(7);
  });

  it('dashes an asynchronous relationship and ends a provided interface on a ball', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelector('[data-link="api-queue"]')?.classList).toContain('is-dashed');
    expect(element.renderRoot.querySelector('[data-link="web-api"]')?.classList).not.toContain('is-dashed');
    expect(element.renderRoot.querySelector('[data-link="api-mail"] circle')).not.toBeNull();
    expect(element.renderRoot.querySelector('[data-link="web-api"] circle')).toBeNull();
    const chip = element.renderRoot.querySelector('[data-link-label="web-api"]');
    expect(chip?.querySelector('.c4-link-purpose')?.textContent).toBe('Calls');
    expect(chip?.querySelector('.c4-link-technology')?.textContent).toBe('[REST / JSON]');
  });

  it('keeps the legend below every card and line', async () => {
    const element = await mount();
    const legend = element.renderRoot.querySelector<HTMLElement>('.c4-legend');
    const top = Number.parseFloat(legend?.style.top ?? '0');
    const bottoms = [...element.renderRoot.querySelectorAll<HTMLElement>('[data-element]')].map(
      (node) => Number.parseFloat(node.style.top) + Number.parseFloat(node.style.height),
    );
    expect(top).toBeGreaterThan(Math.max(...bottoms));
  });

  it('highlights the elements a selected element talks to', async () => {
    const element = await mount();
    card(element, 'api')?.click();
    await element.updateComplete;
    expect(card(element, 'api')?.classList).toContain('is-selected');
    expect(card(element, 'web')?.classList).toContain('is-related');
    expect(card(element, 'db')?.classList).toContain('is-related');
    expect(card(element, 'member')?.classList).toContain('is-dimmed');
    expect(element.renderRoot.querySelector('[data-link="web-api"]')?.classList).toContain('is-related');
  });

  it('hides the boundaries on request, and offers no toggle without one', async () => {
    const element = await mount();
    element.renderRoot.querySelector<HTMLButtonElement>('[data-toggle="boundaries"]')?.click();
    await element.updateComplete;
    expect(element.renderRoot.querySelectorAll('[data-boundary]')).toHaveLength(0);
    const plain = await mount({
      level: 'context',
      elements: [{ id: 'a', kind: 'person', name: 'A', position: { x: 0, y: 0 } }],
    });
    expect(plain.renderRoot.querySelector('[data-toggle="boundaries"]')).toBeNull();
  });

  it('filters elements by tag', async () => {
    const element = await mount();
    element.tagFilter = { match: 'any', active: ['backend'] };
    await element.updateComplete;
    expect(
      [...element.renderRoot.querySelectorAll<HTMLElement>('[data-element]')]
        .map((node) => node.dataset['element'])
        .sort((a, b) => (a ?? '').localeCompare(b ?? '')),
    ).toEqual(['api', 'db', 'queue']);
    expect(
      [...element.renderRoot.querySelectorAll<HTMLElement>('[data-link]')]
        .map((node) => node.dataset['link'])
        .sort((a, b) => (a ?? '').localeCompare(b ?? '')),
    ).toEqual(['api-db', 'api-queue']);
  });

  it('names the target of a review comment the way the diagram reads', async () => {
    const element = await mount();
    element.id = 'taskly';
    await settle(element);
    reviewComment(element, 'element:taskly/node/api');
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-target')?.textContent).toBe('API');
    reviewComment(element, 'element:taskly/edge/web-api');
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-target')?.textContent).toBe('Web app → API · Calls');
  });

  it('draws only the figure with chrome="none"', async () => {
    const element = await mount();
    element.chrome = 'none';
    await settle(element);
    const panel = element.renderRoot.querySelector('dpk-dialog-panel');
    expect(panel?.getAttribute('chrome')).toBe('none');
    expect(element.renderRoot.querySelector('dpk-tag-filter')).toBeNull();
    expect(element.renderRoot.querySelectorAll('[data-element]')).toHaveLength(6);
  });
});

describe('C4 detail in the side panel', () => {
  it('lists an element’s technology, description and boundary', async () => {
    const { board, reports } = await mountInPanelOwner('dpk-board-c4', DpkBoardC4, containerRaw);
    await clickIn(board, '[data-element="web"]');
    expect(await shownDetail(selectedDetail(reports))).toEqual({
      kind: 'Container',
      title: 'web',
      name: 'Web app',
      rows: [
        ['Technology', 'React, Vite'],
        ['Description', 'Screens for tasks.'],
        ['Boundary', 'Taskly [Software System]'],
      ],
    });
  });

  it('lists a relationship’s ends, interface and interaction', async () => {
    const { board, reports } = await mountInPanelOwner('dpk-board-c4', DpkBoardC4, containerRaw);
    await clickIn(board, '[data-link-label="api-mail"]');
    const shown = await shownDetail(selectedDetail(reports));
    expect(shown.name).toBe('Sends mail');
    expect(shown.rows).toEqual([
      ['From', 'API'],
      ['To', 'Mail service'],
      ['Interface', 'Notifier'],
      ['Interaction', 'Synchronous'],
    ]);
  });
});
