import { defaultJsonStore, memoryJsonStore, type JsonStore } from '../../../lib/dom/json-store';

/** One key for every page of the origin: the opt-out is the reader's taste, not one board's. */
const STORAGE_KEY = 'dev-process-kit:delegation-poker:skip-strict-confirm';

const parseSkip = (input: unknown): true | null => (input === true ? true : null);

export type SkipConfirmPreference = {
  read(): boolean;
  /** Remembers the opt-out; `false` when it could only be kept for this page load. */
  remember(): boolean;
};

/** `persist` is false for `storage="off"` / `"memory"`: the opt-out then lasts this page load. */
export const skipConfirmPreference = (persist: boolean): SkipConfirmPreference => {
  const store: JsonStore<true> = persist ? defaultJsonStore(parseSkip) : memoryJsonStore(parseSkip);
  return {
    read: () => store.read(STORAGE_KEY) === true,
    remember: () => store.write(STORAGE_KEY, true),
  };
};
