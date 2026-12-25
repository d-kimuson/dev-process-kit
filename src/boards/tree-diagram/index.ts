export { DpkBoardTreeDiagram } from './element';
export { treeDiagramMessages } from './messages';
export type { TreeDiagramMessages } from './messages';
export {
  ADD_CHILD,
  MOVE_NODE,
  ancestorsOf,
  descendantsOf,
  emptyTreeData,
  parseTreeData,
  reduceTreeActions,
  visibleTree,
} from './model';
export type { TreeData, TreeEdge, TreeKind, TreeLink, TreeLinkKind, TreeNode } from './model';

import { DpkBoardTreeDiagram } from './element';

export const defineTreeDiagram = (): void => {
  if (!customElements.get('dpk-board-tree-diagram'))
    customElements.define('dpk-board-tree-diagram', DpkBoardTreeDiagram);
};
