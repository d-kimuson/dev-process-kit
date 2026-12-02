/**
 * Every position the menu takes passes through these functions, so it is always
 * inside the area the shell leaves it, at the pixel: a stored dock from a wider
 * window, a drag past the edge and a keyboard move all come out the same way.
 * Orientation is never a separate setting — it is `spotOrientation(spot)`.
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

export type MenuBox = {
  readonly left: number;
  readonly top: number;
};

export type MeasuredRect = MenuSize & MenuBox;

/**
 * The header's slot is not there on every screen (a narrow one has no room for
 * it); a header spot is then drawn at `FLOATING_MENU.fallback`, and stays the
 * reader's choice for a screen that has the room.
 */
export type MenuSpot = { readonly kind: 'header' } | { readonly kind: 'edge'; readonly dock: MenuDock };

export const HEADER_SPOT: MenuSpot = { kind: 'header' };

export const FLOATING_MENU = {
  margin: 12,
  default: HEADER_SPOT,
  /** Clear of the hand-off dock. */
  fallback: { edge: 'right', offset: 12 } as MenuDock,
} as const;

const EDGES: readonly MenuEdge[] = ['top', 'right', 'bottom', 'left'];

export const orientationOf = (edge: MenuEdge): MenuOrientation =>
  edge === 'top' || edge === 'bottom' ? 'horizontal' : 'vertical';

export const spotOrientation = (spot: MenuSpot): MenuOrientation =>
  spot.kind === 'header' ? 'horizontal' : orientationOf(spot.dock.edge);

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
  return Math.round(Math.min(max, Math.max(min, offset)));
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
 * Published as `--dpk-floating-menu-clearance`: the toasts, a stage's tools and a
 * panel's close button step aside by it instead of sitting under the menu. Only
 * a right dock takes any; the other edges and the header leave the top-right
 * corner free.
 */
export const menuClearanceOf = (spot: MenuSpot, width: number): number =>
  spot.kind === 'edge' && spot.dock.edge === 'right' && width > 0 ? width + FLOATING_MENU.margin : 0;

/**
 * The menu is a run of square buttons, so its long side says which way it lay,
 * even in the render that turns it before it is drawn the new way.
 */
export const menuRowWidth = (size: MenuSize): number => Math.max(size.width, size.height);

export type MenuSlotDrop = 'none' | 'offered' | 'targeted';

/**
 * Carrying the menu changes only how the slot looks, never its width, so the
 * header does not shift under the drag.
 */
export type MenuSlot =
  | {
      readonly kind: 'room';
      readonly drop: MenuSlotDrop;
      readonly width: number | null;
    }
  | { readonly kind: 'return'; readonly drop: MenuSlotDrop };

export const menuSlotOf = (spot: MenuSpot, drop: MenuSpot | null, width: number | null): MenuSlot => {
  const target: MenuSlotDrop = drop === null ? 'none' : drop.kind === 'header' ? 'targeted' : 'offered';
  return spot.kind === 'header' ? { kind: 'room', drop: target, width } : { kind: 'return', drop: target };
};

const restingDock = (spot: MenuSpot): MenuDock => (spot.kind === 'edge' ? spot.dock : FLOATING_MENU.fallback);

export const restingMenuBox = (spot: MenuSpot, slot: MenuBox | null, size: MenuSize, area: MenuArea): MenuBox =>
  spot.kind === 'header' && slot !== null
    ? { left: slot.left, top: slot.top }
    : dockedMenuBox(restingDock(spot), size, area);

export const restingMenuInsets = (spot: MenuSpot, slot: MenuBox | null, area: MenuArea): readonly MenuInset[] =>
  spot.kind === 'header' && slot !== null
    ? [
        { side: 'left', value: slot.left },
        { side: 'top', value: slot.top },
      ]
    : dockedMenuInsets(restingDock(spot), area);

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
  /** `null` for the header. */
  readonly ghost: MenuGhost | null;
  readonly slot: MenuSlot;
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

export const droppedMenuSpot = (box: MenuBox, size: MenuSize, area: MenuArea, header: boolean): MenuSpot =>
  header && box.top < area.top ? HEADER_SPOT : { kind: 'edge', dock: dockedMenuAt(box, size, area) };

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

/**
 * `null` for a key the grip does not use here.
 */
export const keyedMenuSpot = (
  spot: MenuSpot,
  key: MenuKey,
  size: MenuSize,
  area: MenuArea,
  header: boolean,
): MenuSpot | null => {
  if (spot.kind === 'header') {
    const edge = EDGE_OF_KEY[key.key];
    if (edge === undefined || edge === 'top') return null;
    return { kind: 'edge', dock: clampMenuDock({ edge, offset: FLOATING_MENU.margin }, size, area) };
  }
  if (header && key.key === 'ArrowUp' && spot.dock.edge === 'top') return HEADER_SPOT;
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
 * A bare dock is read as an edge spot.
 */
export const parseMenuSpot = (value: unknown): MenuSpot | null => {
  if (typeof value !== 'object' || value === null) return null;
  const { kind, dock: stored } = value as { kind?: unknown; dock?: unknown };
  if (kind === 'header') return HEADER_SPOT;
  const dock = parseMenuDock(kind === 'edge' ? stored : value);
  return dock === null ? null : { kind: 'edge', dock };
};
