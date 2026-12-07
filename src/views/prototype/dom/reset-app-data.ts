/**
 * Clears browser storage written by the prototyped app (`localStorage`,
 * `sessionStorage`, and `IndexedDB`) while preserving everything owned by
 * dev-process-kit itself (review comments, drafts, and kit preferences).
 */

export type AppStorageCollection = {
  readonly length: number;
  key(index: number): string | null;
  removeItem(key: string): void;
};

export type IndexedDbLike = {
  databases?: () => Promise<readonly { readonly name?: string | null }[]>;
  deleteDatabase(name: string): unknown;
};

const KIT_PREFIXES = ['dev-process-kit:', 'dpk-'] as const;

export const isKitStorageKey = (key: string, protectedKeys: readonly string[]): boolean => {
  if (KIT_PREFIXES.some((prefix) => key.startsWith(prefix))) return true;
  return protectedKeys.some((base) => base !== '' && (key === base || key.startsWith(`${base}:`)));
};

/** Collects `storage-key` attributes from `host` and its ancestors so kit drafts are never cleared. */
export const collectProtectedStorageKeys = (host: Element): readonly string[] => {
  const keys = new Set<string>();
  let node: Element | null = host;
  while (node !== null) {
    const key = node.getAttribute('storage-key');
    if (key !== null && key !== '') keys.add(key);
    const root = node.getRootNode();
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return [...keys];
};

const clearWebStorage = (
  storage: AppStorageCollection | null | undefined,
  protectedKeys: readonly string[],
): number => {
  if (storage === null || storage === undefined) return 0;
  try {
    const removable: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key !== null && !isKitStorageKey(key, protectedKeys)) removable.push(key);
    }
    for (const key of removable) storage.removeItem(key);
    return removable.length;
  } catch {
    return 0;
  }
};

const waitDeleteRequest = (request: unknown): Promise<void> => {
  if (typeof request !== 'object' || request === null) return Promise.resolve();
  const target = request as {
    onsuccess?: ((event: unknown) => void) | null;
    onerror?: ((event: unknown) => void) | null;
    onblocked?: ((event: unknown) => void) | null;
  };
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = (): void => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = setTimeout(done, 300);
    const finish = (): void => {
      clearTimeout(timer);
      done();
    };
    try {
      target.onsuccess = finish;
      target.onerror = finish;
      target.onblocked = finish;
    } catch {
      finish();
    }
  });
};

const clearIndexedDatabases = async (idb: IndexedDbLike | null | undefined): Promise<number> => {
  if (idb === null || idb === undefined || typeof idb.databases !== 'function') return 0;
  try {
    const entries = await idb.databases();
    const names = entries
      .map((entry) => entry.name)
      .filter((name): name is string => typeof name === 'string' && name.length > 0);
    await Promise.all(names.map((name) => waitDeleteRequest(idb.deleteDatabase(name))));
    return names.length;
  } catch {
    return 0;
  }
};

const safeGlobal = <K extends 'localStorage' | 'sessionStorage' | 'indexedDB'>(
  name: K,
): (typeof globalThis)[K] | null => {
  try {
    return globalThis[name] ?? null;
  } catch {
    return null;
  }
};

export const resetAppStorage = async (
  options: {
    readonly protectedKeys?: readonly string[];
    readonly local?: AppStorageCollection | null;
    readonly session?: AppStorageCollection | null;
    readonly idb?: IndexedDbLike | null;
  } = {},
): Promise<{ readonly storageRemoved: number; readonly databasesRemoved: number }> => {
  const protectedKeys = options.protectedKeys ?? [];
  const local = options.local === undefined ? safeGlobal('localStorage') : options.local;
  const session = options.session === undefined ? safeGlobal('sessionStorage') : options.session;
  const idb = options.idb === undefined ? (safeGlobal('indexedDB') as IndexedDbLike | null) : options.idb;
  const storageRemoved = clearWebStorage(local, protectedKeys) + clearWebStorage(session, protectedKeys);
  const databasesRemoved = await clearIndexedDatabases(idb);
  return { storageRemoved, databasesRemoved };
};
