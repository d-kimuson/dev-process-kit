import { afterEach, describe, expect, it } from 'vitest';

import type { ContextMenuRequest } from '../../core/context-menu/types';

import { parseTargetRef } from '../../core/target';
import { DpkBoardGitGraph } from './element';
import { defineGitGraph } from './index';
import { COLUMN, LANE_GUTTER, LANE_PITCH, layoutGitGraph, linkId } from './layout';
import { gitGraphMessages } from './messages';
import { ancestorsOf, parseGitGraphData } from './model';
import { presentDetail, presentLegend } from './present';

defineGitGraph();

const m = gitGraphMessages('en');

const raw = {
  branches: [
    { id: 'main', label: 'main' },
    { id: 'hotfix', label: 'hotfix/2.4.1', tone: 'danger' },
    { id: 'release', label: 'release/2.4' },
    { id: 'develop', label: 'develop' },
    { id: 'feature', label: 'feature/handover' },
  ],
  linkKinds: [{ id: 'back', label: 'Back-merge', line: 'dashed' }],
  commits: [
    { id: 'm1', branch: 'main', message: 'Release 2.3', tags: ['v2.3.0'] },
    { id: 'd1', branch: 'develop', message: 'Start 2.4', from: 'm1' },
    { id: 'f1', branch: 'feature', message: 'Handover screen', from: 'd1' },
    { id: 'd2', branch: 'develop', message: 'Sort the list' },
    { id: 'd3', branch: 'develop', message: 'Merge handover', merge: { from: 'f1' } },
    { id: 'r1', branch: 'release', message: 'Wording fix', from: 'd3' },
    { id: 'm2', branch: 'main', message: 'Release 2.4', tags: ['v2.4.0'], merge: { from: 'r1' } },
    { id: 'd4', branch: 'develop', message: 'Back-merge 2.4', merge: { from: 'r1', kind: 'back' } },
    { id: 'h1', branch: 'hotfix', message: 'Fix the 5xx', from: 'm2', emphasis: true },
    { id: 'm3', branch: 'main', message: 'Hotfix 2.4.1', tags: ['v2.4.1'], merge: { from: 'h1' } },
  ],
};

afterEach(() => {
  document.body.replaceChildren();
});

describe('git graph data', () => {
  it('takes the previous commit on the branch as the first parent, and the fork point for the first', () => {
    const data = parseGitGraphData(raw);
    const byId = (id: string) => data.commits.find((commit) => commit.id === id);
    expect(byId('m1')?.parent).toBeNull();
    expect(byId('d1')?.parent).toBe('m1');
    expect(byId('d2')?.parent).toBe('d1');
    expect(byId('d3')).toMatchObject({ parent: 'd2', merge: { from: 'f1', kind: null } });
    expect(byId('d4')?.merge).toEqual({ from: 'r1', kind: 'back' });
    expect(data.branches.map((branch) => branch.tone)).toEqual(['blue', 'danger', 'green', 'amber', 'accent']);
  });

  it('collects what a commit is built on through both parents', () => {
    const data = parseGitGraphData(raw);
    expect([...ancestorsOf(data, 'm3')].sort()).toEqual(['d1', 'd2', 'd3', 'f1', 'h1', 'm1', 'm2', 'r1']);
    expect([...ancestorsOf(data, 'd2')].sort()).toEqual(['d1', 'm1']);
  });

  it.each([
    [{ ...raw, commits: [raw.commits[0], { id: 'x', branch: 'develop', message: 'x' }] }, /needs from/],
    [{ ...raw, commits: [raw.commits[0], { id: 'x', branch: 'develop', message: 'x', from: 'later' }] }, /earlier/],
    [{ ...raw, commits: [raw.commits[0], { id: 'm1', branch: 'develop', message: 'x', from: 'm1' }] }, /duplicate/],
    [{ ...raw, commits: [raw.commits[0], { id: 'x', branch: 'nope', message: 'x' }] }, /unknown branch/],
    [{ ...raw, commits: [raw.commits[0], { id: 'x', branch: 'main', message: 'x', from: 'm1' }] }, /only the first/],
    [
      { ...raw, commits: [raw.commits[0], { id: 'x', branch: 'main', message: 'x', merge: { from: 'm1' } }] },
      /same branch/,
    ],
    [
      {
        ...raw,
        commits: [
          raw.commits[0],
          raw.commits[1],
          { id: 'x', branch: 'main', message: 'x', merge: { from: 'd1', kind: 'nope' } },
        ],
      },
      /unknown link kind/,
    ],
    [{ ...raw, extra: true }, /extra/],
  ])('rejects a history that cannot be drawn (%#)', (input, error) => {
    expect(() => parseGitGraphData(input)).toThrow(error);
  });
});

