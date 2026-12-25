import type { CanvasDetail } from '../base/components/detail-fields';
import type { GitLayout } from './layout';
import type { GitGraphMessages } from './messages';

import { classNames } from '../base/model';
import { ancestorsOf, parentsOf, type GitGraphData, type GitLine, type GitTone } from './model';

export type GitSelection = { readonly kind: 'commit' | 'branch'; readonly id: string };

export type GitLaneView = {
  readonly id: string;
  readonly className: string;
  readonly tone: GitTone;
  readonly y: number;
  readonly label: string;
  readonly description: string | null;
  readonly title: string;
  readonly target: string;
  readonly grillQuestions: string | null;
  readonly selected: boolean;
};

export type GitLinkView = {
  readonly id: string;
  readonly className: string;
  readonly tone: GitTone;
  readonly line: GitLine;
  /** Merge lines are drawn beneath the branch lines they join. */
  readonly beneath: boolean;
  readonly d: string;
};

export type GitCommitView = {
  readonly id: string;
  readonly className: string;
  readonly tone: GitTone;
  readonly x: number;
  readonly y: number;
  readonly message: string;
  readonly tags: readonly string[];
  readonly title: string;
  readonly ariaLabel: string;
  readonly target: string;
  readonly grillQuestions: string | null;
  readonly selected: boolean;
};

export type GitCanvasView = {
  readonly width: number;
  readonly height: number;
  readonly lanesLabel: string;
  readonly lanes: readonly GitLaneView[];
  readonly links: readonly GitLinkView[];
  readonly commits: readonly GitCommitView[];
};

export type GitLegendView = {
  readonly label: string;
  readonly kinds: readonly {
    readonly id: string;
    readonly label: string;
    readonly line: GitLine;
    readonly tone: GitTone | null;
  }[];
};

export type GitSource = {
  readonly data: GitGraphData;
  readonly layout: GitLayout;
  readonly selection: GitSelection | null;
  /** Commits the tag filter keeps; `null` when no tag is active. */
  readonly matches: ReadonlySet<string> | null;
  readonly m: GitGraphMessages;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
};

/**
 * What a selection lights: a commit and every commit it is built on, or a
 * branch's own commits. The lines lit are those between two lit commits.
 */
export const relatedCommits = (data: GitGraphData, selection: GitSelection | null): ReadonlySet<string> | null => {
  if (selection === null) return null;
  if (selection.kind === 'branch')
    return new Set(data.commits.filter((commit) => commit.branch === selection.id).map((commit) => commit.id));
  return new Set([selection.id, ...ancestorsOf(data, selection.id)]);
};

