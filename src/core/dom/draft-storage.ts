import { MemoryDraftStorage, WebStorageDraftStorage, type DraftStorage } from '../persistence';

export const defaultStorage = (): DraftStorage => {
  try {
    if (typeof localStorage !== 'undefined') return new WebStorageDraftStorage(localStorage);
  } catch {
    /* access can throw when cookies are blocked */
  }
  return new MemoryDraftStorage();
};

export const defaultStorageKey = (template: string): string => {
  const path = typeof location === 'undefined' ? 'local' : `${location.pathname}${location.search}`;
  return `dev-process-kit:draft:${path}:${template}`;
};
