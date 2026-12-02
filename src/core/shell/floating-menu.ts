import { clamp } from 'es-toolkit/math';

/**
 * Where the floating menu sits, and which way it lies.
 *
 * The menu opens at the top of the right edge and the reader drags it anywhere
 * on the screen; on release it snaps to the nearest edge, and its orientation
 * follows that edge: a menu on the top or bottom edge is one row, on the left
 * or right edge one column. Orientation is therefore never a separate setting
 * — it is `spotOrientation(spot)`.
 *
 * Every position the menu takes passes through these functions, so it is
 * always inside the area the shell leaves it (the viewport) with a margin, at
 * the pixel: a stored dock from a wider window, a drag past the edge, and a
 * keyboard move all come out the same way.
 */

export type MenuEdge = 'top' | 'right' | 'bottom' | 'left';

export type MenuOrientation = 'horizontal' | 'vertical';

/**
 * How far the menu's start is from its edge's start (along the top/bottom edge
 * the left inset, along the left/right edge the top inset), margin included.
 */
export type MenuDock = {
  readonly edge: MenuEdge;
  readonly offset: number;
};

export type MenuSize = {
  readonly width: number;
  readonly height: number;
};

export type MenuArea = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

/**
 * The room the menu has on a screen: the viewport, less what an open side panel
 * keeps at the right. The menu then rests along that panel's left edge, in the
 * gutter the main column keeps for it, rather than over the panel.
 */
export const menuAreaOf = (viewport: MenuArea, sidePanelRoom: number): MenuArea => ({
  ...viewport,
  width: Math.max(0, viewport.width - Math.max(0, sidePanelRoom)),
});

export type MenuBox = {
  readonly left: number;
  readonly top: number;
};

export type MeasuredRect = MenuSize & MenuBox;

/**
 * Where the menu is: docked to an edge of the screen. The kind carries the
 * stored format, so a spot written by this version reads back unchanged.
 */
export type MenuSpot = { readonly kind: 'edge'; readonly dock: MenuDock };

/** The gap the menu keeps from the edges of its area, at its dock and at both ends. */
const MARGIN = 12;

export const FLOATING_MENU = {
  margin: MARGIN,
  /** Where the menu opens: the top of the right edge, clear of the page's own corner. */
  default: { kind: 'edge', dock: { edge: 'right', offset: MARGIN } } as MenuSpot,
} as const;

const EDGES: readonly MenuEdge[] = ['top', 'right', 'bottom', 'left'];

export const orientationOf = (edge: MenuEdge): MenuOrientation =>
  edge === 'top' || edge === 'bottom' ? 'horizontal' : 'vertical';

/** The menu lies along the edge it is docked to. */
export const spotOrientation = (spot: MenuSpot): MenuOrientation => orientationOf(spot.dock.edge);

/**
 * It is close enough to draw where a drag would put it, before the menu gets
 * there.
 */
export const menuSizeAs = (orientation: MenuOrientation, size: MenuSize, measured: MenuOrientation): MenuSize =>
  orientation === measured ? size : { width: size.height, height: size.width };

const extentOf = (edge: MenuEdge, size: MenuSize, area: MenuArea): { available: number; own: number } =>
  orientationOf(edge) === 'horizontal'
    ? { available: area.width, own: size.width }
    : { available: area.height, own: size.height };

/**
 * An area too small for the menu and both margins keeps the start margin, so the
 * menu still hangs from the edge rather than from the far side.
 */
export const clampMenuOffset = (edge: MenuEdge, offset: number, size: MenuSize, area: MenuArea): number => {
  const { available, own } = extentOf(edge, size, area);
  const min = FLOATING_MENU.margin;
  const max = Math.max(min, available - own - FLOATING_MENU.margin);
  return Math.round(clamp(offset, min, max));
};

export const clampMenuDock = (dock: MenuDock, size: MenuSize, area: MenuArea): MenuDock => ({
  edge: dock.edge,
  offset: clampMenuOffset(dock.edge, dock.offset, size, area),
});

