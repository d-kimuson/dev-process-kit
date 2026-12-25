import { describe, expect, it } from 'vitest';

import { fixedLayout, type LayoutPoint, type LayoutResult } from '../../lib/layout/layered';
import { boundaryTitleBox, rateLinkLabels } from '../base/card-map/labels';
import { withFacingRoutes, type RoutedLinks } from '../base/card-map/route';
import { boundaryBoxes, parseArchitectureData, SERVICE_SIZE } from './model';

/**
 * The drawn polyline of every link is pinned as a golden: the router is being
 * pulled into `src/lib/layout`, and a shared simplify or search must not move
 * a single point.
 */

const PADDING = 72;

const boundaries = [
  { id: 'edge', label: 'CLIENT & EDGE' },
  { id: 'checkout', label: 'CHECKOUT' },
  { id: 'external', label: 'EXTERNAL', kind: 'external' },
];

const services = [
  { id: 'browser', name: 'ブラウザ', boundary: 'edge', position: { x: 0, y: 0 } },
  { id: 'gateway', name: 'Gateway', boundary: 'edge', position: { x: 0, y: 220 } },
  { id: 'orders', name: 'Order service', boundary: 'checkout', position: { x: 300, y: 0 } },
  { id: 'database', name: 'Database', boundary: 'checkout', position: { x: 300, y: 220 }, symbol: 'DB' },
  { id: 'payment', name: 'Payment', boundary: 'external', position: { x: 620, y: 0 } },
  { id: 'mail', name: 'Mail', boundary: 'external', position: { x: 620, y: 220 }, symbol: 'SES' },
];

const links = [
  { id: 'browser-orders', from: 'browser', to: 'orders', label: '注文確定' },
  { id: 'orders-database', from: 'orders', to: 'database' },
  { id: 'orders-payment', from: 'orders', to: 'payment', label: '決済要求' },
  { id: 'orders-mail', from: 'orders', to: 'mail' },
];

const wideLinks = [
  { id: 'browser-orders', from: 'browser', to: 'orders', label: '注文確定' },
  { id: 'browser-database', from: 'browser', to: 'database', label: '参照' },
  { id: 'gateway-orders', from: 'gateway', to: 'orders' },
  { id: 'gateway-database', from: 'gateway', to: 'database', label: '照会' },
  { id: 'orders-payment', from: 'orders', to: 'payment', label: '決済要求' },
  { id: 'database-mail', from: 'database', to: 'mail', label: '通知' },
  { id: 'payment-mail', from: 'payment', to: 'mail' },
  { id: 'mail-gateway', from: 'mail', to: 'gateway', label: '返却' },
];

const drawn = (input: { readonly links: typeof links }): Record<string, readonly LayoutPoint[]> => {
  const data = parseArchitectureData({ boundaries, services, links: input.links });
  const placement: LayoutResult = fixedLayout(
    data.nodes.map((node) => ({
      id: node.id,
      ...SERVICE_SIZE,
      ...(node.position === null ? {} : { position: node.position }),
    })),
    data.edges.map((edge) => ({ id: edge.id, from: edge.from, to: edge.to })),
    { padding: PADDING },
  );
  const positions = new Map(placement.nodes.map((node) => [node.id, node] as const));
  const placed = data.nodes.flatMap((node) => {
    const position = positions.get(node.id);
    return position === undefined ? [] : [{ ...node, position: { x: position.x, y: position.y } }];
  });
  const frames = boundaryBoxes(placed, data.boundaries).map((box) => ({
    box,
    title: boundaryTitleBox(box, box.boundary.label),
  }));
  const cards = placement.nodes.map((node) => ({ x: node.x, y: node.y, width: node.width, height: node.height }));
  const titles = frames.map((frame) => frame.title);
  const boxes = frames.map((frame) => frame.box);
  const labels = new Map(data.edges.flatMap((link) => (link.label === null ? [] : [[link.id, link.label] as const])));
  const rate = (routed: RoutedLinks) => {
    const routes = [...routed].map(([id, points]) => ({ id, points }));
    const labelled = routes.flatMap((route) => {
      const label = labels.get(route.id);
      return label === undefined ? [] : [{ ...route, label }];
    });
    return [...rateLinkLabels(labelled, { cards, titles, frames: boxes, routes })].map(([link, label]) => ({
      link,
      penalty: label.crossing.length + label.borders + (label.covering ? 1 : 0),
      crossing: label.crossing,
    }));
  };
  const routed = withFacingRoutes(placement, data.edges, { frames, ...(labels.size === 0 ? {} : { rate }) });
  return Object.fromEntries(routed.routes.map((route) => [route.id, route.points]));
};

describe('architecture map route golden', () => {
  it('pins four links between cards of three boundaries', () => {
    expect(drawn({ links })).toMatchSnapshot();
  });

  it('pins eight links that have to share lanes and go around cards', () => {
    expect(drawn({ links: wideLinks })).toMatchSnapshot();
  });
});