export const presentCanvas = (source: GitSource): GitCanvasView => {
  const { data, layout, selection, matches, m } = source;
  const related = relatedCommits(data, selection);
  const branchTone = new Map(data.branches.map((branch) => [branch.id, branch.tone] as const));
  const branchLabel = new Map(data.branches.map((branch) => [branch.id, branch.label] as const));
  const kindOf = new Map(data.linkKinds.map((kind) => [kind.id, kind] as const));
  const lit = (id: string): boolean => related?.has(id) ?? false;
  const dimmed = (id: string): boolean => (related !== null && !lit(id)) || (matches !== null && !matches.has(id));

  const lanes = layout.lanes.map((lane): GitLaneView => {
    const selected = selection?.kind === 'branch' && selection.id === lane.branch.id;
    const count = data.commits.filter((commit) => commit.branch === lane.branch.id).length;
    return {
      id: lane.branch.id,
      className: classNames('git-lane', selected && 'is-selected', selection !== null && !selected && 'is-quiet'),
      tone: lane.branch.tone,
      y: lane.y,
      label: lane.branch.label,
      description: lane.branch.description,
      title: [lane.branch.label, lane.branch.description, m.commitCount(count)].filter(Boolean).join('\n'),
      target: source.commentRef('branch', lane.branch.id),
      grillQuestions: source.questionsOf(lane.branch),
      selected,
    };
  });

  const links = layout.links.map((link): GitLinkView => {
    const kind = link.kind === null ? undefined : kindOf.get(link.kind);
    const on = lit(link.child) && lit(link.parent);
    const off =
      (related !== null && !on) || (matches !== null && !(matches.has(link.child) && matches.has(link.parent)));
    return {
      id: link.id,
      className: classNames('git-link', `is-${link.role}`, on && 'is-related', off && 'is-dimmed'),
      tone: kind?.tone ?? branchTone.get(link.branch) ?? 'neutral',
      line: kind?.line ?? 'solid',
      beneath: link.role === 'merge',
      d: link.d,
    };
  });

  const commits = layout.commits.map((entry): GitCommitView => {
    const { commit } = entry;
    const selected = selection?.kind === 'commit' && selection.id === commit.id;
    const branch = branchLabel.get(commit.branch) ?? commit.branch;
    return {
      id: commit.id,
      className: classNames(
        'git-commit',
        commit.emphasis && 'is-emphasis',
        commit.merge !== null && 'is-merge',
        selected && 'is-selected',
        !selected && lit(commit.id) && 'is-related',
        dimmed(commit.id) && 'is-dimmed',
      ),
      tone: branchTone.get(commit.branch) ?? 'neutral',
      x: entry.x,
      y: entry.y,
      message: commit.message,
      tags: commit.tags,
      title: [commit.message, `${branch} · ${commit.id}`, commit.tags.join(' ')].filter(Boolean).join('\n'),
      ariaLabel: [m.commitLabel(commit.message, branch), ...commit.tags].join(', '),
      target: source.commentRef('commit', commit.id),
      grillQuestions: source.questionsOf(commit),
      selected,
    };
  });

  return { width: layout.width, height: layout.height, lanesLabel: m.branches, lanes, links, commits };
};

/** Only the link kinds need a key: each branch's name already sits at the head of its lane. */
export const presentLegend = (data: GitGraphData, m: GitGraphMessages): GitLegendView | null => {
  const used = new Set(data.commits.flatMap((commit) => (commit.merge?.kind ? [commit.merge.kind] : [])));
  const kinds = data.linkKinds.filter((kind) => used.has(kind.id));
  return kinds.length === 0 ? null : { label: m.legend, kinds };
};

export const presentDetail = (
  data: GitGraphData,
  selection: GitSelection,
  m: GitGraphMessages,
): CanvasDetail | null => {
  const branchLabel = (id: string) => data.branches.find((branch) => branch.id === id)?.label ?? id;
  const commitName = (id: string) => {
    const commit = data.commits.find((candidate) => candidate.id === id);
    return commit === undefined ? id : `${commit.id} · ${commit.message} (${branchLabel(commit.branch)})`;
  };
  if (selection.kind === 'branch') {
    const branch = data.branches.find((candidate) => candidate.id === selection.id);
    if (branch === undefined) return null;
    const own = data.commits.filter((commit) => commit.branch === branch.id);
    const fork = own[0]?.parent ?? null;
    return {
      kind: m.branch,
      name: branch.label,
      fields: [
        { label: m.detailDescription, value: branch.description },
        { label: m.detailForkedFrom, value: fork === null ? null : commitName(fork) },
        { label: m.detailCommits, value: String(own.length) },
      ],
    };
  }
  const commit = data.commits.find((candidate) => candidate.id === selection.id);
  if (commit === undefined) return null;
  const kind = commit.merge?.kind ? data.linkKinds.find((candidate) => candidate.id === commit.merge?.kind) : undefined;
  return {
    kind: m.commit,
    name: commit.message,
    fields: [
      { label: m.detailBranch, value: branchLabel(commit.branch) },
      { label: m.detailParents, value: parentsOf(commit).map(commitName).join('\n') },
      { label: m.detailMergeKind, value: commit.merge === null ? null : (kind?.label ?? m.merge) },
      { label: m.detailTags, value: commit.tags.join(', ') },
      { label: m.detailDescription, value: commit.description },
    ],
  };
};
