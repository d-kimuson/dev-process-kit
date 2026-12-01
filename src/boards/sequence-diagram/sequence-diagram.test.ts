import { afterEach, describe, expect, it } from 'vitest';

import type { ContextMenuRequest } from '../../core/context-menu/types';

import { EMPTY_CHECK_STATE, withEnabled } from '../../core/check-mode';
import { collectCheckBindings } from '../../core/shell/check-mode-badges';
import { parseTargetRef } from '../../core/target';
import { DpkBoardSequenceDiagram } from './element';
import { defineSequenceDiagram } from './index';
import { sequenceDiagramMessages } from './messages';
import {
  estimateLabelLines,
  flattenMessages,
  layoutSequence,
  messageNumbers,
  parseSequenceData,
  pruneItems,
} from './model';

defineSequenceDiagram();

const m = sequenceDiagramMessages('en');

const raw = {
  participants: [
    { id: 'browser', name: 'ブラウザ', role: '購入者', symbol: 'UI' },
    { id: 'api', name: 'Order API', role: '注文の整合性', symbol: 'API' },
    { id: 'db', name: 'Database', role: '注文の記録', symbol: 'DB' },
    { id: 'payment', name: 'Payment', role: '決済プロバイダ', kind: 'external', description: '外部の決済事業者。' },
  ],
  items: [
    {
      kind: 'message',
      id: 'm1',
      from: 'browser',
      to: 'api',
      title: 'POST /orders',
      tags: ['正常系'],
      guard: '購入者が確定済み',
      detail: '冪等キーを送る。',
    },
    {
      kind: 'fragment',
      id: 'payment-result',
      operator: 'alt',
      title: '決済結果',
      branches: [
        {
          label: '支払完了',
          items: [
            { kind: 'message', id: 'm2', from: 'api', to: 'payment', title: 'POST /payments', tags: ['正常系'] },
            {
              kind: 'message',
              id: 'm3',
              from: 'payment',
              to: 'api',
              title: 'succeeded',
              style: 'response',
              tags: ['正常系', '非同期'],
            },
          ],
        },
        {
          label: 'カード拒否',
          items: [
            {
              kind: 'message',
              id: 'm4',
              from: 'payment',
              to: 'api',
              title: 'payment_failed',
              style: 'response',
              tags: ['決済失敗'],
            },
          ],
        },
      ],
    },
    {
      kind: 'message',
      id: 'm5',
      from: 'api',
      to: 'browser',
      title: '201 Created',
      style: 'response',
      tags: ['正常系'],
    },
    {
      kind: 'fragment',
      id: 'duplicate',
      operator: 'loop',
      title: '通知の重複排除',
      collapsed: true,
      branches: [
        {
          label: '重複受信',
          items: [{ kind: 'message', id: 'm6', from: 'api', to: 'db', title: 'event_id 登録', tags: ['非同期'] }],
        },
      ],
    },
  ],
} as const;

const settle = async (element: DpkBoardSequenceDiagram): Promise<void> => {
  for (let index = 0; index < 3; index++) await element.updateComplete;
};

const mount = async (lang?: string): Promise<DpkBoardSequenceDiagram> => {
  const element = new DpkBoardSequenceDiagram();
  if (lang !== undefined) element.setAttribute('lang', lang);
  element.data = parseSequenceData(raw);
  document.body.append(element);
  await settle(element);
  return element;
};

const reviewComment = (element: DpkBoardSequenceDiagram, ref: string): void => {
  const request: ContextMenuRequest = { clientX: 0, clientY: 0, target: parseTargetRef(ref) };
  const groups = element.getContextMenuItems(request) ?? [];
  const entry = groups.flatMap((group) => group.entries).find((candidate) => candidate.id === 'review-comment');
  if (entry?.kind === 'item') entry.run();
};

const labels = (element: DpkBoardSequenceDiagram): (string | undefined)[] =>
  [...element.renderRoot.querySelectorAll<HTMLElement>('[data-message-label]')].map(
    (node) => node.dataset['messageLabel'],
  );

afterEach(() => {
  document.body.replaceChildren();
});

