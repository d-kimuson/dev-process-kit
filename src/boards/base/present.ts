import type { DiagramMessages } from './messages';

export const changeSummary = (m: DiagramMessages, before: string, after: string): string => m.change(before, after);
