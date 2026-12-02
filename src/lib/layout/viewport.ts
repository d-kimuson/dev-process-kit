import { clamp } from 'es-toolkit/math';

export type ViewState = { readonly x: number; readonly y: number; readonly scale: number };

export type ViewportBounds = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type ViewportBox = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

export const MIN_SCALE = 0.08;
export const MAX_SCALE = 1.8;

export const expandedBounds = (boxes: readonly ViewportBox[]): ViewportBounds => {
  if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const width = Math.max(...boxes.map((box) => box.x + box.width)) - x;
  const height = Math.max(...boxes.map((box) => box.y + box.height)) - y;
  return { x: x - width * 0.1, y: y - height * 0.1, width: width * 1.2, height: height * 1.2 };
};

/** The content's own start inside a box grown by `expandedBounds` (that 10% margin). */
export const contentStart = (start: number, size: number): number => start + size / 12;

export type ViewportPoint = { readonly x: number; readonly y: number };

/**
 * The world point a diagram opens on at 100%: the content's top, and the left of
 * whatever stands within `height` below it. The content box's own corner would
 * show empty space when an outlier sits far down the left.
 */
export const openingCorner = (boxes: readonly ViewportBox[], height: number): ViewportPoint | null => {
  if (boxes.length === 0) return null;
  const y = Math.min(...boxes.map((box) => box.y));
  const reached = boxes.filter((box) => box.y < y + height);
  return { x: Math.min(...reached.map((box) => box.x)), y };
};

/** Gap in px between the canvas edge and content opened at, or pinned to, its start. */
export const START_MARGIN = 16;

/**
 * Pan slack as a fraction of the *viewport*, not of the content: a slack derived
 * from the content's size shrinks to nothing as the reader zooms out.
 */
export const PAN_SLACK_FRACTION = 0.8;

/**
 * `start` pins content that fits to the top-left corner (content read from
 * there, like a board); `center` centers it.
 */
export type ViewportAlign = 'center' | 'start';

/** Where an axis that fits the canvas (`size * scale <= viewport`) rests, before any pan slack. */
export const restOffset = (
  align: ViewportAlign,
  start: number,
  size: number,
  scale: number,
  viewport: number,
): number =>
  align === 'start' ? START_MARGIN - contentStart(start, size) * scale : (viewport - size * scale) / 2 - start * scale;

export const constrainView = (
  candidate: ViewState,
  area: ViewportBounds,
  width: number,
  height: number,
  align: ViewportAlign = 'center',
): ViewState => {
  if (area.width === 0 || area.height === 0) return { ...candidate, x: 0, y: 0 };
  const axis = (offset: number, start: number, size: number, viewport: number): number => {
    const scaled = size * candidate.scale;
    const slack = viewport * PAN_SLACK_FRACTION;
    if (scaled <= viewport) {
      const rest = restOffset(align, start, size, candidate.scale, viewport);
      return clamp(offset, rest - slack, rest + slack);
    }
    return clamp(offset, viewport - (start + size) * candidate.scale - slack, -start * candidate.scale + slack);
  };
  return {
    ...candidate,
    x: axis(candidate.x, area.x, area.width, width),
    y: axis(candidate.y, area.y, area.height, height),
  };
};

/**
 * `null` hands the scroll to the page: a vertical one over content that fits
 * vertically (read off the content box, not inferred from the view failing to
 * move — pan slack would hide that), or one already at its edge. A horizontal
 * scroll always stays in the diagram, so it never becomes history navigation.
 */
export const wheelPan = (
  view: ViewState,
  area: ViewportBounds,
  width: number,
  height: number,
  deltaX: number,
  deltaY: number,
  align: ViewportAlign = 'center',
): ViewState | null => {
  const vertical = Math.abs(deltaY) > Math.abs(deltaX);
  if (vertical && area.height * view.scale <= height) return null;
  const next = constrainView({ ...view, x: view.x - deltaX, y: view.y - deltaY }, area, width, height, align);
  return vertical && next.y === view.y ? null : next;
};

/**
 * The factor one ctrl/meta wheel event applies; a trackpad pinch arrives this
 * way. `deltaY` is taken as pixels, unscaled by the wheel `unit`: ctrl-wheel
 * always reports DOM_DELTA_PIXEL, and scaling it by a pixel-sized unit swings.
 */
export const pinchZoomFactor = (deltaY: number): number => Math.exp(-deltaY * 0.01);
