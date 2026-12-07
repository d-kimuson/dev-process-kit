/**
 * Every `dpk-*` event name the kit dispatches or listens for, in one place.
 * `src/@types/events.d.ts` maps each name to its `detail` in the DOM's event
 * maps, so a listener added with one of these constants receives a typed
 * event. The names and details `docs/` lists are public: never rename them.
 */

/** A prototype's screen action ran: `{ id, screen }`. */
export const ACTION_EVENT = 'dpk-action';
/** A board that is a page's content finished rendering (an `Event`, no detail). */
export const BOARD_RENDERED_EVENT = 'dpk-board-rendered';
/** The browser component's address changed: `{ url }`. */
export const BROWSER_NAVIGATE_EVENT = 'dpk-browser-navigate';
/** A dialog panel's canvas moved, scrolled or zoomed: `{ view }`. */
export const CANVAS_CHANGE_EVENT = 'dpk-canvas-change';
/** A press on a dialog panel's canvas background, or Escape. Cancelable. */
export const CANVAS_DISMISS_EVENT = 'dpk-canvas-dismiss';
/** The draft or the derived state changed: the content's snapshot. */
export const CHANGE_EVENT = 'dpk-change';
/** The combobox's value changed: `{ value }`. */
export const COMBOBOX_CHANGE_EVENT = 'dpk-combobox-change';
/** A component asks the enclosing content to open its composer: `{ target }`. */
export const COMMENT_REQUEST_EVENT = 'dpk-comment-request';
/** A component's composer submits a comment: `{ target, body, quote? }`. Cancelable. */
export const COMMENT_SUBMIT_EVENT = 'dpk-comment-submit';
/** A component's comment targets, or their labels, changed. */
export const COMMENT_TARGETS_CHANGE_EVENT = 'dpk-comment-targets-change';
/** An inline edit committed a changed value: `{ value }`. */
export const COMMIT_EVENT = 'dpk-commit';
/** A diagram's selection changed: `{ selection }`. */
export const DIAGRAM_SELECT_EVENT = 'dpk-diagram-select';
/** A board's canvas moved: `{ view }`. */
export const DIAGRAM_VIEW_EVENT = 'dpk-diagram-view';
/** Fired on the `<dialog>` itself, bubbling and composed, whenever it closes. */
export const DIALOG_CLOSE_EVENT = 'dpk-dialog-close';
/** A component's edit, recorded in the enclosing content's draft: `{ type, target, payload }`. Cancelable. */
export const ELEMENT_ACTION_EVENT = 'dpk-element-action';
/** Asks the overlay to close: the reader pressed Escape while it was picking. */
export const ELEMENT_COMMENT_EXIT_EVENT = 'dpk-element-comment-exit';
/**
 * Fired by a surface that ends the mode itself (Escape, or its own toggle), so
 * the rail's toggle follows: a prototype page inside an app keeps its own UI
 * comment mode, and both toggles drive that one mode.
 */
export const ELEMENT_COMMENT_STATE_EVENT = 'dpk-element-comment-state';
/** A dispatch was rejected: `{ issues }`. */
export const ERROR_EVENT = 'dpk-error';
/** The default event a right-click menu item runs: `{ id, group, item, target, element, authored }`. */
export const EXTEND_RIGHT_CLICK_RUN_EVENT = 'dpk-extend-right-click-run';
/** Dispatched on `window` after a reader moves a node, so other instances can react. */
export const LAYOUT_CHANGE_EVENT = 'dpk-layout-change';
/** Fired on `document` when a template's reader switches its language, so every element renders its text again from its closest `lang`. */
export const LOCALE_CHANGE_EVENT = 'dpk-locale-change';
/** A matrix column was dragged: `{ columnId, after }`. */
export const MATRIX_REORDER_COLUMN_EVENT = 'dpk-matrix-reorder-column';
/** A matrix row was dragged: `{ rowId, after }`. */
export const MATRIX_REORDER_ROW_EVENT = 'dpk-matrix-reorder-row';
/** A matrix sub-column was dragged: `{ columnId, subColumnId, after }`. */
export const MATRIX_REORDER_SUB_COLUMN_EVENT = 'dpk-matrix-reorder-sub-column';
/** A dialog panel was maximized or restored: `{ maximized }`. */
export const MAXIMIZE_CHANGE_EVENT = 'dpk-maximize-change';
/** The navigation changed: `{ navigation }`. */
export const NAVIGATE_EVENT = 'dpk-navigate';
/** A page's content became ready, empty or unavailable. */
export const PAGE_STATE_EVENT = 'dpk-page-state';
/** Fired on the owner with `{ open, section }` when the panel opens, closes or changes section. */
export const PANEL_CHANGE_EVENT = 'dpk-panel-change';
/** Asks the enclosing prototype screen to render again (no detail). */
export const RELOAD_EVENT = 'dpk-reload';
/** Fired after the reader resets a prototype app's browser storage (no detail). */
export const RESET_DATA_EVENT = 'dpk-reset-data';
/**
 * The event a component that keeps a target out of sight (`hidden`, a tab that
 * only renders its own panel) listens for: it shows the part that holds the
 * target, so the reveal can go on. Bubbling and composed — the target may sit
 * inside a nested component's shadow root — and cancelable: `preventDefault()`
 * says the part is on its way, and the reveal waits for it.
 */
export const REVEAL_TARGET_EVENT = 'dpk-reveal-target';
/** The select's value changed: `{ value }`. */
export const SELECT_CHANGE_EVENT = 'dpk-select-change';
/** A selection bar's action was pressed: `{ action, value, entered, rect }`. */
export const SELECTION_ACTION_EVENT = 'dpk-selection-action';
/** A selection bar's clear button or Escape was pressed. */
export const SELECTION_CLEAR_EVENT = 'dpk-selection-clear';
/** The sidebar layout folded or unfolded. */
export const SIDEBAR_FOLD_EVENT = 'dpk-sidebar-fold';
/** A content asks the page's sync server for its shared draft. */
export const SYNC_REQUEST_EVENT = 'dpk-sync-request';
/** The tabs' selected tab changed: `{ name }`. */
export const TAB_CHANGE_EVENT = 'dpk-tab-change';
/** A table row was selected: `{ id }`. */
export const TABLE_SELECT_EVENT = 'dpk-table-select';
/** The tag filter's pick or match mode changed: `{ active, match }`. */
export const TAG_FILTER_CHANGE_EVENT = 'dpk-tag-filter-change';
/** Fired on `document` when the page's choice changes, so a field showing the key renders again. */
export const TEXT_SUBMIT_CHANGE_EVENT = 'dpk-text-submit-change';
/** A comment thread's reader submitted a comment: `{ body }`. Cancelable. */
export const THREAD_COMMENT_ADD_EVENT = 'dpk-thread-comment-add';
/** A comment thread's reader asked to delete a comment: `{ id }`. Cancelable. */
export const THREAD_COMMENT_DELETE_EVENT = 'dpk-thread-comment-delete';
/** A video's time moved: each frame while playing, and on every seek. */
export const VIDEO_TIMEUPDATE_EVENT = 'dpk-video-timeupdate';