describe('sequence comment targets', () => {
  it('exposes encoded participant/message refs, including messages in collapsed fragments', async () => {
    const element = await mount();
    expect(element.commentTargets).toEqual([]);
    element.id = 'checkout/日本語';
    await settle(element);
    const prefix = `element:${encodeURIComponent(element.id)}`;
    expect(element.commentTargets.map((target) => target.value)).toContain(`${prefix}/message/m6`);
    const targets = element.commentTargets;
    element.tagFilter = { match: 'all', active: ['absent'] };
    await settle(element);
    expect(element.commentTargets).toEqual(targets);
  });

  it('offers only its participants as Check Mode targets, never a message', async () => {
    const element = await mount();
    element.id = 'checkout';
    await settle(element);
    const bindings = collectCheckBindings(element, withEnabled(EMPTY_CHECK_STATE, true), null);
    expect(bindings.map((binding) => binding.ref)).toContain('element:checkout/participant/api');
    expect(element.renderRoot.querySelectorAll('[data-message-label]').length).toBeGreaterThan(0);
    expect(bindings.filter((binding) => binding.ref.includes('/message/'))).toEqual([]);
    expect(bindings.filter((binding) => binding.target.matches('.sequence-label'))).toEqual([]);
  });

  it('opens the contextual composer beside a participant or a message', async () => {
    const element = await mount();
    element.id = 'checkout';
    await settle(element);
    reviewComment(element, 'element:checkout/participant/api');
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-target')?.textContent).toBe('Order API');
    reviewComment(element, 'element:checkout/message/m2');
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-target')?.textContent).toBe('02 POST /payments');
  });

  it('keeps the guard and what a message guarantees in its tooltip', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelector('[data-message-label="m1"]')?.getAttribute('title')).toBe(
      `購入者が確定済み\n${m.detailLabel('request')}: 冪等キーを送る。`,
    );
  });
});

