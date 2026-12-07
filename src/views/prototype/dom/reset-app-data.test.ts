import { describe, expect, it, vi } from 'vitest';

import {
  collectProtectedStorageKeys,
  isKitStorageKey,
  resetAppStorage,
  type AppStorageCollection,
  type IndexedDbLike,
} from './reset-app-data';

const memoryStorage = (
  initial: Record<string, string>,
): AppStorageCollection & { readonly map: Map<string, string> } => {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
};

describe('resetAppStorage', () => {
  it('deletes app keys in localStorage, sessionStorage, and IndexedDB while preserving kit keys', async () => {
    const local = memoryStorage({
      'my-app:cart': '[{"id":1}]',
      'my-app:user': 'alice',
      'dev-process-kit:color-scheme': '"dark"',
      'dev-process-kit:draft:/:prototype': '{"v":1}',
      'dpk-formal-model-diagram:action-params': 'open',
      'sample-prototype': '{"v":1}',
      'sample-prototype:check-mode': '{}',
    });
    const session = memoryStorage({
      'my-app:wizard-step': '2',
      'sample-prototype:unsent-text': '{}',
    });
    const deleted: string[] = [];
    const idb: IndexedDbLike = {
      databases: vi.fn(async () => [{ name: 'my-app-db' }, { name: 'cache-db' }, { name: '' }]),
      deleteDatabase: vi.fn((name: string) => {
        deleted.push(name);
        const req: { onsuccess?: (() => void) | null } = {};
        queueMicrotask(() => req.onsuccess?.());
        return req;
      }),
    };

    const result = await resetAppStorage({
      protectedKeys: ['sample-prototype'],
      local,
      session,
      idb,
    });

    expect(result).toEqual({ storageRemoved: 3, databasesRemoved: 2 });
    expect([...local.map.keys()]).toEqual([
      'dev-process-kit:color-scheme',
      'dev-process-kit:draft:/:prototype',
      'dpk-formal-model-diagram:action-params',
      'sample-prototype',
      'sample-prototype:check-mode',
    ]);
    expect([...session.map.keys()]).toEqual(['sample-prototype:unsent-text']);
    expect(deleted).toEqual(['my-app-db', 'cache-db']);
  });

  it('recognizes kit prefixes and protected storage keys', () => {
    expect(isKitStorageKey('dev-process-kit:locale', [])).toBe(true);
    expect(isKitStorageKey('dpk-foo', [])).toBe(true);
    expect(isKitStorageKey('app-draft', ['app-draft'])).toBe(true);
    expect(isKitStorageKey('app-draft:seen-changes', ['app-draft'])).toBe(true);
    expect(isKitStorageKey('app-draft-other', ['app-draft'])).toBe(false);
    expect(isKitStorageKey('cart_items', ['app-draft'])).toBe(false);
  });

  it('collects storage-key attributes from the element and its ancestors', () => {
    const app = document.createElement('div');
    app.setAttribute('storage-key', 'outer-app');
    const view = document.createElement('div');
    view.setAttribute('storage-key', 'inner-view');
    app.append(view);
    expect(collectProtectedStorageKeys(view)).toEqual(['inner-view', 'outer-app']);
  });
});
