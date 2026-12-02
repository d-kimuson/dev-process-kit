import { describe, expect, it } from 'vitest';

import type { LayoutPoint, LayoutResult } from '../../lib/layout/layered';

import { bpmnPlacement, type BpmnBands } from './layout';
import { parseBpmnData } from './model';
import { bpmnFlowLabelPoint, bpmnNodeLabelBox, withBpmnRoutes } from './route';

/**
 * The drawn polyline of every flow, and where its label and its node's
 * caption land, is pinned as a golden: the router is being pulled into
 * `src/lib/layout`, and a shared simplify or search must not move a single
 * point.
 */

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

type Drawn = {
  readonly routes: Record<string, readonly LayoutPoint[]>;
  readonly flowLabels: Record<string, LayoutPoint>;
  readonly nodeLabels: Record<string, Box>;
  readonly size: { readonly width: number; readonly height: number };
};

const drawn = (input: unknown): Drawn => {
  const data = parseBpmnData(input);
  const built: { placement: LayoutResult; bands: BpmnBands } = bpmnPlacement(data);
  const layout = withBpmnRoutes(built.placement, data, built.bands);
  return {
    routes: Object.fromEntries(layout.routes.map((route) => [route.id, route.points])),
    flowLabels: Object.fromEntries(
      data.edges.flatMap((flow) => {
        const point = bpmnFlowLabelPoint(layout, flow.id);
        return point === null ? [] : [[flow.id, point] as const];
      }),
    ),
    nodeLabels: Object.fromEntries(
      data.nodes.flatMap((node) => {
        const box = bpmnNodeLabelBox(layout, node.id);
        return box === null ? [] : [[node.id, box] as const];
      }),
    ),
    size: { width: layout.width, height: layout.height },
  };
};

const order = {
  pools: [
    { id: 'customer', name: '顧客' },
    {
      id: 'shop',
      name: 'EC サイト',
      lanes: [
        { id: 'cs', name: '受注' },
        { id: 'wh', name: '倉庫' },
      ],
    },
  ],
  nodes: [
    { id: 'start', kind: 'event', event: 'start', trigger: 'message', lane: 'cs', name: '注文受信' },
    { id: 'check', kind: 'task', task: 'service', lane: 'cs', name: '在庫を確認' },
    { id: 'gw', kind: 'gateway', lane: 'cs', name: '在庫あり?' },
    { id: 'ship', kind: 'task', task: 'user', lane: 'wh', name: '出荷' },
    { id: 'sorry', kind: 'task', task: 'send', lane: 'cs', name: '欠品を連絡' },
    { id: 'done', kind: 'event', event: 'end', lane: 'wh' },
    { id: 'note', kind: 'annotation', text: '在庫は 5 分ごとに同期' },
  ],
  flows: [
    { id: 'f1', from: 'start', to: 'check' },
    { id: 'f2', from: 'check', to: 'gw' },
    { id: 'f3', from: 'gw', to: 'ship', condition: '在庫あり' },
    { id: 'f4', from: 'gw', to: 'sorry', default: true, name: 'それ以外' },
    { id: 'f5', from: 'ship', to: 'done' },
    { id: 'm1', kind: 'message', from: 'customer', to: 'start', name: '注文' },
    { id: 'm2', kind: 'message', from: 'sorry', to: 'customer', name: '欠品通知' },
    { id: 'a1', kind: 'association', from: 'note', to: 'check' },
  ],
};

const retry = {
  pools: [
    { id: 'client', name: 'Client' },
    { id: 'worker', name: 'Worker', lanes: [{ id: 'run', name: 'Run' }] },
  ],
  nodes: [
    { id: 'queue', kind: 'task', task: 'send', lane: 'run', name: '受け取る' },
    { id: 'judge', kind: 'gateway', lane: 'run', name: '成功?' },
    { id: 'work', kind: 'task', task: 'service', lane: 'run', name: '処理する' },
    { id: 'again', kind: 'task', task: 'user', lane: 'run', name: '再投入' },
    { id: 'end', kind: 'event', event: 'end', lane: 'run', name: '完了' },
  ],
  flows: [
    { id: 's1', from: 'queue', to: 'judge' },
    { id: 's2', from: 'judge', to: 'work', condition: 'はい' },
    { id: 's3', from: 'work', to: 'end' },
    { id: 's4', from: 'judge', to: 'again', default: true, name: 'いいえ' },
    { id: 's5', from: 'again', to: 'queue', name: '戻す' },
    { id: 'm1', kind: 'message', from: 'client', to: 'queue', name: '依頼' },
    { id: 'm2', kind: 'message', from: 'end', to: 'client', name: '結果' },
  ],
};

describe('bpmn route golden', () => {
  it('pins an order flow with a gateway, a message pair and an association', () => {
    expect(drawn(order)).toMatchSnapshot();
  });

  it('pins a backward sequence flow through a channel below its lane', () => {
    expect(drawn(retry)).toMatchSnapshot();
  });
});
