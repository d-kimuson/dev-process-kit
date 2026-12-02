/**
 * A menu docked at the bottom of the screen has no room below it, so the height
 * comes from whichever side has more room rather than from below alone.
 */
export const REVIEW_GAP = 16;

export type ReviewPlacementSide = 'bottom-end' | 'top-end';

export type ReviewAnchor = { readonly top: number; readonly bottom: number };

export type ReviewPlacement = {
  readonly placement: ReviewPlacementSide;
  readonly height: number;
};

const roomBelow = (viewportHeight: number, anchor: ReviewAnchor): number => viewportHeight - anchor.bottom - REVIEW_GAP;

const roomAbove = (anchor: ReviewAnchor): number => anchor.top - REVIEW_GAP;

/**
 * Both rooms are measured to the anchor's own edge, so an anchor inside the
 * screen always leaves one of them positive.
 */
export const reviewPlacementAt = (viewportHeight: number, anchor: ReviewAnchor): ReviewPlacement => {
  const below = roomBelow(viewportHeight, anchor);
  const above = roomAbove(anchor);
  const opensBelow = below >= above;
  const room = opensBelow ? below : above;
  return {
    placement: opensBelow ? 'bottom-end' : 'top-end',
    height: Math.max(0, Math.min(viewportHeight - 2 * REVIEW_GAP, room)),
  };
};
