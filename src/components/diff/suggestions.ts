import * as v from 'valibot';

import type { ElementActionResult } from '../../core/element-actions';
import type { DraftAction } from '../../core/types';
import type { DiffMessages } from './messages';

import { elementRefSegments } from '../../core/board-model';
import { lineIdOf, type DiffData, type DiffLine } from './model';

export const SUGGEST_CHANGE = 'SUGGEST_CHANGE';

const suggestionPayload = v.strictObject({ text: v.string() });

export type Suggestion = {
  readonly action: string;
  readonly text: string;
};

export const lineKey = (path: string, line: string): string => `${path}\n${line}`;

export const replaySuggestions = (
  m: DiffMessages,
  data: DiffData,
  actions: readonly DraftAction[],
): {
  readonly byLine: ReadonlyMap<string, readonly Suggestion[]>;
  readonly results: readonly ElementActionResult[];
} => {
  const lines = new Map<string, DiffLine>(
    data.files.flatMap((file) =>
      file.hunks.flatMap((hunk) => hunk.lines.map((line) => [lineKey(file.path, lineIdOf(line)), line] as const)),
    ),
  );
  const byLine = new Map<string, Suggestion[]>();
  const results = actions.map((action): ElementActionResult => {
    if (action.type !== SUGGEST_CHANGE) return { id: action.id, title: action.type, stale: 'unsupported-action-type' };
    const segments = elementRefSegments(action.target.id);
    const [, kind, path, line] = segments ?? [];
    const title = m.suggestTitle(path ?? action.target.id, line?.startsWith('R') ? line.slice(1) : (line ?? ''));
    const payload = v.safeParse(suggestionPayload, action.payload);
    if (kind !== 'line' || path === undefined || line === undefined || !line.startsWith('R')) {
      return { id: action.id, title, stale: 'target-missing' };
    }
    if (!payload.success) return { id: action.id, title, stale: 'constraint-violated' };
    const key = lineKey(path, line);
    if (!lines.has(key)) return { id: action.id, title, stale: 'target-missing' };
    byLine.set(key, [...(byLine.get(key) ?? []), { action: action.id, text: payload.output.text }]);
    return { id: action.id, title, summary: payload.output.text, tone: 'update' };
  });
  return { byLine, results };
};
