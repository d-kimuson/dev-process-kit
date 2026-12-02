import * as v from 'valibot';

import type { ElementActionResult } from '../../core/element-actions';
import type { DraftAction } from '../../core/types';
import type { ChecklistMessages } from './messages';

import { elementRefSegments } from '../../core/board-model';
import { replayElementActions, type ElementActionStep } from '../../core/replay';

export const SET_CHECKED = 'SET_CHECKED';

const itemSchema = v.strictObject({
  id: v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]+$/)),
  label: v.pipe(v.string(), v.minLength(1)),
  checked: v.optional(v.boolean()),
  note: v.optional(v.string()),
});

const checklistSchema = v.strictObject({
  items: v.array(itemSchema),
});

export type ChecklistItem = {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly note: string | null;
  readonly changed: boolean;
};

export type ChecklistData = { readonly items: readonly ChecklistItem[] };

export const emptyChecklistData = (): ChecklistData => ({ items: [] });

export const parseChecklistData = (input: unknown): ChecklistData => {
  const parsed = v.parse(checklistSchema, input);
  const ids = new Set<string>();
  return {
    items: parsed.items.map((item): ChecklistItem => {
      if (ids.has(item.id)) throw new Error(`duplicate item id: ${item.id}`);
      ids.add(item.id);
      return {
        id: item.id,
        label: item.label,
        checked: item.checked ?? false,
        note: item.note ?? null,
        changed: false,
      };
    }),
  };
};

const checkedPayload = v.object({ checked: v.boolean() });

/** The authored check of every item: the baseline an action replays over. */
export const checkedByItem = (data: ChecklistData): ReadonlyMap<string, boolean> =>
  new Map(data.items.map((item) => [item.id, item.checked]));

/** The checklist a replayed set of checks produces, against the authored data it started from. */
export const withChecks = (data: ChecklistData, checks: ReadonlyMap<string, boolean>): ChecklistData => ({
  items: data.items.map((item) => {
    const checked = checks.get(item.id) ?? item.checked;
    return { ...item, checked, changed: checked !== item.checked };
  }),
});

/** One action applied to the checks so far; `null` leaves a type outside the vocabulary unsupported. */
export const applyChecklistAction = (
  m: ChecklistMessages,
  authored: ChecklistData,
  checks: ReadonlyMap<string, boolean>,
  action: DraftAction,
): ElementActionStep<ReadonlyMap<string, boolean>> | null => {
  if (action.type !== SET_CHECKED) return null;
  const segments = elementRefSegments(action.target.id);
  const itemId = segments?.[1] === 'item' ? segments[2] : undefined;
  const payload = v.safeParse(checkedPayload, action.payload);
  if (itemId === undefined || !checks.has(itemId) || !payload.success) {
    return { stale: 'target-missing', title: m.actionTitle(itemId ?? action.target.id, true) };
  }
  const label = authored.items.find((item) => item.id === itemId)?.label ?? itemId;
  return {
    data: new Map(checks).set(itemId, payload.output.checked),
    title: m.actionTitle(label, payload.output.checked),
    tone: 'update',
  };
};

export const reduceChecklistActions = (
  m: ChecklistMessages,
  data: ChecklistData,
  actions: readonly DraftAction[],
): { readonly data: ChecklistData; readonly results: readonly ElementActionResult[] } => {
  const replayed = replayElementActions(checkedByItem(data), actions, (checks, action) =>
    applyChecklistAction(m, data, checks, action),
  );
  return { data: withChecks(data, replayed.data), results: replayed.results };
};

export const checklistProgress = (data: ChecklistData): { readonly done: number; readonly total: number } => ({
  done: data.items.filter((item) => item.checked).length,
  total: data.items.length,
});
