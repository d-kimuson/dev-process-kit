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
