import { defineMessages } from '../i18n';

export const contextMenuMessages = defineMessages({
  en: {
    menu: 'Context menu',
    copyText: 'Copy text',
    feedback: 'Review comment',
    reviewComment: 'Review comment',
    resetView: 'Reset view',
    renamePage: 'Rename',
    resetPositions: 'Reset positions',
    duplicate: 'Duplicate',
    delete: 'Delete',
  },
  ja: {
    menu: 'コンテキストメニュー',
    copyText: 'テキストをコピー',
    feedback: 'レビューコメント',
    reviewComment: 'レビューコメント',
    resetView: '表示をリセット',
    renamePage: '名前を変更',
    resetPositions: '位置をリセット',
    duplicate: '複製',
    delete: '削除',
  },
});

export type ContextMenuMessages = ReturnType<typeof contextMenuMessages>;
