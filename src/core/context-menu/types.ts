import type { ActionTarget } from '../types';

export type ContextMenuItem = {
  readonly kind: 'item';
  readonly id: string;
  readonly label: string;
  readonly run: () => void;
  readonly disabled?: boolean;
  /** Renders in the destructive tone (delete, disconnect, ...). */
  readonly danger?: boolean;
};

export type ContextMenuSubmenu = {
  readonly kind: 'submenu';
  readonly id: string;
  readonly label: string;
  readonly items: readonly ContextMenuEntry[];
};

export type ContextMenuEntry = ContextMenuItem | ContextMenuSubmenu;

export type ContextMenuGroup = {
  readonly id: string;
  readonly heading?: string;
  readonly entries: readonly ContextMenuEntry[];
};

export type ContextMenuRequest = {
  readonly clientX: number;
  readonly clientY: number;
  readonly target: ActionTarget | null;
  /** Optional so a hand-built request still compiles; `null` or absent means "unknown". */
  readonly origin?: Element | null;
  /**
   * The words the reader had selected under the pointer, when the menu was
   * opened inside a selection: a comment opened from this menu carries them
   * as its quote, so the agent knows which words it is about.
   */
  readonly quote?: string | null;
};

/** Any element along the event's composed path may contribute groups for what was right-clicked; `null` contributes nothing. */
export type ContextMenuProvider = {
  getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null;
};

export type ContextMenuAction = {
  readonly run: () => void;
  /**
   * Whether running it would do anything the reader can see in the element's
   * current mode. The lookup reads it on every right-click and passes an
   * element whose action is off over.
   */
  readonly enabled: boolean;
};

/** The common group's actions that one element offers, keyed by the item each becomes. */
export type ContextMenuActions = {
  readonly resetView?: ContextMenuAction;
  /**
   * Turns what the element shows into its editable form (a page's name on its
   * row): the element that offers it knows which of its rows the click landed
   * on, so it is the innermost element on the path that carries this action.
   */
  readonly renamePage?: ContextMenuAction;
};

/** An element that offers common actions, read fresh on every right-click so it may follow the element's own mode. */
export type ContextMenuActionProvider = {
  readonly contextMenuActions: ContextMenuActions;
};
