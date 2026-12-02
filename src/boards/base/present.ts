import type { DiagramMessages } from './messages';

/** `“A” → “B”` style summaries, used by the ERD and the state diagram. */
export const changeSummary = (m: DiagramMessages, before: string, after: string): string => m.change(before, after);
