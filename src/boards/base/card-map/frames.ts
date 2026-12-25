/**
 * Boundary frames of a board whose cards the author places by hand: each frame
 * pads its members and gives way to what stands next to it. Pure.
 */

/** A card that may belong to a boundary, where the author put it. */
export type FramedCard = {
  readonly boundary: string | null;
  readonly position?: { readonly x: number; readonly y: number } | null;
  readonly width: number;
  readonly height: number;
};

export type FrameBox<B> = {
  readonly boundary: B;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

const BOUNDARY_PADDING = 28;

type Bounds = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };
type Padding = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };

const FULL_PADDING: Padding = {
  left: BOUNDARY_PADDING,
  top: BOUNDARY_PADDING * 1.6,
  right: BOUNDARY_PADDING,
  bottom: BOUNDARY_PADDING,
};
const NO_PADDING: Padding = { left: 0, top: 0, right: 0, bottom: 0 };
const BOUNDARY_GUTTER = 12;

const boundsOf = (services: readonly FramedCard[]): Bounds => ({
  left: Math.min(...services.map((service) => service.position?.x ?? 0)),
  top: Math.min(...services.map((service) => service.position?.y ?? 0)),
  right: Math.max(...services.map((service) => (service.position?.x ?? 0) + service.width)),
  bottom: Math.max(...services.map((service) => (service.position?.y ?? 0) + service.height)),
});

/**
 * The padding `own` may keep without reaching `other`. Where the padded
 * rectangles would meet, the free gap is shared in proportion to what each side
 * asked for. Bounds that already interleave cannot be separated and are left alone.
 */
const paddingBeside = (own: Bounds, mine: Padding, other: Bounds, theirs: Padding): Padding => {
  const meetsX = own.left - mine.left < other.right + theirs.right && other.left - theirs.left < own.right + mine.right;
  const meetsY = own.top - mine.top < other.bottom + theirs.bottom && other.top - theirs.top < own.bottom + mine.bottom;
  if (!meetsX || !meetsY) return mine;
  const gapX = Math.max(other.left - own.right, own.left - other.right);
  const gapY = Math.max(other.top - own.bottom, own.top - other.bottom);
  if (gapX < 0 && gapY < 0) return mine;
  const share = (asked: number, opposite: number, gap: number): number =>
    asked === 0 ? 0 : (Math.max(0, gap - BOUNDARY_GUTTER) * asked) / (asked + opposite);
  if (gapX >= gapY) {
    return other.left >= own.right
      ? { ...mine, right: Math.min(mine.right, share(mine.right, theirs.left, gapX)) }
      : { ...mine, left: Math.min(mine.left, share(mine.left, theirs.right, gapX)) };
  }
  return other.top >= own.bottom
    ? { ...mine, bottom: Math.min(mine.bottom, share(mine.bottom, theirs.top, gapY)) }
    : { ...mine, top: Math.min(mine.top, share(mine.top, theirs.bottom, gapY)) };
};

/**
 * The rectangle around a boundary's services, padded for its label and giving
 * way wherever the padding would run into another boundary or a service outside it.
 */
export const boundaryBoxes = <B extends { readonly id: string }>(
  services: readonly FramedCard[],
  boundaries: readonly B[],
): readonly FrameBox<B>[] => {
  const groups = boundaries.flatMap((boundary) => {
    const members = services.filter((service) => service.boundary === boundary.id);
    return members.length === 0 ? [] : [{ boundary, bounds: boundsOf(members) }];
  });
  // Every constraint is decided from the full paddings, so each pair splits its
  // gap the same way from both sides and the result does not depend on order.
  const obstacles = [
    ...groups.map((group) => ({ id: group.boundary.id, bounds: group.bounds, padding: FULL_PADDING })),
    ...services
      .filter((service) => service.boundary === null || !groups.some((group) => group.boundary.id === service.boundary))
      .map((service) => ({ id: null, bounds: boundsOf([service]), padding: NO_PADDING })),
  ];
  return groups.map(({ boundary, bounds }) => {
    const padding = obstacles
      .filter((obstacle) => obstacle.id !== boundary.id)
      .map((obstacle) => paddingBeside(bounds, FULL_PADDING, obstacle.bounds, obstacle.padding))
      .reduce(
        (kept, next) => ({
          left: Math.min(kept.left, next.left),
          top: Math.min(kept.top, next.top),
          right: Math.min(kept.right, next.right),
          bottom: Math.min(kept.bottom, next.bottom),
        }),
        FULL_PADDING,
      );
    const x = bounds.left - padding.left;
    const y = bounds.top - padding.top;
    return {
      boundary,
      x,
      y,
      width: bounds.right + padding.right - x,
      height: bounds.bottom + padding.bottom - y,
    };
  });
};
