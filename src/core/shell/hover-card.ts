import { clamp } from 'es-toolkit/math';

/**
 * Where the shell's hover card lands when the button it names sits near an edge.
 *
 * The card is the `::after` of every `.dpk-chrome-action[data-tooltip]`, drawn by
 * the shell's own CSS: the shell may not import a component, so it cannot use
 * the `dpk-tooltip` card that keeps itself inside the window. Its own CSS can
 * put the card beside the button it names and on the page's side of an edge, but
 * not keep it inside when the button itself is close to one — the first button of
 * a menu docked along the top, say, whose card would hang off the left. So the
 * CSS places the card and this module says how far to nudge it back in; the
 * controller reads the two and writes the nudge as a translate.
 */

/** A box in viewport pixels, as `getBoundingClientRect()` and the card's own style give it. */
export type HoverCardBox = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

/**
 * The card's own offsets inside its containing block (the button), as its drawn
 * style resolves them: a length in pixels, or `null` where the style says
 * `auto` and the other side places the card.
 */
export type HoverCardOffsets = {
  readonly left: number | null;
  readonly right: number | null;
  readonly top: number | null;
  readonly bottom: number | null;
};

/** The gap the card keeps from the window's edges. */
export const HOVER_CARD_MARGIN = 8;

export type HoverCardShift = { readonly x: number; readonly y: number };

/**
 * How far `box` must move to sit inside `area` with `margin` on every side. A
 * box already inside does not move; one wider (or taller) than the room it has
 * keeps its start edge inside, since a card cut at one end still reads better
 * than one cut at both.
 */
export const hoverCardShift = (box: HoverCardBox, area: HoverCardBox, margin = HOVER_CARD_MARGIN): HoverCardShift => {
  const fit = (start: number, size: number, from: number, to: number): number => {
    const min = from + margin;
    const max = Math.max(min, to - margin - size);
    return clamp(start, min, max);
  };
  const left = fit(box.left, box.width, area.left, area.left + area.width);
  const top = fit(box.top, box.height, area.top, area.top + area.height);
  return { x: Math.round(left - box.left), y: Math.round(top - box.top) };
};

/**
 * The box the shell's own CSS draws a button's card in, from the button's box,
 * the card's size and the offsets that place it. The card hangs from the end
 * when the style names a `right` (the CSS default), else from the start.
 */
export const hoverCardBox = (button: HoverCardBox, card: HoverCardBox, offsets: HoverCardOffsets): HoverCardBox => {
  const below = offsets.top !== null;
  const fromEnd = offsets.right !== null;
  return {
    left: fromEnd ? button.left + button.width - offsets.right - card.width : button.left + (offsets.left ?? 0),
    top: below ? button.top + offsets.top : button.top + button.height - (offsets.bottom ?? 0) - card.height,
    width: card.width,
    height: card.height,
  };
};
