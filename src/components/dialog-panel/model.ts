import { clamp } from 'es-toolkit/math';

/** 24 and 40 are the margins `fit()` fits against in `boards/base/viewport.ts` (`(width - 24)`, `(height - 40)`): the two must not drift. */
export const naturalCanvasHeight = (
  canvasWidth: number,
  content: { readonly width: number; readonly height: number } | null,
  minScale: number,
): number => {
  if (content === null || content.width <= 0 || content.height <= 0) return 160;
  const scale = clamp((canvasWidth - 24) / content.width, minScale, 1);
  return Math.ceil(content.height * scale + 40);
};

export type StaticCanvasSample = { readonly width: number; readonly height: number };

export type StaticCanvasState = {
  readonly samples: readonly StaticCanvasSample[];
  readonly settled: { readonly widths: readonly [number, number]; readonly height: number } | null;
};

export const EMPTY_STATIC_CANVAS: StaticCanvasState = { samples: [], settled: null };

export type StaticCanvasResolution = { readonly state: StaticCanvasState; readonly height: number };

/**
 * Ends the width/height loop a classic scrollbar causes: when the new width is the one from two syncs ago, keep the larger height of the pair.
 */
export const resolveStaticCanvasSize = (
  state: StaticCanvasState,
  width: number,
  height: number,
): StaticCanvasResolution => {
  const settled = state.settled;
  if (settled !== null) {
    if (width === settled.widths[0] || width === settled.widths[1]) {
      return { state, height: settled.height };
    }
    return { state: { samples: [...state.samples, { width, height }].slice(-2), settled: null }, height };
  }
  const twoAgo = state.samples[state.samples.length - 2];
  if (twoAgo !== undefined && width === twoAgo.width) {
    const previous = state.samples[state.samples.length - 1];
    if (previous === undefined) return { state, height };
    const stable = Math.max(height, previous.height);
    return {
      state: { samples: state.samples, settled: { widths: [twoAgo.width, previous.width], height: stable } },
      height: stable,
    };
  }
  return { state: { samples: [...state.samples, { width, height }].slice(-2), settled: null }, height };
};

export type ScrollBox = {
  readonly overflowX: string;
  readonly scrollLeft: number;
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly overflowY: string;
  readonly scrollTop: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
};

/**
 * Whether a wheel turn of `(deltaX, deltaY)` scrolls something inside the
 * panel. While the panel covers the viewport nothing behind it is visible,
 * so a turn that scrolls nothing inside must not scroll the page either —
 * in either axis: a sideways turn at a box's left or right edge must not
 * chain into the browser's swipe back/forward navigation.
 */
export const scrollsInside = (path: readonly ScrollBox[], deltaX: number, deltaY: number): boolean =>
  path.some((box) => {
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      if (box.overflowX !== 'auto' && box.overflowX !== 'scroll') return false;
      if (box.scrollWidth <= box.clientWidth) return false;
      return deltaX > 0 ? box.scrollLeft + box.clientWidth < box.scrollWidth - 1 : deltaX < 0 && box.scrollLeft > 0;
    }
    if (box.overflowY !== 'auto' && box.overflowY !== 'scroll') return false;
    if (box.scrollHeight <= box.clientHeight) return false;
    return deltaY > 0 ? box.scrollTop + box.clientHeight < box.scrollHeight - 1 : deltaY < 0 && box.scrollTop > 0;
  });

export const PANEL_MIN_HEIGHT = 160;

export const draggedPanelHeight = (start: number, delta: number, min = PANEL_MIN_HEIGHT): number =>
  Math.max(min, Math.round(start + delta));

export const keyedPanelHeight = (
  current: number,
  key: string,
  shift: boolean,
  min = PANEL_MIN_HEIGHT,
): number | null => {
  const step = shift ? 96 : 24;
  if (key === 'ArrowDown') return draggedPanelHeight(current, step, min);
  if (key === 'ArrowUp') return draggedPanelHeight(current, -step, min);
  return null;
};
