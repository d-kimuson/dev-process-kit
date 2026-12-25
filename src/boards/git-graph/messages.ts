import { defineMessages } from '../../core/i18n';

export const gitGraphMessages = defineMessages({
  en: {
    heading: 'Git graph',
    empty: 'No matching commits.',
    branches: 'Branches',
    commit: 'Commit',
    branch: 'Branch',
    legend: 'Legend',
    detailMessage: 'Message',
    detailBranch: 'Branch',
    detailParents: 'Parents',
    detailTags: 'Tags',
    detailDescription: 'Description',
    detailMergeKind: 'Merge',
    detailCommits: 'Commits',
    detailForkedFrom: 'Forked from',
    commitLabel: (message: string, branch: string) => `${message} · ${branch}`,
    commitCount: (count: number) => `${count} commit${count === 1 ? '' : 's'}`,
    merge: 'Merge',
  },
  ja: {
    heading: 'Git グラフ',
    empty: '該当するコミットはありません。',
    branches: 'ブランチ',
    commit: 'コミット',
    branch: 'ブランチ',
    legend: '凡例',
    detailMessage: 'メッセージ',
    detailBranch: 'ブランチ',
    detailParents: '親コミット',
    detailTags: 'タグ',
    detailDescription: '説明',
    detailMergeKind: 'マージ',
    detailCommits: 'コミット数',
    detailForkedFrom: '分岐元',
    commitLabel: (message: string, branch: string) => `${message} · ${branch}`,
    commitCount: (count: number) => `${count} 件`,
    merge: 'マージ',
  },
});

export type GitGraphMessages = ReturnType<typeof gitGraphMessages>;
