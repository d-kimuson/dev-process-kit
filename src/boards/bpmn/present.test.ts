import { describe, expect, it } from 'vitest';

import type { LayoutResult } from '../../lib/layout/layered';

import { bpmnMessages } from './messages';
import { parseBpmnData, type BpmnData } from './model';
import { kindName, nameOf, nodeName, placeName, presentDetail, presentFlowPaths } from './present';

const m = bpmnMessages('en');

const data = (): BpmnData =>
  parseBpmnData({
    pools: [
      {
        id: 'shop',
        name: 'Shop',
        lanes: [
          { id: 'clerk', name: 'Clerk' },
          { id: 'system', name: 'System' },
        ],
      },
    ],
    nodes: [
      { id: 'start', kind: 'event', event: 'start', trigger: 'none', lane: 'clerk' },
      { id: 'take', kind: 'task', task: 'user', name: 'Take order', lane: 'clerk' },
      { id: 'note', kind: 'annotation', text: 'SLA: 1 day', lane: 'clerk' },
      { id: 'end', kind: 'event', event: 'end', trigger: 'none', lane: 'system' },
    ],
    flows: [
      { id: 'f1', from: 'start', to: 'take', kind: 'sequence' },
      { id: 'f2', from: 'take', to: 'end', kind: 'sequence', condition: 'rejected' },
    ],
  });

const layout = { nodes: [], routes: [], width: 400, height: 300 } as unknown as LayoutResult;

describe('bpmn presentation', () => {
  it('names a node by its own name, its kind, or its annotation text', () => {
    const items = data();
    const [start, take, note] = items.nodes;
    expect(kindName(start!, m)).toBe(m.eventKind('start', 'none'));
    expect(nodeName(start!, m)).toBe(m.eventKind('start', 'none'));
    expect(nodeName(take!, m)).toBe('Take order');
    expect(nodeName(note!, m)).toBe('SLA: 1 day');
    expect(nameOf(items, 'shop', m)).toBe('Shop');
    expect(nameOf(items, 'missing', m)).toBe('missing');
  });

  it('reads the lane a node sits in, else its pool', () => {
    const items = data();
    expect(placeName(items, items.nodes[0]!, m)).toBe(m.laneLabel('Shop', 'Clerk'));
    expect(placeName(items, { ...items.nodes[0]!, lane: null }, m)).toBe('Shop');
    expect(placeName(items, { ...items.nodes[0]!, lane: null, pool: null }, m)).toBeNull();
  });

  it('describes a node and a flow', () => {
    const items = data();
    expect(presentDetail(items, { kind: 'node', id: 'take' }, m)).toEqual({
      kind: m.node,
      name: 'Take order',
      fields: [
        { label: m.detailKind, value: m.taskKind('user') },
        { label: m.detailLane, value: m.laneLabel('Shop', 'Clerk') },
        { label: m.detailDescription, value: null },
      ],
    });
    expect(presentDetail(items, { kind: 'edge', id: 'f1' }, m)).toEqual({
      kind: m.edge,
      name: m.flowKind('sequence'),
      fields: [
        { label: m.detailKind, value: m.flowKind('sequence') },
        { label: m.detailFrom, value: m.eventKind('start', 'none') },
        { label: m.detailTo, value: 'Take order' },
        { label: m.detailCondition, value: null },
      ],
    });
  });

  it('jumps the flow paths unless a node is being dragged', () => {
    const items = data();
    const input = {
      layout,
      flows: items.edges,
      nodes: items.nodes,
      nodeOf: (id: string) => items.nodes.find((node) => node.id === id),
      routeOf: () => [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      radius: 8,
    };
    const jumped = presentFlowPaths({ ...input, dragging: false });
    expect(jumped.get('f1')).toMatch(/^M0 0/);
    const dragged = presentFlowPaths({ ...input, dragging: true });
    expect(dragged.get('f1')).toMatch(/^M0 0/);
  });
});
