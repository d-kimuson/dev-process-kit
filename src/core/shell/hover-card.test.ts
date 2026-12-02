import { describe, expect, it } from 'vitest';

import { hoverCardBox, hoverCardShift, type HoverCardBox } from './hover-card';

const box = (left: number, top: number, width: number, height: number): HoverCardBox => ({ left, top, width, height });

const WINDOW = box(0, 0, 1440, 900);

describe('hoverCardShift', () => {
  it('leaves a card that already fits where the CSS put it', () => {
    expect(hoverCardShift(box(1030, 57, 74, 34), WINDOW)).toEqual({ x: 0, y: 0 });
  });

  it('pulls a card back in when its edge leaves the window', () => {
    // The card a right-docked menu drew on the page's side of itself before the
    // flip: its left edge past the right edge of the window.
    expect(hoverCardShift(box(1429, 57, 74, 34), WINDOW)).toEqual({ x: -71, y: 0 });
    // A row's first button: the card would hang off the left.
    expect(hoverCardShift(box(-83, 60, 127, 34), WINDOW)).toEqual({ x: 91, y: 0 });
  });

  it('keeps the start inside when the card is wider than the room it has', () => {
    expect(hoverCardShift(box(0, 0, 1000, 34), box(0, 0, 390, 844))).toEqual({ x: 8, y: 8 });
  });

  it('moves a card at the bottom edge up, and one at the top down', () => {
    expect(hoverCardShift(box(100, 880, 74, 34), WINDOW)).toEqual({ x: 0, y: -22 });
    expect(hoverCardShift(box(100, -4, 74, 34), WINDOW)).toEqual({ x: 0, y: 12 });
  });
});

describe('hoverCardBox', () => {
  const button = box(1389, 57, 32, 32);

  it('reads a card the CSS put on the page side of the button', () => {
    expect(hoverCardBox(button, box(0, 0, 74, 34), { left: null, right: 40, top: 0, bottom: null })).toEqual(
      box(1307, 57, 74, 34),
    );
  });

  it('reads a card below the button, or above it', () => {
    expect(hoverCardBox(button, box(0, 0, 74, 34), { left: 0, right: null, top: 40, bottom: null })).toEqual(
      box(1389, 97, 74, 34),
    );
    expect(hoverCardBox(button, box(0, 0, 74, 34), { left: null, right: 0, top: null, bottom: 40 })).toEqual(
      box(1347, 15, 74, 34),
    );
  });
});
