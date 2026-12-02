import * as v from 'valibot';

import type { ElementActionResult } from '../../core/element-actions';
import type { DraftAction } from '../../core/types';
import type { DiffMessages } from './messages';

import { elementRefSegments } from '../../core/board-model';
import { replayElementActions, type ElementActionStep } from '../../core/replay';
import { lineIdOf, type DiffData } from './model';

export const SUGGEST_CHANGE = 'SUGGEST_CHANGE';

const suggestionPayload = v.strictObject({ text: v.string() });

export type Suggestion = {
  readonly action: string;
  readonly text: string;
};

export const lineKey = (path: string, line: string): string => `${path}\n${line}`;

/** One action applied to the suggestions so far, keyed by line; `null` leaves a type outside the vocabulary unsupported. */
export const applySuggestion = (
  m: DiffMessages,
  data: DiffData,
  byLine: ReadonlyMap<string, readonly Suggestion[]>,
  action: DraftAction,
): ElementActionStep<ReadonlyMap<string, readonly Suggestion[]>> | null => {
  if (action.type !== SUGGEST_CHANGE) return null;
  const segments = elementRefSegments(action.target.id);
  const [, kind, path, line] = segments ?? [];
  const title = m.suggestTitle(path ?? action.target.id, line?.startsWith('R') ? line.slice(1) : (line ?? ''));
  const payload = v.safeParse(suggestionPayload, action.payload);
  if (kind !== 'line' || path === undefined || line === undefined || !line.startsWith('R')) {
    return { stale: 'target-missing', title };
  }
  if (!payload.success) return { stale: 'constraint-violated', title };
  const key = lineKey(path, line);
  if (
    !data.files.some((file) =>
      file.hunks.some((hunk) => hunk.lines.some((item) => lineKey(file.path, lineIdOf(item)) === key)),
    )
  ) {
    return { stale: 'target-missing', title };
  }
  return {
    data: new Map(byLine).set(key, [...(byLine.get(key) ?? []), { action: action.id, text: payload.output.text }]),
    title,
    summary: payload.output.text,
    tone: 'update',
  };
};

export const replaySuggestions = (
  m: DiffMessages,
  data: DiffData,
  actions: readonly DraftAction[],
): {
  readonly byLine: ReadonlyMap<string, readonly Suggestion[]>;
  readonly results: readonly ElementActionResult[];
} => {
  const initial: ReadonlyMap<string, readonly Suggestion[]> = new Map();
  const replayed = replayElementActions(initial, actions, (byLine, action) => applySuggestion(m, data, byLine, action));
  return { byLine: replayed.data, results: replayed.results };
};
