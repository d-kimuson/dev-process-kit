import { defineMessages } from '../../core/i18n';

export const tagFilterMessages = defineMessages({
  en: {
    tagFilter: 'Filter by tag',
    tagMatchValue: (mode: string) => `Tag matching: ${mode}`,
    clearTags: 'Clear',
  },
  ja: {
    tagFilter: 'タグの絞り込み',
    tagMatchValue: (mode: string) => `タグの一致条件: ${mode}`,
    clearTags: '解除',
  },
});

export type TagFilterMessages = ReturnType<typeof tagFilterMessages>;