describe('git graph layout', () => {
  const layout = layoutGitGraph(parseGitGraphData(raw));
  const at = (id: string) => layout.commits.find((entry) => entry.commit.id === id);
  const link = (child: string, parent: string) => layout.links.find((entry) => entry.id === linkId(child, parent));

  it('gives each branch a lane and each commit a column in time order', () => {
    expect(layout.lanes.map((lane) => lane.y)).toEqual([0, 1, 2, 3, 4].map((index) => 60 + index * LANE_PITCH));
    expect(at('m1')).toMatchObject({ column: 0, x: LANE_GUTTER + COLUMN / 2, y: 60 });
    expect(at('d2')).toMatchObject({ column: 3, y: 60 + 3 * LANE_PITCH });
    expect(layout.width).toBeGreaterThan(at('m3')?.x ?? Infinity);
  });

  it('runs a branch straight, and bends a fork right after its fork point', () => {
    expect(link('d2', 'd1')).toMatchObject({ role: 'line', d: `M${at('d1')?.x} ${at('d1')?.y} H${at('d2')?.x}` });
    const fork = link('h1', 'm2');
    expect(fork?.role).toBe('fork');
    expect(fork?.d.startsWith(`M${at('m2')?.x} ${at('m2')?.y} C`)).toBe(true);
    expect(fork?.d.endsWith(`H${at('h1')?.x}`)).toBe(true);
    expect(link('d1', 'm1')?.d).toBe(
      `M${at('m1')?.x} ${at('m1')?.y} C${(at('m1')?.x ?? 0) + COLUMN / 2} 60 ${(at('m1')?.x ?? 0) + COLUMN / 2} ${at('d1')?.y} ${at('d1')?.x} ${at('d1')?.y}`,
    );
  });

  it('runs a merge along the branch it comes from, bending in just before the merge commit', () => {
    const merge = link('d4', 'r1');
    expect(merge).toMatchObject({ role: 'merge', branch: 'release', kind: 'back' });
    expect(merge?.d).toMatch(new RegExp(`^M${at('r1')?.x} ${at('r1')?.y} H${(at('d4')?.x ?? 0) - COLUMN} C`));
    expect(merge?.d.endsWith(`${at('d4')?.x} ${at('d4')?.y}`)).toBe(true);
    expect(link('m2', 'r1')).toMatchObject({ role: 'merge', kind: null });
  });

  it('bends a merge out early when the run would pass under a later commit of its branch', () => {
    const data = parseGitGraphData({
      branches: [
        { id: 'a', label: 'a' },
        { id: 'b', label: 'b' },
      ],
      commits: [
        { id: 'a1', branch: 'a', message: 'a1' },
        { id: 'b1', branch: 'b', message: 'b1', from: 'a1' },
        { id: 'b2', branch: 'b', message: 'b2' },
        { id: 'b3', branch: 'b', message: 'b3' },
        { id: 'a2', branch: 'a', message: 'a2', merge: { from: 'b1' } },
      ],
    });
    const early = layoutGitGraph(data).links.find((entry) => entry.id === linkId('a2', 'b1'));
    expect(early?.d).toMatch(/^M\S+ \S+ C.* H\S+$/);
  });
});

describe('git graph presenters', () => {
  const data = parseGitGraphData(raw);

  it('names a commit’s parents, merge kind and tags in its details', () => {
    expect(presentDetail(data, { kind: 'commit', id: 'd4' }, m)).toEqual({
      kind: m.commit,
      name: 'Back-merge 2.4',
      fields: [
        { label: m.detailBranch, value: 'develop' },
        { label: m.detailParents, value: 'd3 · Merge handover (develop)\nr1 · Wording fix (release/2.4)' },
        { label: m.detailMergeKind, value: 'Back-merge' },
        { label: m.detailTags, value: '' },
        { label: m.detailDescription, value: null },
      ],
    });
  });

  it('names a branch’s fork point and commit count', () => {
    expect(presentDetail(data, { kind: 'branch', id: 'release' }, m)?.fields).toEqual([
      { label: m.detailDescription, value: null },
      { label: m.detailForkedFrom, value: 'd3 · Merge handover (develop)' },
      { label: m.detailCommits, value: '1' },
    ]);
  });

  it('keys only the link kinds a merge uses', () => {
    expect(presentLegend(data, m)?.kinds.map((kind) => kind.id)).toEqual(['back']);
    expect(presentLegend({ ...data, linkKinds: [] }, m)).toBeNull();
  });
});

const settle = async (element: DpkBoardGitGraph): Promise<void> => {
  for (let index = 0; index < 3; index++) await element.updateComplete;
};

const mount = async (input: unknown = raw): Promise<DpkBoardGitGraph> => {
  const element = new DpkBoardGitGraph();
  element.id = 'git';
  element.data = parseGitGraphData(input);
  document.body.append(element);
  await settle(element);
  return element;
};

const cls = (element: DpkBoardGitGraph, id: string): string =>
  element.renderRoot.querySelector(`[data-commit="${id}"]`)?.className ?? '';

const focused = (element: DpkBoardGitGraph): string | undefined => {
  const active = (element.renderRoot as ShadowRoot).activeElement;
  return active instanceof HTMLElement ? active.dataset['commit'] : undefined;
};

const key = (element: DpkBoardGitGraph, id: string, name: string): void => {
  element.renderRoot
    .querySelector<HTMLElement>(`[data-commit="${id}"]`)
    ?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
};

