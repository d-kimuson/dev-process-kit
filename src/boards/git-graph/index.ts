import { DpkBoardGitGraph } from './element';

export { DpkBoardGitGraph };
export { parseGitGraphData } from './model';
export type { GitBranch, GitCommit, GitGraphData, GitLinkKind, GitTone } from './model';

export const defineGitGraph = (): void => {
  if (!customElements.get('dpk-board-git-graph')) customElements.define('dpk-board-git-graph', DpkBoardGitGraph);
};
