import { afterEach, describe, expect, it } from 'vitest';

import type { ContextMenuRequest } from '../../core/context-menu/types';

import { parseTargetRef } from '../../core/target';
import { DpkBoardTreeDiagram } from './element';
import { defineTreeDiagram } from './index';
import { treeDiagramMessages } from './messages';
import { ADD_CHILD, MOVE_NODE, ancestorsOf, moveTargets, parseTreeData, reduceTreeActions, visibleTree } from './model';

defineTreeDiagram();

const m = treeDiagramMessages('en');

const raw = {
  direction: 'down',
  maxDepth: 2,
  kinds: [
    { id: 'page', label: 'Page', tone: 'blue', emphasis: true },
    { id: 'ui', label: 'UI', tone: 'violet' },
  ],
  linkKinds: [{ id: 'event', label: 'Event', line: 'dashed', tone: 'amber' }],
  root: {
    id: 'app',
    label: 'App',
    children: [
      {
        id: 'checkout',
        label: 'Checkout',
        kind: 'page',
        tags: ['buy'],
        children: [
          { id: 'cart', label: 'Cart', edgeLabel: 'items', children: [{ id: 'line', label: 'Line', kind: 'ui' }] },
          { id: 'pay', label: 'Pay', collapsed: true, children: [{ id: 'card', label: 'Card' }] },
        ],
      },
      { id: 'help', label: 'Help' },
    ],
  },
  links: [{ id: 'submit', from: 'pay', to: 'checkout', kind: 'event', label: 'onSubmit' }],
};