export const dockedMenuBox = (dock: MenuDock, size: MenuSize, area: MenuArea): MenuBox => {
  const { margin } = FLOATING_MENU;
  switch (dock.edge) {
    case 'top':
      return { left: area.left + dock.offset, top: area.top + margin };
    case 'bottom':
      return { left: area.left + dock.offset, top: area.top + area.height - size.height - margin };
    case 'left':
      return { left: area.left + margin, top: area.top + dock.offset };
    case 'right':
      return { left: area.left + area.width - size.width - margin, top: area.top + dock.offset };
  }
};

/**
 * A CSS inset, placed without knowing the size of the box it places.
 */
export type MenuInset = {
  readonly side: MenuEdge;
  readonly value: number;
};

/**
 * A menu hanging from the right or the bottom edge is placed by that edge's own
 * inset, so the size it does not have yet is not needed: the first render
 * already draws it at its dock.
 */
export const dockedMenuInsets = (dock: MenuDock, area: MenuArea): readonly MenuInset[] => {
  const { margin } = FLOATING_MENU;
  switch (dock.edge) {
    case 'top':
      return [
        { side: 'top', value: area.top + margin },
        { side: 'left', value: area.left + dock.offset },
      ];
    case 'bottom':
      return [
        { side: 'bottom', value: margin },
        { side: 'left', value: area.left + dock.offset },
      ];
    case 'left':
      return [
        { side: 'left', value: area.left + margin },
        { side: 'top', value: area.top + dock.offset },
      ];
    case 'right':
      return [
        { side: 'right', value: margin },
        { side: 'top', value: area.top + dock.offset },
      ];
  }
};

/**
 * The room a menu docked at `edge` takes out of the screen's right side, as the
 * `--dpk-floating-menu-clearance` a shell publishes to its own chrome and the
 * page content: the toasts, a stage's tools and the gutter a side panel's
 * column keeps step aside by it instead of sitting under the menu. Only a right
 * dock takes any: the other edges leave the top-right corner free.
 */
export const menuClearanceOf = (spot: MenuSpot, width: number): number =>
  spot.dock.edge === 'right' && width > 0 ? width + FLOATING_MENU.margin : 0;

/** Where a menu resting at `spot` is drawn once measured: against the edge it is docked to. */
export const restingMenuBox = (spot: MenuSpot, size: MenuSize, area: MenuArea): MenuBox =>
  dockedMenuBox(spot.dock, size, area);

/** The same place before it is measured: the dock's insets. */
export const restingMenuInsets = (spot: MenuSpot, area: MenuArea): readonly MenuInset[] =>
  dockedMenuInsets(spot.dock, area);

export type MenuGhost = MenuBox & MenuSize;

/**
 * The menu as it will lie along that edge, its `measured` size turned when the
 * edge turns it.
 */
export const menuGhostOf = (dock: MenuDock, size: MenuSize, measured: MenuOrientation, area: MenuArea): MenuGhost => {
  const own = menuSizeAs(orientationOf(dock.edge), size, measured);
  return { ...dockedMenuBox(clampMenuDock(dock, own, area), own, area), ...own };
};

export type MenuPlacement = {
  readonly spot: MenuSpot;
  readonly box: MenuBox | null;
  readonly insets: readonly MenuInset[];
  readonly drop: MenuSpot | null;
  /** The box an edge drop would take, drawn as a ghost while it is carried. */
  readonly ghost: MenuGhost | null;
};

/** A sub-pixel difference between where a box is drawn and where it belongs is not a placement. */
const PLACED_TOLERANCE = 1;

export const menuPlacedAt = (drawn: MenuBox, box: MenuBox): boolean =>
  Math.abs(drawn.left - box.left) <= PLACED_TOLERANCE && Math.abs(drawn.top - box.top) <= PLACED_TOLERANCE;

const edgeGaps = (box: MenuBox, size: MenuSize, area: MenuArea): Record<MenuEdge, number> => ({
  top: box.top - area.top,
  right: area.left + area.width - (box.left + size.width),
  bottom: area.top + area.height - (box.top + size.height),
  left: box.left - area.left,
});

/**
 * Each distance is measured to the box's own side on that edge, so a wide menu
 * that has barely left the top keeps hanging from the top. A box reaching two
 * edges equally takes the first of `top`, `right`, `bottom`, `left`.
 */
