import type { LayoutResult } from '../../lib/layout/layered';
import type { TreeData } from './model';

import {
  layoutTree,
  routeTree,
  type TreeLayout,
  type TreeNodeSpec,
  type TreeRouteOptions,
} from '../../lib/layout/tree';

/** Room before the first node for the depth headers, matching `.tree-level-label` in `./styles.ts`. */
export const HEADER_SPACE = { down: 92, right: 34 } as const;

const specsOf = (data: TreeData): readonly TreeNodeSpec[] =>
  data.nodes.map((node) => ({ id: node.id, width: node.width, height: node.height, parent: node.parent }));

const linksOf = (data: TreeData) => data.links.map((link) => ({ id: link.id, from: link.from, to: link.to }));

export const treeRouteOptions = (data: TreeData, padding: number): TreeRouteOptions => {
  const labels = data.nodes.flatMap((node) => (node.edgeLabel === null ? [] : [node.edgeLabel]));
  const widest = Math.max(0, ...labels.map((label) => label.length * 6.6));
  const down = data.direction === 'down';
  return {
    direction: data.direction,
    // Going right, a label sits on the run into its child, so that run is as long as the widest label.
    childStub: down ? (labels.length > 0 ? 28 : 22) : Math.max(22, widest + 16),
    padding,
  };
};

export const placeTree = (data: TreeData, padding: number): TreeLayout => {
  const route = treeRouteOptions(data, padding);
  const down = data.direction === 'down';
  return layoutTree(
    specsOf(data),
    linksOf(data),
    {
      direction: data.direction,
      levelGap: down ? route.childStub * 2 + 8 : route.childStub + 22,
      siblingGap: down ? 24 : 10,
      subtreeGap: down ? 36 : 18,
      padding,
      headerSpace: data.levels.some((label) => label !== '') ? HEADER_SPACE[data.direction] : 0,
    },
    route,
  );
};

/** Re-routes a placement (after a drag, say) the way `placeTree` routes it. */
export const routePlacedTree = (placement: LayoutResult, data: TreeData, padding: number): LayoutResult =>
  routeTree(placement, specsOf(data), linksOf(data), treeRouteOptions(data, padding));
