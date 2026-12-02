export {
  artifactDb,
  type ArtifactDb,
  type ArtifactDbNameResolver,
  type ArtifactDbOptions,
} from '../core/sync/artifact-db';
export { polling, type PollingOptions, type Visibility } from '../core/sync/dom/polling';
export {
  SYNC_PROTOCOL,
  SYNC_REQUEST_EVENT,
  type Author,
  type Cursor,
  type LocalOp,
  type RemoteOp,
  type RemoteUpdate,
  type SyncedAction,
  type SyncHost,
  type SyncRequestDetail,
  type SyncSession,
  type SyncSink,
  type SyncStatus,
} from '../core/sync/protocol';
export {
  serveDraftSync,
  type ServeDraftSyncOptions,
  type Transport,
  type TransportContext,
  type WakeSource,
} from '../core/sync/dom/serve';
export type { StorageLike } from '../core/persistence';
