export { FRAMEWORK_VERSION } from './version';
export { ViewElement } from './element';
export type { ViewApi, ViewSnapshot, ShellRegions, ViewRenderContext } from './shell/contracts';
export { DraftController } from './controller';
export type { DraftControllerOptions, DraftExport } from './controller';
export { derive, liveActions, commentTargetKey } from './derive';
export type { Derivation, StaleAction, StaleReason } from './derive';
export { buildAgentBrief } from './export';
export { COMMENT_ACTION, serializeDraft, appendAction, dedupeKeyOf } from './action';
export { COMMENT_DESCRIPTOR, commentActionSchema, commentBody } from './comment';
export {
  assertNever,
  defineAction,
  draftActionEnvelopeSchema,
  entityDedupeKey,
  parseViewAction,
  payloadFor,
  targetSchema,
} from './schema';
export type { ActionName, ActionSpec, ActionSpecs, PayloadOfSpec, ViewAction } from './schema';
export { parseHash, formatHash, patchNavigation, EMPTY_NAVIGATION } from './navigation';
export { createActionId } from './dom/action-id';
export { createEntityId, parseTargetRef, slugify, targetRef, toTarget } from './target';
export { WebStorageDraftStorage, MemoryDraftStorage } from './persistence';
export { defaultStorage, defaultStorageKey } from './dom/draft-storage';
export type { DraftStorage, StorageLike } from './persistence';
// The element's side of sharing a draft; the host's side is the `sync` entry.
export { SYNC_PROTOCOL, SYNC_REQUEST_EVENT } from './sync/protocol';
export type {
  Author,
  Cursor,
  LocalOp,
  RemoteOp,
  RemoteUpdate,
  SyncedAction,
  SyncHost,
  SyncRequestDetail,
  SyncSession,
  SyncSink,
  SyncStatus,
} from './sync/protocol';
export { tokens, controls } from './theme-styles';
// The reveal a component answers when it keeps a comment target out of sight.
export { REVEAL_TARGET_EVENT, askToShow, isShown } from './shell/reveal';
export type { RevealTargetDetail } from './shell/reveal';
export type { SidebarLayout, SidebarNarrow, SidebarSide } from './layouts/index';
export {
  iconArrowDown,
  iconArrowUp,
  iconClose,
  iconComment,
  iconGrip,
  iconLink,
  iconMove,
  iconPencil,
  iconPlus,
  iconTrash,
} from './render/icons';
export type {
  ActionDescriptor,
  ActionDescription,
  ActionInput,
  ActionMode,
  ActionTarget,
  ActionTone,
  ApplyResult,
  CommentTargetOption,
  DispatchOutcome,
  BatchDispatchOutcome,
  DraftAction,
  Navigation,
  NavigationPatch,
  ViewDefinition,
  ValidationIssue,
} from './types';
