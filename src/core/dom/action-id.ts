import type { KeyValueStore } from '../../lib/dom/json-store';

import { actionIdSource } from '../action-id';

const browserStore = (): KeyValueStore | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Access throws when cookies are blocked.
    return null;
  }
};

let defaultSource: (() => string) | null = null;

export const createActionId = (): string => {
  defaultSource ??= actionIdSource(browserStore());
  return defaultSource();
};
