import type { CoreMessages } from '../messages';
import type { SyncState } from './channel';

export const syncStatusLabel = (state: SyncState, messages: CoreMessages): string => {
  switch (state.status) {
    case 'connecting':
      return messages.syncConnecting;
    case 'synced':
      return messages.syncSynced;
    case 'pending':
      return messages.syncPending(state.unsent);
    case 'offline':
      return messages.syncOffline;
    case 'error':
      return messages.syncError;
  }
};