describe('sequence diagram data', () => {
  it('validates participants, nested items and ids', () => {
    const data = parseSequenceData(raw);
    expect(data.participants).toHaveLength(4);
    expect(data.participants[3]).toMatchObject({ external: true, symbol: null, description: '外部の決済事業者。' });
    expect(flattenMessages(data.items).map((message) => message.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6']);
    expect(flattenMessages(data.items)[0]).toMatchObject({
      style: 'request',
      tags: ['正常系'],
      guard: '購入者が確定済み',
    });
    expect(messageNumbers(data).get('m4')).toBe('04');
    expect(() =>
      parseSequenceData({
        participants: [{ id: 'a', name: 'A' }],
        items: [{ kind: 'message', id: 'm', from: 'a', to: 'x', title: 'T' }],
      }),
    ).toThrow(/unknown receiver/);
    expect(() =>
      parseSequenceData({
        participants: [{ id: 'a', name: 'A' }],
        items: [
          { kind: 'message', id: 'm', from: 'a', to: 'a', title: 'T' },
          { kind: 'message', id: 'm', from: 'a', to: 'a', title: 'U' },
        ],
      }),
    ).toThrow(/duplicate message id/);
    expect(() =>
      parseSequenceData({
        participants: [{ id: 'a', name: 'A' }],
        items: [{ kind: 'fragment', id: 'f', operator: 'alt', title: 'T', branches: [] }],
      }),
    ).toThrow();
  });

  it('prunes filtered messages, and the fragments left empty', () => {
    const data = parseSequenceData(raw);
    const kept = pruneItems(data.items, (message) => message.id === 'm4');
    expect(kept.map((item) => item.id)).toEqual(['payment-result']);
    expect(flattenMessages(kept).map((message) => message.id)).toEqual(['m4']);
    const layout = layoutSequence(data, () => true);
    expect(layout.rows.map((row) => row.message.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5']);
    expect(layout.folds.map((fold) => fold.fragment.id)).toEqual(['duplicate']);
    expect(layout.frames.map((frame) => frame.fragment.id)).toEqual(['payment-result', 'duplicate']);
    expect(layout.x.get('browser')).toBe(120);
    expect(layout.x.get('payment')).toBe(840);
    expect(layout.height).toBeGreaterThan(300);
    const ys = layout.rows.map((row) => row.y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  });

  it('bounds a branch or fold label by its frame, so a long one cannot run across other lanes', () => {
    const layout = layoutSequence(parseSequenceData(raw), () => true);
    expect(layout.branches.length + layout.folds.length).toBeGreaterThan(1);
    for (const label of [...layout.branches, ...layout.folds]) {
      const frame = layout.frames.find((box) => label.x >= box.x && label.y > box.y && label.y < box.y + box.height);
      expect(frame).toBeDefined();
      expect(label.x + label.width).toBeLessThanOrEqual((frame?.x ?? 0) + (frame?.width ?? 0));
    }
  });

  it('insets a folded fragment’s branch labels like an open one’s', () => {
    const layout = layoutSequence(parseSequenceData(raw), () => true);
    for (const fold of layout.folds) {
      const frame = layout.frames.find((box) => box.fragment === fold.fragment);
      expect(fold.x).toBe((frame?.x ?? 0) + 12);
    }
  });

  it('gives a long title more lines, and its row the height they need', () => {
    expect(estimateLabelLines('POST /login', 212)).toBe(1);
    expect(estimateLabelLines('対象ユーザーを失効リストに登録し、既存セッションも破棄する', 212)).toBe(3);
    const data = parseSequenceData({
      participants: [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
      ],
      items: [
        {
          kind: 'message',
          id: 'long',
          from: 'a',
          to: 'b',
          title: '対象ユーザーを失効リストに登録し、既存セッションも破棄する',
        },
        { kind: 'message', id: 'short', from: 'b', to: 'a', title: '200' },
      ],
    });
    const [long, short] = layoutSequence(data, () => true).rows;
    expect(long?.lines).toBe(3);
    expect((short?.y ?? 0) - (long?.y ?? 0)).toBe(64);
    expect(long?.y).toBe(25 + 29 + 2 * 17);
  });
});

describe('sequence diagram drawn messages', () => {
  /*
   * Characterisation before the message lines move onto the shared edge
   * primitives: the exact `d` and class list of each message, for a sample with
   * a request, a dashed response, an async message and a self-message.
   */
  const sample = {
    participants: [
      { id: 'ui', name: 'UI', symbol: 'UI' },
      { id: 'api', name: 'API', symbol: 'API' },
    ],
    items: [
      { kind: 'message', id: 'req', from: 'ui', to: 'api', title: 'request' },
      { kind: 'message', id: 'res', from: 'api', to: 'ui', title: 'response', style: 'response' },
      { kind: 'message', id: 'note', from: 'api', to: 'ui', title: 'notify', style: 'async' },
      { kind: 'message', id: 'self', from: 'api', to: 'api', title: 'retry' },
    ],
  } as const;

  it('draws each message the same way', async () => {
    const element = new DpkBoardSequenceDiagram();
    element.data = parseSequenceData(sample);
    document.body.append(element);
    await settle(element);
    const drawn = [...element.renderRoot.querySelectorAll<SVGGElement>('.sequence-message-row')]
      .map((group) => ({
        id: group.dataset['message'] ?? '',
        classes: [...group.classList].sort().join(' '),
        d: group.querySelector('.sequence-message')?.getAttribute('d') ?? '',
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
    expect(drawn).toMatchInlineSnapshot(`
      [
        {
          "classes": "d-edge is-async sequence-message-row",
          "d": "M360 182 H120",
          "id": "note",
        },
        {
          "classes": "d-edge is-request sequence-message-row",
          "d": "M120 54 H360",
          "id": "req",
        },
        {
          "classes": "d-edge is-response sequence-message-row",
          "d": "M360 118 H120",
          "id": "res",
        },
        {
          "classes": "d-edge is-request sequence-message-row",
          "d": "M360 246 h42 v25 H360",
          "id": "self",
        },
      ]
    `);
  });

  it('marks a toned message in its tone and steps the others back', async () => {
    const element = new DpkBoardSequenceDiagram();
    element.data = parseSequenceData({
      ...sample,
      items: sample.items.map((item) => (item.id === 'res' ? { ...item, tone: 'danger' } : item)),
    });
    document.body.append(element);
    await settle(element);
    const label = (id: string) =>
      element.renderRoot.querySelector<HTMLElement>(`.sequence-label[data-message-label="${id}"]`);
    const row = (id: string) => element.renderRoot.querySelector<SVGGElement>(`g[data-message="${id}"]`);
    expect(label('res')?.classList.contains('is-toned')).toBe(true);
    expect(label('res')?.style.getPropertyValue('--sequence-tone')).toBe('var(--dpk-danger)');
    expect(row('res')?.classList.contains('is-toned')).toBe(true);
    expect(label('req')?.classList.contains('is-quiet')).toBe(true);
    expect(row('req')?.classList.contains('is-quiet')).toBe(true);
    expect(() => parseSequenceData({ ...sample, items: [{ ...sample.items[0], tone: 'pink' }] })).toThrow();
  });

  it('draws each arrowhead inline, with no <marker> left in the canvas', async () => {
    const element = new DpkBoardSequenceDiagram();
    element.data = parseSequenceData(sample);
    document.body.append(element);
    await settle(element);
    expect(element.renderRoot.querySelectorAll('marker')).toHaveLength(0);
    const ends = [...element.renderRoot.querySelectorAll<SVGGElement>('.sequence-message-row .d-edge-end')];
    expect(ends).toHaveLength(4);
    for (const end of ends) expect(end.getAttribute('data-end')).toBe('end');
  });

  it('draws an async message with an open head, every other style with a filled one', async () => {
    const element = new DpkBoardSequenceDiagram();
    element.data = parseSequenceData(sample);
    document.body.append(element);
    await settle(element);
    const glyph = (id: string): string | null =>
      element.renderRoot.querySelector(`[data-message="${id}"] .d-edge-end`)?.getAttribute('data-glyph') ?? null;
    // The old `seq-async` marker had no `open`: async drew a filled head. It is
    // now the open arrow.
    expect(glyph('note')).toBe('openArrow');
    expect(glyph('req')).toBe('arrow');
    expect(glyph('res')).toBe('arrow');
    expect(glyph('self')).toBe('arrow');
    // The open arrow is an unpainted polyline; the filled arrow a `line` polygon.
    expect(element.renderRoot.querySelector('[data-message="note"] .d-edge-end polyline')).not.toBeNull();
    expect(element.renderRoot.querySelector('[data-message="note"] .d-edge-end [data-paint="line"]')).toBeNull();
  });
});

describe('dpk-board-sequence-diagram', () => {
  it('renders the participant rail, numbered messages and a folded fragment', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelectorAll('[data-participant]')).toHaveLength(4);
    expect(
      element.renderRoot.querySelector<HTMLElement>('[data-participant="payment"]')?.classList.contains('is-external'),
    ).toBe(true);
    expect(labels(element)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5']);
    expect([...element.renderRoot.querySelectorAll('.sequence-number')].map((node) => node.textContent)).toEqual([
      '01',
      '02',
      '03',
      '04',
      '05',
    ]);
    expect(element.renderRoot.querySelector('.diagram-stats')?.textContent).toBe(m.stats(5, 6));
    expect(element.renderRoot.querySelector('[data-fragment="duplicate"]')?.getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(element.renderRoot.querySelector('.sequence-fold')?.textContent).toContain('[重複受信]');
    expect(element.renderRoot.querySelectorAll('.sequence-lifeline')).toHaveLength(4);
  });

  it('expands and folds fragments from their headers', async () => {
    const element = await mount();
    element.renderRoot.querySelector<HTMLButtonElement>('[data-fragment="duplicate"]')?.click();
    await element.updateComplete;
    expect(labels(element)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6']);
    expect(element.renderRoot.querySelector('[data-fragment="duplicate"]')?.getAttribute('aria-expanded')).toBe('true');

    element.renderRoot.querySelector<HTMLButtonElement>('[data-fragment="payment-result"]')?.click();
    await element.updateComplete;
    expect(labels(element)).toEqual(['m1', 'm5', 'm6']);
    expect(element.renderRoot.querySelector('[data-fragment="payment-result"]')?.getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect([...element.renderRoot.querySelectorAll('.sequence-branch')].map((node) => node.textContent)).toEqual([
      '[重複受信]',
    ]);
  });

  it('highlights a message, a participant and their messages', async () => {
    const element = await mount();
    element.renderRoot.querySelector<HTMLButtonElement>('[data-message-label="m2"]')?.click();
    await element.updateComplete;
    expect(element.selection).toEqual({ kind: 'message', id: 'm2' });
    expect(element.renderRoot.querySelector('.diagram-details')).toBeNull();
    expect(element.renderRoot.querySelector('[data-message="m2"]')?.classList.contains('is-selected')).toBe(true);
    expect(element.renderRoot.querySelector('[data-participant="payment"]')?.classList.contains('is-related')).toBe(
      true,
    );
    expect(element.renderRoot.querySelector('[data-participant="db"]')?.classList.contains('is-dimmed')).toBe(true);

    element.select({ kind: 'participant', id: 'api' });
    await element.updateComplete;
    expect(element.renderRoot.querySelectorAll('.sequence-message-row.is-related')).toHaveLength(5);
  });

  it('draws the shared flow path on selected and participant-related messages', async () => {
    const element = await mount();
    const row = (id: string): Element => element.renderRoot.querySelector(`[data-message="${id}"]`)!;
    const flow = (id: string): SVGPathElement | null => row(id).querySelector('.d-edge-flow');

    element.select({ kind: 'message', id: 'm2' });
    await settle(element);
    expect(row('m2').classList).toContain('is-selected');
    expect(flow('m2')).not.toBeNull();
    expect(flow('m2')?.getAttribute('d')).toBe(row('m2').querySelector('.sequence-message')?.getAttribute('d'));
    // A response keeps its own dashed line; the flow overlay is another path.
    expect(row('m3').querySelector('.sequence-message')?.classList).toContain('is-response');

    element.select({ kind: 'participant', id: 'api' });
    await settle(element);
    const related = [...element.renderRoot.querySelectorAll('.sequence-message-row.is-related')];
    expect(related).toHaveLength(5);
    for (const message of related) {
      expect(message.classList).toContain('is-lit');
      expect(message.querySelector('.d-edge-flow')).not.toBeNull();
    }
  });

  it('filters messages by tag, and shows the empty state when nothing matches', async () => {
    const element = await mount();
    element.renderRoot
      .querySelector('dpk-tag-filter')
      ?.shadowRoot?.querySelector<HTMLButtonElement>('[data-tag="決済失敗"]')
      ?.click();
    await element.updateComplete;
    expect(labels(element)).toEqual(['m4']);
    expect(
      [...element.renderRoot.querySelectorAll<HTMLElement>('[data-participant]')].map(
        (node) => node.dataset['participant'],
      ),
    ).toEqual(['api', 'payment']);
    expect(element.renderRoot.querySelector('.diagram-stats')?.textContent).toBe(m.stats(1, 6));

    element.tagFilter = { match: 'all', active: ['nothing'] };
    await element.updateComplete;
    expect(element.renderRoot.querySelector('.diagram-empty')?.textContent).toContain(m.empty);
  });

  it('reads as a document figure: a canvas that scrolls its rows at 100%, with no zoom', async () => {
    const element = await mount();
    const panel = element.renderRoot.querySelector('dpk-dialog-panel');
    expect(panel?.hasAttribute('canvas')).toBe(true);
    expect(panel?.hasAttribute('scrolling')).toBe(true);
    // There is nothing to zoom, so the control menu offers no zoom buttons.
    expect(panel?.shadowRoot?.querySelector('.zoom-value')).toBeNull();
    const rail = element.renderRoot.querySelector<HTMLElement>('.sequence-rail-world');
    expect(rail?.style.transform).toBe('translateX(0px)');
    expect(rail?.style.getPropertyValue('--sequence-scale')).toBe('1');
  });

  it('keeps the rail cards under their lifelines as the canvas scrolls sideways', async () => {
    const element = await mount();
    const canvas = element.renderRoot
      .querySelector('dpk-dialog-panel')
      ?.shadowRoot?.querySelector<HTMLElement>('.canvas');
    if (canvas === null || canvas === undefined) throw new Error('no canvas');
    canvas.scrollLeft = 120;
    canvas.dispatchEvent(new Event('scroll'));
    await element.updateComplete;
    // The rail follows where the cards sit, not their size: a scaled card
    // would grow past the rail's height and be cut off.
    expect(element.renderRoot.querySelector<HTMLElement>('.sequence-rail-world')?.style.transform).toBe(
      'translateX(-120px)',
    );
  });

  it('goes back to the diagram’s own start for a reset view', async () => {
    const element = await mount();
    const canvas = element.renderRoot
      .querySelector('dpk-dialog-panel')
      ?.shadowRoot?.querySelector<HTMLElement>('.canvas');
    if (canvas === null || canvas === undefined) throw new Error('no canvas');
    canvas.scrollLeft = 300;
    element.resetView();
    expect(canvas.scrollLeft).toBe(0);
    expect(element.renderRoot.querySelector<HTMLElement>('.sequence-rail-world')?.style.transform).toBe(
      'translateX(0px)',
    );
  });

  it('renders its kit text in the element’s language', async () => {
    const ja = sequenceDiagramMessages('ja');
    const element = await mount('ja');
    expect(element.renderRoot.querySelector('.diagram-stats')?.textContent).toBe(ja.stats(5, 6));
    expect(element.renderRoot.querySelector('.sequence-rail')?.getAttribute('aria-label')).toBe(ja.participants);
    expect(element.renderRoot.querySelector('[data-fragment="duplicate"]')?.getAttribute('aria-label')).toBe(
      ja.frameHeaderLabel('loop', '通知の重複排除', true),
    );
    element.tagFilter = { match: 'all', active: ['nothing'] };
    await element.updateComplete;
    expect(element.renderRoot.querySelector('.diagram-empty')?.textContent).toContain(ja.empty);
  });

  it('renders its kit text in English by default', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelector('.sequence-rail')?.getAttribute('aria-label')).toBe(m.participants);
    expect(element.renderRoot.querySelector('[data-fragment="duplicate"]')?.getAttribute('aria-label')).toBe(
      m.frameHeaderLabel('loop', '通知の重複排除', true),
    );
  });
});