const action = (id: string, type: string, node: string, payload: unknown) => ({
  id,
  type,
  target: { type: 'element', id: `tree/node/${node}` },
  payload,
  createdAt: '2026-12-25T00:00:00.000Z',
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('tree data', () => {
  it('flattens the nested tree with depth, parent and edge labels', () => {
    const data = parseTreeData(raw);
    expect(data.nodes.map((node) => node.id)).toEqual(['app', 'checkout', 'cart', 'line', 'pay', 'card', 'help']);
    expect(data.nodes.find((node) => node.id === 'cart')).toMatchObject({
      parent: 'checkout',
      depth: 2,
      edgeLabel: 'items',
    });
    expect(data.edges.find((edge) => edge.id === 'line')).toMatchObject({ from: 'cart', to: 'line' });
    expect(data.links[0]).toMatchObject({ end: 'arrow', kind: 'event' });
  });

  it('marks nodes past maxDepth as too deep', () => {
    const data = parseTreeData(raw);
    expect(data.nodes.filter((node) => node.tooDeep).map((node) => node.id)).toEqual(['line', 'card']);
  });

  it('refuses duplicate ids, unknown kinds and links to unknown nodes', () => {
    const withChildren = (children: unknown[]) => ({ root: { id: 'a', label: 'A', children } });
    expect(() => parseTreeData(withChildren([{ id: 'a', label: 'B' }]))).toThrow(/duplicate node id/);
    expect(() => parseTreeData(withChildren([{ id: 'b', label: 'B', kind: 'nope' }]))).toThrow(/unknown kind/);
    expect(() => parseTreeData({ ...withChildren([]), links: [{ id: 'l', from: 'a', to: 'x' }] })).toThrow(
      /unknown node/,
    );
    expect(() =>
      parseTreeData({ ...withChildren([{ id: 'b', label: 'B' }]), links: [{ id: 'b', from: 'a', to: 'b' }] }),
    ).toThrow(/already a node id/);
    expect(() =>
      parseTreeData({ ...withChildren([{ id: 'b', label: 'B' }]), links: [{ id: 'l', from: 'a', to: 'b', end: 'x' }] }),
    ).toThrow();
    expect(() => parseTreeData({ root: { id: 'a', label: 'A', typo: true } })).toThrow();
  });
});

describe('tree actions', () => {
  it('adds a child at an index and moves a subtree under another parent', () => {
    const { data, results } = reduceTreeActions(m, parseTreeData(raw), [
      action('a1', ADD_CHILD, 'checkout', { id: 'coupon', label: 'Coupon', index: 0 }),
      action('a2', MOVE_NODE, 'cart', { parent: 'help' }),
    ]);
    expect(data.nodes.find((node) => node.id === 'checkout')?.children).toEqual(['coupon', 'pay']);
    expect(data.nodes.find((node) => node.id === 'line')).toMatchObject({ parent: 'cart', depth: 3 });
    expect(data.nodes.find((node) => node.id === 'cart')).toMatchObject({ parent: 'help', changed: true });
    expect(results.map((result) => result.summary)).toEqual([
      m.addSummary('Checkout', 'Coupon'),
      m.moveSummary('Cart', 'Help'),
    ]);
  });

  it('reorders among siblings by moving under the same parent', () => {
    const { data } = reduceTreeActions(m, parseTreeData(raw), [
      action('a1', MOVE_NODE, 'pay', { parent: 'checkout', index: 0 }),
    ]);
    expect(data.nodes.find((node) => node.id === 'checkout')?.children).toEqual(['pay', 'cart']);
  });

  it('reports what it cannot apply and leaves the data alone', () => {
    const base = parseTreeData(raw);
    const { data, results } = reduceTreeActions(m, base, [
      action('gone', ADD_CHILD, 'nowhere', { id: 'x', label: 'X' }),
      action('dup', ADD_CHILD, 'help', { id: 'cart', label: 'Cart' }),
      action('root', MOVE_NODE, 'app', { parent: 'help' }),
      action('cycle', MOVE_NODE, 'checkout', { parent: 'line' }),
      action('unknown', MOVE_NODE, 'cart', { parent: 'nowhere' }),
      action('odd', 'RENAME', 'cart', {}),
    ]);
    expect(data).toBe(base);
    expect(results.map((result) => [result.id, result.stale])).toEqual([
      ['gone', 'target-missing'],
      ['dup', 'constraint-violated'],
      ['root', 'constraint-violated'],
      ['cycle', 'constraint-violated'],
      ['unknown', 'constraint-violated'],
      ['odd', 'unsupported-action-type'],
    ]);
  });

  it('offers every node outside the moved subtree as a new parent', () => {
    const data = parseTreeData(raw);
    expect(moveTargets(data, 'checkout').map((node) => node.id)).toEqual(['app', 'help']);
    expect(ancestorsOf(data, 'line')).toEqual(['cart', 'checkout', 'app']);
  });
});

describe('tree visibility', () => {
  it('hides a collapsed node’s descendants and the links that touch them', () => {
    const visible = visibleTree(parseTreeData(raw), null, new Set(['checkout']));
    expect(visible.nodes.map((node) => node.id)).toEqual(['app', 'checkout', 'help']);
    expect(visible.links).toEqual([]);
  });

  it('keeps a tag match’s path to the root and its subtree', () => {
    const visible = visibleTree(parseTreeData(raw), (node) => node.tags.includes('buy'), new Set());
    expect(visible.nodes.map((node) => node.id)).toEqual(['app', 'checkout', 'cart', 'line', 'pay', 'card']);
    expect(visibleTree(parseTreeData(raw), () => false, new Set()).nodes).toEqual([]);
  });
});

const settle = async (element: DpkBoardTreeDiagram): Promise<void> => {
  for (let index = 0; index < 3; index++) await element.updateComplete;
};

const mount = async (): Promise<DpkBoardTreeDiagram> => {
  const element = new DpkBoardTreeDiagram();
  element.id = 'tree';
  element.data = parseTreeData(raw);
  document.body.append(element);
  await settle(element);
  return element;
};

const shown = (element: DpkBoardTreeDiagram): string[] =>
  [...element.renderRoot.querySelectorAll<HTMLElement>('[data-node]')].map((node) => node.dataset['node'] ?? '');

const reviewComment = (element: DpkBoardTreeDiagram, ref: string): void => {
  const request: ContextMenuRequest = { clientX: 0, clientY: 0, target: parseTargetRef(ref) };
  const groups = element.getContextMenuItems(request) ?? [];
  const entry = groups.flatMap((group) => group.entries).find((candidate) => candidate.id === 'review-comment');
  if (entry?.kind === 'item') entry.run();
};

const key = (element: DpkBoardTreeDiagram, id: string, name: string): void => {
  element.renderRoot
    .querySelector<HTMLElement>(`[data-node="${id}"]`)
    ?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
};

const focused = (element: DpkBoardTreeDiagram): string | undefined =>
  (element.renderRoot as ShadowRoot).activeElement instanceof HTMLElement
    ? ((element.renderRoot as ShadowRoot).activeElement as HTMLElement).dataset['node']
    : undefined;

describe('dpk-board-tree-diagram', () => {
  it('starts authored collapsed nodes folded, with a count of what they hide', async () => {
    const element = await mount();
    expect(shown(element)).not.toContain('card');
    expect(element.renderRoot.querySelector('[data-toggle="pay"]')?.textContent?.trim()).toBe(m.hiddenCount(1));
    element.toggle('pay', false);
    await settle(element);
    expect(shown(element)).toContain('card');
  });

  it('exposes the nodes as an APG tree', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelector('[role="tree"]')).not.toBeNull();
    const checkout = element.renderRoot.querySelector('[data-node="checkout"]');
    expect(checkout?.getAttribute('role')).toBe('treeitem');
    expect(checkout?.getAttribute('aria-level')).toBe('2');
    expect(checkout?.getAttribute('aria-expanded')).toBe('true');
    expect(element.renderRoot.querySelector('[data-node="pay"]')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('moves focus and folds with the arrow keys', async () => {
    const element = await mount();
    key(element, 'checkout', 'ArrowRight');
    await settle(element);
    expect(focused(element)).toBe('cart');
    key(element, 'cart', 'ArrowLeft');
    await settle(element);
    expect(shown(element)).not.toContain('line');
    expect(focused(element)).toBe('cart');
    key(element, 'cart', 'ArrowLeft');
    await settle(element);
    expect(focused(element)).toBe('checkout');
    key(element, 'checkout', 'ArrowLeft');
    await settle(element);
    expect(shown(element)).not.toContain('cart');
  });

  it('highlights a selected node’s ancestors and descendants and flags too-deep nodes', async () => {
    const element = await mount();
    element.select({ kind: 'node', id: 'cart' });
    await settle(element);
    const cls = (id: string) => element.renderRoot.querySelector(`[data-node="${id}"]`)?.className ?? '';
    expect(cls('checkout')).toContain('is-related');
    expect(cls('line')).toContain('is-related');
    expect(cls('help')).toContain('is-dimmed');
    expect(cls('line')).toContain('is-too-deep');
    expect(element.renderRoot.querySelector('[data-node="line"] .tree-deep')?.textContent).toBe(m.tooDeep);
  });

  it('records a moved node through the hosting template', async () => {
    const element = await mount();
    element.addEventListener('dpk-element-action', (event) => {
      if (!(event instanceof CustomEvent)) return;
      event.preventDefault();
      const detail: { type: string; target: string; payload: unknown } = event.detail;
      element.elementActions = [
        ...element.elementActions,
        {
          id: `a${element.elementActions.length}`,
          type: detail.type,
          target: { type: 'element', id: detail.target.slice('element:'.length) },
          payload: detail.payload,
          createdAt: '2026-12-25T00:00:00.000Z',
        },
      ];
    });
    element.select({ kind: 'node', id: 'cart' });
    await settle(element);
    const select = element.renderRoot.querySelector<HTMLSelectElement>('.tree-actions [data-action="move"]');
    if (!select) throw new Error('no move select');
    select.value = 'help';
    select.dispatchEvent(new Event('change'));
    await settle(element);
    expect(element.elementActions[0]).toMatchObject({
      type: MOVE_NODE,
      target: { id: 'tree/node/cart' },
      payload: { parent: 'help' },
    });
  });

  it('offers nodes and links as comment targets named the way the diagram reads', async () => {
    const element = await mount();
    const values = element.commentTargets.map((target) => target.value);
    expect(values).toContain('element:tree/node/card');
    expect(values).toContain('element:tree/link/submit');
    expect(values.some((value) => value.includes('/edge/'))).toBe(false);
    reviewComment(element, 'element:tree/node/cart');
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-target')?.textContent).toBe('Cart');
  });

  it('draws only the figure with chrome="none"', async () => {
    const element = await mount();
    element.chrome = 'none';
    await settle(element);
    expect(element.renderRoot.querySelector('dpk-dialog-panel')?.getAttribute('chrome')).toBe('none');
    expect(element.renderRoot.querySelector('dpk-tag-filter')).toBeNull();
    expect(shown(element)).toHaveLength(6);
  });
});