export const nearestMenuEdge = (box: MenuBox, size: MenuSize, area: MenuArea): MenuEdge => {
  const gaps = edgeGaps(box, size, area);
  let nearest: MenuEdge = 'top';
  for (const edge of EDGES) if (gaps[edge] < gaps[nearest]) nearest = edge;
  return nearest;
};

export const dockedMenuAt = (box: MenuBox, size: MenuSize, area: MenuArea): MenuDock => {
  const edge = nearestMenuEdge(box, size, area);
  const offset = orientationOf(edge) === 'horizontal' ? box.left - area.left : box.top - area.top;
  return { edge, offset: clampMenuOffset(edge, offset, size, area) };
};

export type MenuDrag = {
  readonly startX: number;
  readonly startY: number;
  readonly box: MenuBox;
};

export const draggedMenuBox = (drag: MenuDrag, clientX: number, clientY: number): MenuBox => ({
  left: Math.round(drag.box.left + clientX - drag.startX),
  top: Math.round(drag.box.top + clientY - drag.startY),
});

export const droppedMenuDock = (
  drag: MenuDrag,
  clientX: number,
  clientY: number,
  size: MenuSize,
  area: MenuArea,
): MenuDock => dockedMenuAt(draggedMenuBox(drag, clientX, clientY), size, area);

/** Where a box let go lands: the edge nearest to where the reader let go. */
export const droppedMenuSpot = (box: MenuBox, size: MenuSize, area: MenuArea): MenuSpot => ({
  kind: 'edge',
  dock: dockedMenuAt(box, size, area),
});

export type MenuKey = {
  readonly key: string;
};

const EDGE_OF_KEY: Readonly<Record<string, MenuEdge | undefined>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'top',
  ArrowDown: 'bottom',
};

/**
 * `null` for a key the grip does not use.
 */
export const keyedMenuDock = (dock: MenuDock, { key }: MenuKey, size: MenuSize, area: MenuArea): MenuDock | null => {
  const edge = EDGE_OF_KEY[key];
  if (edge !== undefined) return clampMenuDock({ edge, offset: dock.offset }, size, area);
  const { available, own } = extentOf(dock.edge, size, area);
  const max = Math.max(FLOATING_MENU.margin, available - own - FLOATING_MENU.margin);
  if (key === 'Home') return { edge: dock.edge, offset: FLOATING_MENU.margin };
  if (key === 'End') return { edge: dock.edge, offset: max };
  return null;
};

/** The spot after a key press on the grip, or `null` for a key it does not use. */
export const keyedMenuSpot = (spot: MenuSpot, key: MenuKey, size: MenuSize, area: MenuArea): MenuSpot | null => {
  const dock = keyedMenuDock(spot.dock, key, size, area);
  return dock === null ? null : { kind: 'edge', dock };
};

/** The menu's measured box; `null` before it is in the document. */
export const measuredMenu = (element: Element): MeasuredRect | null => {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
};

const isMenuEdge = (value: unknown): value is MenuEdge =>
  typeof value === 'string' && EDGES.some((edge) => edge === value);

export const parseMenuDock = (value: unknown): MenuDock | null => {
  if (typeof value !== 'object' || value === null) return null;
  const { edge, offset } = value as { edge?: unknown; offset?: unknown };
  if (typeof offset !== 'number' || !Number.isFinite(offset)) return null;
  if (!isMenuEdge(edge)) return null;
  return { edge, offset: Math.round(offset) };
};

/**
 * Whether a value read back from storage is a spot this version understands. A
 * bare dock is an edge spot stored before spots carried their kind. A header
 * spot was stored by a version whose header held the menu, and this version
 * has no place for it: refusing it leaves the default to place the menu.
 */
export const parseMenuSpot = (value: unknown): MenuSpot | null => {
  if (typeof value !== 'object' || value === null) return null;
  const { kind, dock: stored } = value as { kind?: unknown; dock?: unknown };
  if (kind === 'header') return null;
  const dock = parseMenuDock(kind === 'edge' ? stored : value);
  return dock === null ? null : { kind: 'edge', dock };
};
