import type { ExtendRightClickRunDetail } from '../components/extend-right-click/element';
import type {
  MatrixReorderColumnDetail,
  MatrixReorderRowDetail,
  MatrixReorderSubColumnDetail,
} from '../components/matrix/model';
import type { SelectionBarActionDetail } from '../components/selection-bar/types';
import type { TagMatch } from '../core/board-model';
import type { DialogCloseDetail } from '../core/dialog/controller';
import type {
  ACTION_EVENT,
  BOARD_RENDERED_EVENT,
  BROWSER_NAVIGATE_EVENT,
  CANVAS_CHANGE_EVENT,
  CANVAS_DISMISS_EVENT,
  CHANGE_EVENT,
  COMBOBOX_CHANGE_EVENT,
  COMMENT_REQUEST_EVENT,
  COMMENT_SUBMIT_EVENT,
  COMMENT_TARGETS_CHANGE_EVENT,
  COMMIT_EVENT,
  DIAGRAM_SELECT_EVENT,
  DIAGRAM_VIEW_EVENT,
  DIALOG_CLOSE_EVENT,
  ELEMENT_ACTION_EVENT,
  ELEMENT_COMMENT_EXIT_EVENT,
  ELEMENT_COMMENT_STATE_EVENT,
  ERROR_EVENT,
  EXTEND_RIGHT_CLICK_RUN_EVENT,
  LAYOUT_CHANGE_EVENT,
  LOCALE_CHANGE_EVENT,
  MATRIX_REORDER_COLUMN_EVENT,
  MATRIX_REORDER_ROW_EVENT,
  MATRIX_REORDER_SUB_COLUMN_EVENT,
  MAXIMIZE_CHANGE_EVENT,
  NAVIGATE_EVENT,
  PAGE_STATE_EVENT,
  PANEL_CHANGE_EVENT,
  RELOAD_EVENT,
  RESET_DATA_EVENT,
  REVEAL_TARGET_EVENT,
  SELECT_CHANGE_EVENT,
  SELECTION_ACTION_EVENT,
  SELECTION_CLEAR_EVENT,
  SIDEBAR_FOLD_EVENT,
  SYNC_REQUEST_EVENT,
  TAB_CHANGE_EVENT,
  TABLE_SELECT_EVENT,
  TAG_FILTER_CHANGE_EVENT,
  TEXT_SUBMIT_CHANGE_EVENT,
  THREAD_COMMENT_ADD_EVENT,
  THREAD_COMMENT_DELETE_EVENT,
  VIDEO_TIMEUPDATE_EVENT,
} from '../core/events';
import type { PageContentState } from '../core/page/element';
import type { PanelChangeDetail } from '../core/panel/owner-controller';
import type { ViewSnapshot } from '../core/shell/contracts';
import type { RevealTargetDetail } from '../core/shell/reveal';
import type { SyncRequestDetail } from '../core/sync/protocol';
import type { Navigation, ValidationIssue } from '../core/types';
import type { ViewState } from '../lib/layout/viewport';

declare global {
  interface HTMLElementEventMap {
    [ACTION_EVENT]: CustomEvent<{ readonly id: string; readonly screen: string }>;
    [BOARD_RENDERED_EVENT]: Event;
    [BROWSER_NAVIGATE_EVENT]: CustomEvent<{ readonly url: string }>;
    [CANVAS_CHANGE_EVENT]: CustomEvent<{ readonly view: ViewState }>;
    [CANVAS_DISMISS_EVENT]: CustomEvent<null>;
    [CHANGE_EVENT]: CustomEvent<ViewSnapshot<unknown>>;
    [COMBOBOX_CHANGE_EVENT]: CustomEvent<{ readonly value: string | readonly string[] }>;
    [COMMENT_REQUEST_EVENT]: CustomEvent<{ readonly target: string }>;
    [COMMENT_SUBMIT_EVENT]: CustomEvent<{ readonly target: string; readonly body: string; readonly quote?: string }>;
    [COMMENT_TARGETS_CHANGE_EVENT]: CustomEvent<null>;
    [COMMIT_EVENT]: CustomEvent<{ readonly value: string }>;
    [DIAGRAM_SELECT_EVENT]: CustomEvent<{ readonly selection: unknown }>;
    [DIAGRAM_VIEW_EVENT]: CustomEvent<{ readonly view: ViewState }>;
    [DIALOG_CLOSE_EVENT]: CustomEvent<DialogCloseDetail>;
    [ELEMENT_ACTION_EVENT]: CustomEvent<{
      readonly type: string;
      readonly target: string;
      readonly payload: Readonly<Record<string, unknown>>;
    }>;
    [ELEMENT_COMMENT_EXIT_EVENT]: CustomEvent<null>;
    [ELEMENT_COMMENT_STATE_EVENT]: CustomEvent<null>;
    [ERROR_EVENT]: CustomEvent<{ readonly issues: readonly ValidationIssue[] }>;
    [EXTEND_RIGHT_CLICK_RUN_EVENT]: CustomEvent<ExtendRightClickRunDetail>;
    [MATRIX_REORDER_COLUMN_EVENT]: CustomEvent<MatrixReorderColumnDetail>;
    [MATRIX_REORDER_ROW_EVENT]: CustomEvent<MatrixReorderRowDetail>;
    [MATRIX_REORDER_SUB_COLUMN_EVENT]: CustomEvent<MatrixReorderSubColumnDetail>;
    [MAXIMIZE_CHANGE_EVENT]: CustomEvent<{ readonly maximized: boolean }>;
    [NAVIGATE_EVENT]: CustomEvent<{ readonly navigation: Navigation }>;
    [PAGE_STATE_EVENT]: CustomEvent<PageContentState>;
    [PANEL_CHANGE_EVENT]: CustomEvent<PanelChangeDetail>;
    [RELOAD_EVENT]: CustomEvent<null>;
    [RESET_DATA_EVENT]: CustomEvent<null>;
    [REVEAL_TARGET_EVENT]: CustomEvent<RevealTargetDetail>;
    [SELECT_CHANGE_EVENT]: CustomEvent<{ readonly value: string }>;
    [SELECTION_ACTION_EVENT]: CustomEvent<SelectionBarActionDetail>;
    [SELECTION_CLEAR_EVENT]: CustomEvent<null>;
    [SIDEBAR_FOLD_EVENT]: CustomEvent<null>;
    [SYNC_REQUEST_EVENT]: CustomEvent<SyncRequestDetail>;
    [TAB_CHANGE_EVENT]: CustomEvent<{ readonly name: string }>;
    [TABLE_SELECT_EVENT]: CustomEvent<{ readonly id: string }>;
    [TAG_FILTER_CHANGE_EVENT]: CustomEvent<{ readonly active: readonly string[]; readonly match: TagMatch }>;
    [THREAD_COMMENT_ADD_EVENT]: CustomEvent<{ readonly body: string }>;
    [THREAD_COMMENT_DELETE_EVENT]: CustomEvent<{ readonly id: string }>;
    [VIDEO_TIMEUPDATE_EVENT]: CustomEvent<{
      readonly time: number;
      readonly scene: string | null;
      readonly sceneTime: number;
      readonly sceneDuration: number;
      readonly cue: string | null;
      readonly cueTime: number | null;
      readonly playing: boolean;
    }>;
  }

  interface DocumentEventMap {
    [LOCALE_CHANGE_EVENT]: Event;
    [TEXT_SUBMIT_CHANGE_EVENT]: Event;
  }

  interface WindowEventMap {
    [LAYOUT_CHANGE_EVENT]: CustomEvent<null>;
  }
}