describe('dpk-board-git-graph', () => {
  it('draws a lane label per branch, a dot per commit and the tags above them', async () => {
    const element = await mount();
    expect([...element.renderRoot.querySelectorAll('[data-branch]')].map((lane) => lane.textContent?.trim())).toEqual(
      raw.branches.map((branch) => branch.label),
    );
    expect(element.renderRoot.querySelectorAll('[data-commit]')).toHaveLength(raw.commits.length);
    expect(element.renderRoot.querySelector('[data-commit="m2"] .git-tag')?.textContent).toBe('v2.4.0');
    expect(cls(element, 'h1')).toContain('is-emphasis');
    expect(element.renderRoot.querySelector('[data-link="d4<r1"]')?.getAttribute('stroke-dasharray')).toBe('6 5');
    expect(element.renderRoot.querySelector('.diagram-legend')?.textContent).toContain('Back-merge');
  });

  it('lights the selected commit’s ancestry and dims the rest', async () => {
    const element = await mount();
    element.select({ kind: 'commit', id: 'd4' });
    await settle(element);
    expect(cls(element, 'd4')).toContain('is-selected');
    expect(cls(element, 'r1')).toContain('is-related');
    expect(cls(element, 'f1')).toContain('is-related');
    expect(cls(element, 'h1')).toContain('is-dimmed');
    expect(cls(element, 'm2')).toContain('is-dimmed');
    const linkClass = (id: string) => element.renderRoot.querySelector(`[data-link="${id}"]`)?.getAttribute('class');
    expect(linkClass('d4<r1')).toContain('is-related');
    expect(linkClass('m2<r1')).toContain('is-dimmed');
  });

  it('selects a commit or a branch by clicking it', async () => {
    const element = await mount();
    element.renderRoot.querySelector<HTMLElement>('[data-commit="h1"]')?.click();
    await settle(element);
    expect(element.selection).toEqual({ kind: 'commit', id: 'h1' });
    element.renderRoot.querySelector<HTMLElement>('[data-branch="develop"]')?.click();
    await settle(element);
    expect(element.selection).toEqual({ kind: 'branch', id: 'develop' });
    expect(cls(element, 'd2')).toContain('is-related');
    expect(cls(element, 'm1')).toContain('is-dimmed');
  });

  it('moves focus through time with ←/→ and between lanes with ↑/↓', async () => {
    const element = await mount();
    key(element, 'd2', 'ArrowRight');
    expect(focused(element)).toBe('d3');
    key(element, 'd3', 'ArrowLeft');
    expect(focused(element)).toBe('d2');
    key(element, 'd2', 'ArrowUp');
    expect(focused(element)).toBe('r1');
    key(element, 'r1', 'ArrowDown');
    expect(focused(element)).toBe('d3');
    key(element, 'd3', 'End');
    expect(focused(element)).toBe('m3');
    key(element, 'm3', 'Home');
    expect(focused(element)).toBe('m1');
  });

  it('dims the commits a tag filter leaves out, and is empty when none match', async () => {
    const element = await mount();
    element.tagFilter = { match: 'any', active: ['v2.4.0'] };
    await settle(element);
    expect(cls(element, 'm2')).not.toContain('is-dimmed');
    expect(cls(element, 'm1')).toContain('is-dimmed');
    expect(element.renderRoot.querySelector('.diagram-empty')).toBeNull();
    element.tagFilter = { match: 'all', active: ['v2.4.0', 'v2.4.1'] };
    await settle(element);
    expect(element.renderRoot.querySelector('.diagram-empty')?.textContent).toBe(m.empty);
  });

  it('offers branches and commits as comment targets', async () => {
    const element = await mount();
    const values = element.commentTargets.map((target) => target.value);
    expect(values).toContain('element:git/branch/hotfix');
    expect(values).toContain('element:git/commit/h1');
    const request: ContextMenuRequest = { clientX: 0, clientY: 0, target: parseTargetRef('element:git/commit/h1') };
    const entry = (element.getContextMenuItems(request) ?? [])
      .flatMap((group) => group.entries)
      .find((candidate) => candidate.id === 'review-comment');
    if (entry?.kind === 'item') entry.run();
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-target')?.textContent).toBe('Fix the 5xx · hotfix/2.4.1');
  });

  it('names itself in the page’s language', async () => {
    const element = new DpkBoardGitGraph();
    element.setAttribute('lang', 'ja');
    element.data = parseGitGraphData({ ...raw, commits: [] });
    document.body.append(element);
    await settle(element);
    expect(element.renderRoot.querySelector('.diagram-empty')?.textContent).toBe(gitGraphMessages('ja').empty);
  });

  it('draws only the figure with chrome="none"', async () => {
    const element = await mount();
    element.chrome = 'none';
    await settle(element);
    expect(element.renderRoot.querySelector('dpk-dialog-panel')?.getAttribute('chrome')).toBe('none');
    expect(element.renderRoot.querySelectorAll('[data-commit]')).toHaveLength(raw.commits.length);
    expect(element.renderRoot.querySelector('.diagram-legend-flow .diagram-legend')).not.toBeNull();
  });
});
