import { clamp } from 'es-toolkit/math';

/**
 * Every width the reader sets passes through these functions, so it is always a
 * whole number of pixels within the bounds.
 */
export const SIDEBAR_WIDTH = {
  min: 180,
  max: 560,
  step: 16,
  largeStep: 64,
} as const;

export type SidebarSide = 'left' | 'right';

/**
 * On a phone-width screen: `'drawer'` (the default, for a collapsible sidebar)
 * slides it over the main column, `'stack'` puts it under the main column at full
 * width and the two scroll as one page, `'keep'` leaves it beside (a narrow icon
 * rail).
 */
export type SidebarNarrow = 'drawer' | 'stack' | 'keep';

export type SidebarLayout = {
  readonly side: SidebarSide;
  /** The width a double-click restores. */
  readonly defaultWidth: number;
  /**
   * Defaults to `true`; a template with its own fold control sets `false`.
   */
  readonly collapsible?: boolean;
  /** Defaults to `true`. */
  readonly resizable?: boolean;
  readonly narrow?: SidebarNarrow;
};

export const DEFAULT_SIDEBAR_LAYOUT: SidebarLayout = { side: 'left', defaultWidth: 260 };

export type SidebarBounds = { readonly min: number; readonly max: number };

const roundedWidth = (width: number, bounds: SidebarBounds): number => Math.round(clamp(width, bounds.min, bounds.max));

export const parseSidebarWidth = (value: unknown, bounds: SidebarBounds = SIDEBAR_WIDTH): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? roundedWidth(value, bounds) : null;

const growth = (side: SidebarSide, dx: number): number => (side === 'left' ? dx : -dx);

export type SidebarDrag = {
  readonly side: SidebarSide;
  readonly startX: number;
  readonly startWidth: number;
};

export const draggedSidebarWidth = (
  drag: SidebarDrag,
  clientX: number,
  bounds: SidebarBounds = SIDEBAR_WIDTH,
): number => roundedWidth(drag.startWidth + growth(drag.side, clientX - drag.startX), bounds);

export type SidebarKey = {
  readonly key: string;
  readonly shiftKey: boolean;
};

/**
 * `null` when the key does not resize.
 */
export const keyedSidebarWidth = (
  width: number,
  side: SidebarSide,
  { key, shiftKey }: SidebarKey,
  bounds: SidebarBounds = SIDEBAR_WIDTH,
): number | null => {
  const step = shiftKey ? SIDEBAR_WIDTH.largeStep : SIDEBAR_WIDTH.step;
  switch (key) {
    case 'ArrowLeft':
      return roundedWidth(width + growth(side, -step), bounds);
    case 'ArrowRight':
      return roundedWidth(width + growth(side, step), bounds);
    case 'Home':
      return bounds.min;
    case 'End':
      return bounds.max;
    default:
      return null;
  }
};

export const parseSidebarCollapsed = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);

export type SidebarToggle = {
  readonly action: 'collapse' | 'expand';
  readonly points: SidebarSide;
};

/**
 * The fold button's geometry once its side is folded: a square floating `inset`
 * from the main column's edge. The styles draw it from these numbers.
 */
export const FOLD_BUTTON = { inset: 10, size: 32 } as const;

/**
 * Published to the column as `--dpk-fold-clearance-<side>`, so a template's own
 * first row clears the folded side's button instead of sitting under it.
 */
export const foldClearance = (folded: boolean): number => (folded ? FOLD_BUTTON.inset + FOLD_BUTTON.size : 0);

const opposite = (side: SidebarSide): SidebarSide => (side === 'left' ? 'right' : 'left');

export const sidebarToggle = (side: SidebarSide, collapsed: boolean): SidebarToggle =>
  collapsed ? { action: 'expand', points: opposite(side) } : { action: 'collapse', points: side };

export type SidebarPane = {
  readonly width: number;
  readonly resizable: boolean;
  readonly collapsible: boolean;
  readonly narrow: SidebarNarrow;
  /** Where the reader's width and fold are kept; `null` keeps them to the page load. */
  readonly persistKey: string | null;
};

export const DEFAULT_SIDEBAR_PANE: SidebarPane = {
  width: DEFAULT_SIDEBAR_LAYOUT.defaultWidth,
  resizable: true,
  collapsible: true,
  narrow: 'drawer',
  persistKey: null,
};

export type SidebarArrangement = 'beside' | 'drawer' | 'stack';

export const sidebarArrangement = (pane: SidebarPane, narrowScreen: boolean): SidebarArrangement => {
  if (!narrowScreen || pane.narrow === 'keep') return 'beside';
  if (pane.narrow === 'stack') return 'stack';
  return pane.collapsible ? 'drawer' : 'beside';
};
