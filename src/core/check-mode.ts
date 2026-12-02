import * as v from 'valibot';

import { revisionsOf, type ChangeLog } from './changes';

export type CheckStatus = 'unchecked' | 'checked' | 'stale';

const checkRecordSchema = v.strictObject({
  /** The revision current when the reader checked it off; `null` when the page carries no change log at all. */
  revision: v.union([v.string(), v.null()]),
});

const checkStateSchema = v.strictObject({
  v: v.literal(1),
  enabled: v.boolean(),
  /** Keyed by target ref (`"type:id"`). */
  checked: v.record(v.string(), checkRecordSchema),
});

export type CheckRecord = v.InferOutput<typeof checkRecordSchema>;
export type CheckState = v.InferOutput<typeof checkStateSchema>;

export const EMPTY_CHECK_STATE: CheckState = { v: 1, enabled: false, checked: {} };

export const parseCheckState = (input: unknown): CheckState | null => {
  const result = v.safeParse(checkStateSchema, input);
  return result.success ? result.output : null;
};

/** Turning Check Mode off also clears every mark; the shell makes the reader confirm that first. */
export const withEnabled = (state: CheckState, enabled: boolean): CheckState =>
  enabled ? { ...state, enabled: true } : { ...EMPTY_CHECK_STATE, enabled: false };

export const currentRevisionOf = (log: ChangeLog | null): string | null => (log === null ? null : log.latest.revision);

/** A target goes stale when the log records an entry whose `target` is this ref in a later revision; an unplaceable ref is stale when the target appears anywhere in the kept log. */
export const statusOf = (state: CheckState, ref: string, log: ChangeLog | null): CheckStatus => {
  const record = state.checked[ref];
  if (!record) return 'unchecked';
  if (log === null || record.revision === null) return 'checked';
  const revisions = revisionsOf(log);
  const at = revisions.findIndex((revision) => revision.revision === record.revision);
  const after = at === -1 ? revisions : revisions.slice(at + 1);
  const changed = after.some((revision) => revision.entries.some((entry) => entry.target === ref));
  return changed ? 'stale' : 'checked';
};

/** Whether turning Check Mode off would discard a mark. */
export const hasCheckedTargets = (state: CheckState): boolean => Object.keys(state.checked).length > 0;

/** One click on a ref's badge: unchecked and stale both become checked at the current revision, checked is removed. */
export const withToggled = (
  state: CheckState,
  ref: string,
  status: CheckStatus,
  currentRevision: string | null,
): CheckState => {
  if (status === 'checked') {
    const { [ref]: _removed, ...checked } = state.checked;
    return { ...state, checked };
  }
  return { ...state, checked: { ...state.checked, [ref]: { revision: currentRevision } } };
};
