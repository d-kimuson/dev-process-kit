import { describe, expect, it } from 'vitest';

import { endFrame } from '../../lib/layout/path-steps';
import { sequenceDiagramMessages } from './messages';
import { layoutSequence, parseSequenceData, type SequenceDiagramData } from './model';
import { presentCanvas, presentDetail, presentRail, presentTooltip, type SequenceSource } from './present';

const m = sequenceDiagramMessages('en');

const data = (): SequenceDiagramData =>
  parseSequenceData({
    participants: [
      { id: 'web', name: 'Web', role: 'client' },
      { id: 'api', name: 'API' },
    ],
    items: [
      { kind: 'message', id: 'm1', from: 'web', to: 'api', title: 'POST /orders', detail: 'application/json' },
      { kind: 'message', id: 'm2', from: 'api', to: 'api', title: 'Validate', style: 'async' },
      {
        kind: 'fragment',
        id: 'alt-1',
        operator: 'alt',
        title: 'Card is valid',
        branches: [
          {
            label: 'yes',
            items: [{ kind: 'message', id: 'm3', from: 'api', to: 'web', title: '201 Created' }],
          },
        ],
      },
    ],
  });

const source = (overrides: Partial<SequenceSource> = {}): SequenceSource => {
  const items = data();
  return {
    data: items,
    layout: layoutSequence(items, () => true),
    numbers: new Map([
      ['m1', '1'],
      ['m2', '2'],
      ['m3', '3'],
    ]),
    collapsed: () => false,
    selection: null,
    relatedMessages: new Set(),
    relatedParticipants: new Set(),
    m,
    commentRef: (kind, id) => `element:/sequence/${kind}/${id}`,
    questionsOf: (item) => item.questions ?? null,
    ...overrides,
  };
};

const canvas = (overrides: Partial<SequenceSource> = {}) =>
  presentCanvas(source(overrides), (points) => endFrame(points, 'end'));

describe('sequence-diagram presentation', () => {
  it('shortens the tooltip to the guard and detail, else the title', () => {
    const items = data();
    const [first, second] = [items.items[0]!, items.items[1]!];
    if (first.kind !== 'message' || second.kind !== 'message') return;
    expect(presentTooltip(first, m)).toBe(`${m.detailLabel('request')}: application/json`);
    expect(presentTooltip(second, m)).toBe('Validate');
  });

  it('places a participant at its lifeline and marks the selected one', () => {
    const view = presentRail(source({ selection: { kind: 'participant', id: 'web' } }));
    const web = view.participants.find((participant) => participant.id === 'web');
    const api = view.participants.find((participant) => participant.id === 'api');
    expect(web?.className).toContain('is-selected');
    expect(api?.className).toContain('is-dimmed');
    expect(web?.center).toBe(120);
    expect(api?.center).toBe(360);
    expect(web?.symbol).toBe('We');
    expect(web?.role).toBe('client');
  });

  it('lights the messages a selected message joins and fades the rest', () => {
    const view = canvas({ selection: { kind: 'message', id: 'm1' }, relatedMessages: new Set(['m1']) });
    const selected = view.messages.find((message) => message.id === 'm1');
    const other = view.messages.find((message) => message.id === 'm2');
    expect(selected?.className).toContain('is-selected');
    expect(other?.className).toContain('is-dimmed');
  });

  it('draws a self-message as a square loop with an open head', () => {
    const view = canvas();
    const self = view.messages.find((message) => message.id === 'm2');
    expect(self?.d).toMatch(/^M360 \d+ h42 v25 H360$/);
    expect(self?.marker).toBe('openArrow');
    expect(self?.endFrame.tip.x).toBe(360);
    const request = view.messages.find((message) => message.id === 'm1');
    expect(request?.d).toMatch(/^M120 \d+ H360$/);
    expect(request?.marker).toBe('arrow');
  });

  it('labels a message with its number, above the line', () => {
    const view = canvas();
    const label = view.labels.find((entry) => entry.id === 'm1');
    expect(label?.number).toBe('1');
    expect(label?.left).toBe(134);
    expect(label?.width).toBe(212);
    expect(label?.text).toBe('POST /orders');
    expect(label?.target).toBe('element:/sequence/message/m1');
  });

  it('names the frame header and its branch labels', () => {
    const view = canvas();
    expect(view.headers[0]?.operator).toBe('alt');
    expect(view.headers[0]?.title).toBe('Card is valid');
    expect(view.headers[0]?.ariaLabel).toBe(m.frameHeaderLabel('alt', 'Card is valid', false));
    expect(view.branches.map((branch) => branch.label)).toEqual(['yes']);
    expect(view.frames).toHaveLength(1);
  });

  it('offers a detail per participant and per message', () => {
    const items = data();
    const participant = presentDetail(items, { kind: 'participant', id: 'web' }, m);
    expect(participant).toEqual({
      kind: m.participant,
      name: 'Web',
      fields: [
        { label: m.detailRole, value: 'client' },
        { label: m.detailDescription, value: null },
      ],
    });
    const message = presentDetail(items, { kind: 'message', id: 'm1' }, m);
    expect(message?.name.endsWith('POST /orders')).toBe(true);
    expect(message?.fields[0]).toEqual({ label: m.detailFrom, value: 'Web' });
    expect(message?.fields[1]).toEqual({ label: m.detailTo, value: 'API' });
  });
});
