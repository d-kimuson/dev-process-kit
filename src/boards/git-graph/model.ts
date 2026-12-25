import * as v from 'valibot';

export const GIT_TONES = ['neutral', 'accent', 'blue', 'green', 'amber', 'violet', 'danger'] as const;
export type GitTone = (typeof GIT_TONES)[number];

/** The tones a branch without its own takes, in lane order. */
const DEFAULT_TONES: readonly GitTone[] = ['blue', 'violet', 'green', 'amber', 'accent', 'danger'];

export type GitLine = 'solid' | 'dashed' | 'dotted';

export type GitBranch = {
  readonly id: string;
  readonly label: string;
  readonly tone: GitTone;
  readonly description: string | null;
  readonly questions: string | null;
};

export type GitLinkKind = {
  readonly id: string;
  readonly label: string;
  readonly line: GitLine;
  readonly tone: GitTone | null;
};

export type GitCommit = {
  readonly id: string;
  readonly branch: string;
  readonly message: string;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly emphasis: boolean;
  /** The first parent: the previous commit on the branch, or the fork point. `null` only for the root commit. */
  readonly parent: string | null;
  /** The second parent, when the commit merges another branch in. */
  readonly merge: { readonly from: string; readonly kind: string | null } | null;
  readonly questions: string | null;
};

export type GitGraphData = {
  readonly branches: readonly GitBranch[];
  readonly linkKinds: readonly GitLinkKind[];
  /** In time order, oldest first. */
  readonly commits: readonly GitCommit[];
};

const idSchema = v.pipe(v.string(), v.minLength(1));
const toneSchema = v.picklist(GIT_TONES);

const branchSchema = v.strictObject({
  id: idSchema,
  label: idSchema,
  tone: v.optional(toneSchema),
  description: v.optional(v.string()),
  questions: v.optional(v.string()),
});

const linkKindSchema = v.strictObject({
  id: idSchema,
  label: idSchema,
  line: v.optional(v.picklist(['solid', 'dashed', 'dotted']), 'dashed'),
  tone: v.optional(toneSchema),
});

const commitSchema = v.strictObject({
  id: idSchema,
  branch: idSchema,
  message: idSchema,
  description: v.optional(v.string()),
  tags: v.optional(v.array(idSchema), []),
  emphasis: v.optional(v.boolean(), false),
  from: v.optional(idSchema),
  merge: v.optional(v.strictObject({ from: idSchema, kind: v.optional(idSchema) })),
  questions: v.optional(v.string()),
});

const graphSchema = v.strictObject({
  branches: v.pipe(v.array(branchSchema), v.minLength(1)),
  linkKinds: v.optional(v.array(linkKindSchema), []),
  commits: v.optional(v.array(commitSchema), []),
});

const claim = (ids: Set<string>, id: string, label: string): void => {
  if (ids.has(id)) throw new Error(`duplicate ${label} id: ${id}`);
  ids.add(id);
};

/**
 * Commits are authored oldest first, so a parent is always a commit already
 * read: a reference forward in time is an error rather than a cycle to detect.
 */
export const parseGitGraphData = (input: unknown): GitGraphData => {
  const parsed = v.parse(graphSchema, input);
  const branchIds = new Set<string>();
  const branches = parsed.branches.map((branch, index): GitBranch => {
    claim(branchIds, branch.id, 'branch');
    return {
      id: branch.id,
      label: branch.label,
      tone: branch.tone ?? DEFAULT_TONES[index % DEFAULT_TONES.length] ?? 'blue',
      description: branch.description ?? null,
      questions: branch.questions ?? null,
    };
  });
  const kindIds = new Set<string>();
  const linkKinds = parsed.linkKinds.map((kind): GitLinkKind => {
    claim(kindIds, kind.id, 'link kind');
    return { id: kind.id, label: kind.label, line: kind.line, tone: kind.tone ?? null };
  });
  const branchOf = new Map<string, string>();
  const tip = new Map<string, string>();
  const commits = parsed.commits.map((commit, index): GitCommit => {
    if (branchOf.has(commit.id)) throw new Error(`duplicate commit id: ${commit.id}`);
    if (!branchIds.has(commit.branch)) throw new Error(`commit ${commit.id}: unknown branch ${commit.branch}`);
    const earlier = (ref: string, field: string): void => {
      if (ref === commit.id) throw new Error(`commit ${commit.id}: ${field} names the commit itself`);
      if (!branchOf.has(ref)) throw new Error(`commit ${commit.id}: ${field} ${ref} is not an earlier commit`);
    };
    const previous = tip.get(commit.branch) ?? null;
    if (commit.from !== undefined) {
      if (previous !== null)
        throw new Error(`commit ${commit.id}: only the first commit on ${commit.branch} takes from`);
      earlier(commit.from, 'from');
      if (branchOf.get(commit.from) === commit.branch)
        throw new Error(`commit ${commit.id}: from ${commit.from} is on the same branch`);
    } else if (previous === null && index > 0) {
      throw new Error(`commit ${commit.id}: the first commit on ${commit.branch} needs from (the fork point)`);
    }
    if (commit.merge !== undefined) {
      earlier(commit.merge.from, 'merge.from');
      if (branchOf.get(commit.merge.from) === commit.branch)
        throw new Error(`commit ${commit.id}: merge.from ${commit.merge.from} is on the same branch`);
      if (commit.merge.kind !== undefined && !kindIds.has(commit.merge.kind))
        throw new Error(`commit ${commit.id}: unknown link kind ${commit.merge.kind}`);
    }
    branchOf.set(commit.id, commit.branch);
    tip.set(commit.branch, commit.id);
    return {
      id: commit.id,
      branch: commit.branch,
      message: commit.message,
      description: commit.description ?? null,
      tags: commit.tags,
      emphasis: commit.emphasis,
      parent: commit.from ?? previous,
      merge: commit.merge === undefined ? null : { from: commit.merge.from, kind: commit.merge.kind ?? null },
      questions: commit.questions ?? null,
    };
  });
  return { branches, linkKinds, commits };
};

export const emptyGitGraphData = (): GitGraphData => ({ branches: [], linkKinds: [], commits: [] });

export const parentsOf = (commit: GitCommit): readonly string[] => [
  ...(commit.parent === null ? [] : [commit.parent]),
  ...(commit.merge === null ? [] : [commit.merge.from]),
];

/** Every commit the given one is built on, itself excluded. */
export const ancestorsOf = (data: GitGraphData, id: string): ReadonlySet<string> => {
  const byId = new Map(data.commits.map((commit) => [commit.id, commit] as const));
  const seen = new Set<string>();
  const start = byId.get(id);
  const stack = start === undefined ? [] : [...parentsOf(start)];
  while (stack.length > 0) {
    const next = stack.pop();
    if (next === undefined || seen.has(next)) continue;
    seen.add(next);
    const commit = byId.get(next);
    if (commit !== undefined) stack.push(...parentsOf(commit));
  }
  return seen;
};
