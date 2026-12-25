import { parentsOf, type GitBranch, type GitCommit, type GitGraphData } from './model';

/** The left column the branch names sit in. */
export const LANE_GUTTER = 176;
/** One commit per column: a commit's message gets the column's width. */
export const COLUMN = 104;
/** Room under a lane for messages and above the next one for tags. */
export const LANE_PITCH = 88;
const TOP = 60;
const BOTTOM = 44;
const RIGHT = 40;

export type GitLane = {
  readonly branch: GitBranch;
  readonly y: number;
};

export type PlacedCommit = {
  readonly commit: GitCommit;
  readonly column: number;
  readonly x: number;
  readonly y: number;
};

/**
 * `line` continues a branch; `fork` starts one from another branch's commit;
 * `merge` brings another branch's commit in as the second parent.
 */
export type GitLinkRole = 'line' | 'fork' | 'merge';

export type PlacedLink = {
  readonly id: string;
  readonly child: string;
  readonly parent: string;
  readonly role: GitLinkRole;
  /** The `linkKinds` entry of a merge, if it names one. */
  readonly kind: string | null;
  /** The branch whose tone the line takes: its own lane, or the branch it comes from. */
  readonly branch: string;
  readonly d: string;
};

export type GitLayout = {
  readonly width: number;
  readonly height: number;
  readonly lanes: readonly GitLane[];
  readonly commits: readonly PlacedCommit[];
  readonly links: readonly PlacedLink[];
};

export const linkId = (child: string, parent: string): string => `${child}<${parent}`;

const curve = (x1: number, y1: number, x2: number, y2: number): string => {
  const middle = (x1 + x2) / 2;
  return `C${middle} ${y1} ${middle} ${y2} ${x2} ${y2}`;
};

/**
 * A line that changes lane bends over one column: right after a fork point,
 * or right before a merge commit — unless the run along the branch it comes
 * from would pass under a later commit of that branch, which would read as
 * merging that commit instead.
 */
const crossLane = (
  from: PlacedCommit,
  to: PlacedCommit,
  role: 'fork' | 'merge',
  laneHasCommitBetween: boolean,
): string => {
  const { x: x1, y: y1 } = from;
  const { x: x2, y: y2 } = to;
  if (x2 - x1 <= COLUMN) return `M${x1} ${y1} ${curve(x1, y1, x2, y2)}`;
  if (role === 'merge' && !laneHasCommitBetween) {
    const bend = x2 - COLUMN;
    return `M${x1} ${y1} H${bend} ${curve(bend, y1, x2, y2)}`;
  }
  const bend = x1 + COLUMN;
  return `M${x1} ${y1} ${curve(x1, y1, bend, y2)} H${x2}`;
};

/** One lane per branch in their order, one column per commit in time order. */
export const layoutGitGraph = (data: GitGraphData): GitLayout => {
  const laneY = new Map(data.branches.map((branch, index) => [branch.id, TOP + index * LANE_PITCH] as const));
  const lanes = data.branches.map((branch) => ({ branch, y: laneY.get(branch.id) ?? TOP }));
  const commits = data.commits.map((commit, column): PlacedCommit => ({
    commit,
    column,
    x: LANE_GUTTER + COLUMN / 2 + column * COLUMN,
    y: laneY.get(commit.branch) ?? TOP,
  }));
  const placed = new Map(commits.map((entry) => [entry.commit.id, entry] as const));
  const columnsOf = new Map<string, number[]>();
  for (const entry of commits) {
    const columns = columnsOf.get(entry.commit.branch) ?? [];
    columns.push(entry.column);
    columnsOf.set(entry.commit.branch, columns);
  }
  const hasCommitBetween = (branch: string, after: number, before: number): boolean =>
    (columnsOf.get(branch) ?? []).some((column) => column > after && column < before);

  const links = commits.flatMap((child): PlacedLink[] =>
    parentsOf(child.commit).flatMap((parentId): PlacedLink[] => {
      const parent = placed.get(parentId);
      if (parent === undefined) return [];
      const isMerge = child.commit.merge?.from === parentId;
      const sameLane = parent.commit.branch === child.commit.branch;
      const role: GitLinkRole = isMerge ? 'merge' : sameLane ? 'line' : 'fork';
      const d =
        role === 'line'
          ? `M${parent.x} ${parent.y} H${child.x}`
          : crossLane(parent, child, role, hasCommitBetween(parent.commit.branch, parent.column, child.column));
      return [
        {
          id: linkId(child.commit.id, parentId),
          child: child.commit.id,
          parent: parentId,
          role,
          kind: isMerge ? (child.commit.merge?.kind ?? null) : null,
          branch: role === 'merge' ? parent.commit.branch : child.commit.branch,
          d,
        },
      ];
    }),
  );

  return {
    width: LANE_GUTTER + Math.max(1, commits.length) * COLUMN + RIGHT,
    height: TOP + Math.max(0, lanes.length - 1) * LANE_PITCH + BOTTOM,
    lanes,
    commits,
    links,
  };
};
