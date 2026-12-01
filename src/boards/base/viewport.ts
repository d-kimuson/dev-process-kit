import { clamp } from 'es-toolkit/math';

/**
 * Where a diagram canvas's content sits, in either of two ways. `createViewport`
 * pans and zooms a world element that the reader moves around. `createScrollCanvas`
 * instead leaves the content where its layout put it and scrolls the canvas
 * itself, natively, as far as the content's own edges: a figure read as part
 * of the page rather than a surface explored with a pointer.
 *
 * A panned world is transformed imperatively (a Lit re-render must not fight
 * the gesture). Panning past the content — whether an axis overflows the
 * canvas or fits inside it — is allowed up to `PAN_SLACK_FRACTION` of the
 * viewport in every direction from where that axis rests, so the diagram is
 * generous to pan around but never dragged entirely out of sight. `fit` and
 * `reset` still land exactly on the resting position: the slack is room to
 * move away from it, not a new place to rest.
 */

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

/** Where the content begins inside a box grown by `expandedBounds`, along one axis. */
const contentStart = (start: number, size: number): number => start + size / 12;

export type ViewportPoint = { readonly x: number; readonly y: number };

/**
 * The world point a diagram opens on at 100%: the top of its content, and the
 * left of whatever stands within the first `height` below that. Opening on the
 * content box's own corner would show empty space when an outlier sits far down
 * the left.
 */
export const openingCorner = (boxes: readonly ViewportBox[], height: number): ViewportPoint | null => {
  if (boxes.length === 0) return null;
  const y = Math.min(...boxes.map((box) => box.y));
  const reached = boxes.filter((box) => box.y < y + height);
  return { x: Math.min(...reached.map((box) => box.x)), y };
};

/** Gap between the canvas edge and content opened at, or pinned to, its start. */
const START_MARGIN = 16;

/**
 * Extra pan slack on an overflowing axis, as a fraction of the *viewport*
 * itself rather than of the content's own size: a diagram can be dragged
 * until content this far past the canvas edge is still showing, the same
 * amount in every direction and at every zoom level (Figma/Miro-style
 * canvas panning). At the extreme this still leaves `1 - PAN_SLACK_FRACTION`
 * of the viewport covered by content, so the diagram is never dragged
 * entirely out of sight.
 *
 * Before this, the only slack came from `expandedBounds`'s 10%-of-content
 * margin (needed there for `fit`/`reset`, not as pan slack): in world units
 * it is a fixed fraction of the *content's* size, so in screen pixels it
 * shrinks to nothing as the reader zooms out, and is tiny on an axis the
 * content is short along regardless of zoom — the "hits the upper limit
 * immediately, especially upward" report, dev-process-kit#156. The axis an
 * oversized board *fits* on (e.g. vertically, for a wide-and-short diagram)
 * had no slack at all: it was pinned to its resting offset outright,
 * regardless of how far the reader dragged — the exact axis #156 reports
 * hitting a limit on first.
 */
export const PAN_SLACK_FRACTION = 0.8;

/**
 * Where content that fits in the canvas sits: `center` in the middle, `start`
 * at the top-left corner (for content read from there, like a board).
 */
export type ViewportAlign = 'center' | 'start';

/** Where an axis that fits the canvas (`size * scale <= viewport`) rests, before any pan slack. */
const restOffset = (align: ViewportAlign, start: number, size: number, scale: number, viewport: number): number =>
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
 * The view a plain wheel scroll moves to, or `null` when the scroll belongs to
 * the page instead: a vertical scroll over content that fits vertically (read
 * off the content box directly, not inferred from the view failing to move —
 * that axis now has its own pan slack, so it moves on a drag or an arrow key,
 * but a plain wheel still hands it straight to the page), or a vertical scroll
 * that has already reached the (slack-extended) edge it heads for. A
 * horizontal scroll always stays in the diagram, so it never turns into
 * history navigation.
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
 * The zoom factor one ctrl/meta-modified wheel event applies: a trackpad pinch
 * arrives this way, with a small `deltaY` per event. Same factor-per-pixel as
 * the whiteboard and event-storming canvases (`Math.exp(-deltaY * 0.01)`), so
 * a pinch feels identical across every diagram. Reads `deltaY` directly rather
 * than scaling it by the wheel event's line/page `unit` first: ctrl-wheel
 * always reports DOM_DELTA_PIXEL in practice, and scaling a raw line/page count
 * by a pixel-sized unit is what previously made the result swing wildly.
 */
export const pinchZoomFactor = (deltaY: number): number => Math.exp(-deltaY * 0.01);

export type ViewportOptions = {
  readonly canvas: HTMLElement;
  readonly world: HTMLElement;
  /**
   * Background click / Escape: the component clears its selection. Returning
   * `false` says nothing was cleared, so Escape is left to whatever is around
   * the canvas (a maximized panel restores on it).
   */
  readonly onClearSelection: () => boolean | void;
  readonly onView?: (view: ViewState) => void;
  /** Where content that fits sits; `center` by default. */
  readonly align?: ViewportAlign;
  /**
   * Whether `setContent` sizes the world element to the content box (the
   * default). A world sized by its own content measures itself instead.
   */
  readonly sizeWorld?: boolean;
  /**
   * Whether the canvas takes gestures (the default). A non-interactive canvas
   * is a static figure: no pan, zoom, pinch or keyboard navigation, so a wheel
   * over it scrolls the page; only a background click (clear the selection)
   * and `Escape` keep working.
   */
  readonly interactive?: boolean;
};

export type ViewportController = {
  /** World-space content box; drives the pan limits and the fit. */
  setContent(bounds: ViewportBounds): void;
  apply(): void;
  fit(): void;
  fitWidth(): void;
  /** Fits one world-space box to the canvas, zooming past 100% if needed. */
  fitTo(box: ViewportBox): void;
  /** 100% scale, anchored to `corner` (the content origin unless given): the view a diagram opens in. */
  reset(corner?: ViewportPoint): void;
  zoom(factor: number, x?: number, y?: number): void;
  view(): ViewState;
  destroy(): void;
};

/**
 * Anything focusable or clickable inside the canvas keeps its own gestures; the
 * canvas only pans when the gesture starts on empty space or a node card.
 */
const INTERACTIVE = 'button,[role="button"],a,input,textarea,select';

/**
 * The first element on the event path, up to the canvas, matching `selector`.
 * The path, not `closest`: the content may sit in other shadow trees (slotted
 * into the canvas, or inside an element of its own).
 */
const onPath = (event: Event, canvas: Element, selector: string): Element | null => {
  for (const node of event.composedPath()) {
    if (node === canvas) return null;
    if (node instanceof Element && node.matches(selector)) return node;
  }
  return null;
};

export const createViewport = (options: ViewportOptions): ViewportController => {
  const { canvas, world, onClearSelection, onView, align = 'center', sizeWorld = true, interactive = true } = options;
  let area: ViewportBounds = { x: 0, y: 0, width: 0, height: 0 };
  let view: ViewState = { x: 0, y: 0, scale: 1 };

  const size = (): { width: number; height: number } => ({
    width: canvas.clientWidth || 1000,
    height: canvas.clientHeight || 560,
  });

  const apply = (): void => {
    const { width, height } = size();
    view = constrainView(view, area, width, height, align);
    world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    world.style.setProperty('--dpk-zoom-inverse', String(1 / view.scale));
    // Exposed as a custom property (inherited through shadow boundaries and
    // slots, same as any other inherited CSS value) so content drawn inside
    // the world — e.g. a diagram's group labels — can counter-scale itself
    // and stay legible at a small `view.scale` without a Lit re-render.
    world.style.setProperty('--dpk-zoom-scale', String(view.scale));
    onView?.(view);
  };

  const fit = (): void => {
    const { width, height } = size();
    // `area` is the content grown by 10%; undo that so fit means "content fits".
    const contentWidth = area.width / 1.2 || 1;
    const contentHeight = area.height / 1.2 || 1;
    const scale = clamp(Math.min((width - 24) / contentWidth, (height - 40) / contentHeight), MIN_SCALE, 1);
    // Both axes fit the canvas at this scale by construction (the governing
    // one right up to its margin, the other with room to spare), so this is
    // exactly the resting offset `apply`'s `constrainView` would land on too —
    // landing on it directly, rather than through the fits branch's slack,
    // means fit() always re-centers (or re-aligns to start) rather than
    // merely passing through wherever the view happened to be dragged to.
    view = {
      scale,
      x: restOffset(align, area.x, area.width, scale, width),
      y: restOffset(align, area.y, area.height, scale, height),
    };
    apply();
  };

  /**
   * Fits `box` to the canvas, not just the whole content: a sub-region can be
   * zoomed past 100% (unlike `fit`, which never exceeds it) since showing one
   * part larger is the point. Panning still clamps against the full content
   * area afterwards, through the same `apply`.
   */
  const fitTo = (box: ViewportBox): void => {
    const { width, height } = size();
    const target = expandedBounds([box]);
    const targetWidth = target.width / 1.2 || 1;
    const targetHeight = target.height / 1.2 || 1;
    view = {
      ...view,
      scale: clamp(Math.min((width - 24) / targetWidth, (height - 40) / targetHeight), MIN_SCALE, MAX_SCALE),
    };
    view = {
      ...view,
      x: (width - target.width * view.scale) / 2 - target.x * view.scale,
      y: (height - target.height * view.scale) / 2 - target.y * view.scale,
    };
    apply();
  };

  /** Width-fit and top-aligned: for tall content that is read by scrolling. */
  const fitWidth = (): void => {
    const { width } = size();
    const contentWidth = area.width / 1.2 || 1;
    const scale = clamp((width - 24) / contentWidth, MIN_SCALE, 1);
    view = { scale, x: (width - area.width * scale) / 2 - area.x * scale, y: 16 };
    apply();
  };

  const reset = (corner?: ViewportPoint): void => {
    const { width, height } = size();
    // An explicit corner always anchors there, near the top-left, regardless
    // of alignment or whether the content fits — it is a deliberate "open on
    // this point" request (e.g. a focused group), not the default open view.
    // Without one, an axis that fits lands on its exact resting offset (like
    // `fit`, bypassing the fits branch's slack so this never opens off-center
    // for `align: 'center'`); an axis that overflows keeps opening near the
    // content's own top-left corner, same as before.
    const axisReset = (start: number, contentSize: number, viewport: number, at: number | undefined): number =>
      at !== undefined
        ? START_MARGIN - at
        : contentSize <= viewport
          ? restOffset(align, start, contentSize, 1, viewport)
          : START_MARGIN - contentStart(start, contentSize);
    view = {
      scale: 1,
      x: axisReset(area.x, area.width, width, corner?.x),
      y: axisReset(area.y, area.height, height, corner?.y),
    };
    apply();
  };

  const zoom = (factor: number, x = size().width / 2, y = size().height / 2): void => {
    const previous = view.scale;
    const scale = clamp(previous * factor, MIN_SCALE, MAX_SCALE);
    if (scale === previous) return;
    view = {
      scale,
      x: x - ((x - view.x) * scale) / previous,
      y: y - ((y - view.y) * scale) / previous,
    };
    apply();
  };

  const onWheel = (event: WheelEvent): void => {
    if (onPath(event, canvas, '.diagram-zoom') !== null) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size().height : 1;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      zoom(pinchZoomFactor(event.deltaY), event.clientX - rect.left, event.clientY - rect.top);
      return;
    }
    const { width, height } = size();
    const next = wheelPan(view, area, width, height, event.deltaX * unit, event.deltaY * unit, align);
    if (next === null) return;
    event.preventDefault();
    view = next;
    apply();
  };

  const pointers = new Map<number, { x: number; y: number }>();
  let gesture: { x: number; y: number; distance: number } | null = null;
  let moved = false;

  const geometry = (): { x: number; y: number; distance: number } | null => {
    const points = [...pointers.values()];
    const first = points[0];
    if (!first) return null;
    const second = points[1];
    if (!second) return { ...first, distance: 0 };
    return {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
      distance: Math.hypot(second.x - first.x, second.y - first.y),
    };
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (pointers.size === 0) moved = false;
    const interactive = onPath(event, canvas, INTERACTIVE);
    if (event.button !== 0 || (event.pointerType !== 'touch' && interactive !== null)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    gesture = geometry();
    if (interactive === null) canvas.setPointerCapture(event.pointerId);
    if (event.pointerType !== 'touch' && interactive === null) {
      // A press on the canvas or a card is a pan: without this the drag also
      // selects every card's text it sweeps over. Cancelling the press skips the
      // mouse default actions, focus included, so focus the canvas ourselves.
      event.preventDefault();
      canvas.focus({ preventScroll: true });
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!pointers.has(event.pointerId) || gesture === null) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const next = geometry();
    if (next === null) return;
    const dx = next.x - gesture.x;
    const dy = next.y - gesture.y;
    if (Math.abs(dx) + Math.abs(dy) > 1 || Math.abs(next.distance - gesture.distance) > 1) moved = true;
    if (next.distance > 0 && gesture.distance > 0) {
      const rect = canvas.getBoundingClientRect();
      zoom(Math.pow(next.distance / gesture.distance, 0.45), gesture.x - rect.left, gesture.y - rect.top);
    }
    view = { ...view, x: view.x + dx, y: view.y + dy };
    apply();
    gesture = next;
    canvas.classList.toggle('is-panning', moved);
  };

  const endPointer = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    gesture = geometry();
    if (pointers.size > 0) return;
    canvas.classList.remove('is-panning');
    // A cancelled gesture must not swallow the next, unrelated click.
    if (event.type === 'pointercancel') moved = false;
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (moved) {
      event.preventDefault();
      event.stopPropagation();
      // Keep the drag marker until the ensuing click so panning does not deselect.
    }
    endPointer(event);
  };

  const onClickCapture = (event: MouseEvent): void => {
    if (moved) {
      event.preventDefault();
      event.stopPropagation();
      moved = false;
      return;
    }
    if (!(event.target instanceof Element) || onPath(event, canvas, INTERACTIVE) !== null) return;
    onClearSelection();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.target !== canvas) return;
    if (!interactive) {
      // A static figure has no view to navigate; Escape still clears a selection.
      if (event.key !== 'Escape' || onClearSelection() === false) return;
      event.preventDefault();
      return;
    }
    const step = 30;
    if (event.key === '+' || event.key === '=') zoom(1.1);
    else if (event.key === '-') zoom(1 / 1.1);
    else if (event.key === '0') fit();
    else if (event.key === 'Escape') {
      if (onClearSelection() === false) return;
    } else if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      view = {
        ...view,
        x: view.x + (event.key === 'ArrowLeft' ? step : event.key === 'ArrowRight' ? -step : 0),
        y: view.y + (event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0),
      };
      apply();
    } else return;
    event.preventDefault();
  };

  /** Keep a keyboard-focused card inside the viewport. */
  const onFocusIn = (event: FocusEvent): void => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target === null || !event.composedPath().includes(world)) return;
    const rect = target.getBoundingClientRect();
    const box = canvas.getBoundingClientRect();
    let dx = 0;
    let dy = 0;
    if (rect.left < box.left + 12) dx = box.left + 12 - rect.left;
    else if (rect.right > box.right - 12) dx = box.right - 12 - rect.right;
    if (rect.top < box.top + 12) dy = box.top + 12 - rect.top;
    else if (rect.bottom > box.bottom - 40) dy = box.bottom - 40 - rect.bottom;
    if (dx === 0 && dy === 0) return;
    view = { ...view, x: view.x + dx, y: view.y + dy };
    apply();
  };

  if (interactive) {
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('lostpointercapture', endPointer);
    canvas.addEventListener('focusin', onFocusIn);
  }
  // A static figure still clears its selection on a background click and Escape.
  canvas.addEventListener('click', onClickCapture, true);
  canvas.addEventListener('keydown', onKeyDown);
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => apply());
  observer?.observe(canvas);

  return {
    setContent(bounds) {
      area = expandedBounds(bounds.width === 0 && bounds.height === 0 ? [] : [bounds]);
      if (sizeWorld) {
        world.style.width = `${bounds.width}px`;
        world.style.height = `${bounds.height}px`;
      }
      apply();
    },
    apply,
    fit,
    fitTo,
    fitWidth,
    reset,
    zoom,
    view: () => ({ ...view }),
    destroy() {
      observer?.disconnect();
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', endPointer);
      canvas.removeEventListener('lostpointercapture', endPointer);
      canvas.removeEventListener('click', onClickCapture, true);
      canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('focusin', onFocusIn);
    },
  };
};

export type ScrollCanvasOptions = {
  readonly canvas: HTMLElement;
  readonly world: HTMLElement;
  /**
   * Background click / Escape: the component clears its selection. Returning
   * `false` says nothing was cleared, so Escape is left to whatever is around
   * the canvas (a maximized panel restores on it).
   */
  readonly onClearSelection: () => boolean | void;
  readonly onView?: (view: ViewState) => void;
};

/**
 * A canvas nobody pans or zooms: its content keeps the place its layout gives
 * it, at 100%, and the canvas scrolls it natively — never past the content's
 * own edges, which is how far an ordinary scrollbox goes. The view it reports
 * is that scroll offset, so component chrome drawn outside the canvas (the
 * sequence diagram's participant rail) can follow it, in the same `x` a panned
 * world would carry.
 *
 * `fit` and `reset` can only mean the content's own start here: without a
 * zoom there is nothing to fit, and the reader is meant to land on the
 * diagram's natural position, not on a recomputed one.
 */
export const createScrollCanvas = (options: ScrollCanvasOptions): ViewportController => {
  const { canvas, world, onClearSelection, onView } = options;

  // `0 -` rather than a unary minus, so a canvas parked at its start reports
  // plain zero rather than negative zero.
  const view = (): ViewState => ({ x: 0 - canvas.scrollLeft, y: 0 - canvas.scrollTop, scale: 1 });

  const report = (): void => onView?.(view());

  /**
   * The world is not transformed here — the canvas is what moves — so whatever
   * a panned or fitted view left on it (this canvas can take over from one
   * when the panel's chrome changes) goes, with the zoom factors that content
   * counter-scales itself by.
   */
  const apply = (): void => {
    world.style.transform = '';
    world.style.setProperty('--dpk-zoom-inverse', '1');
    world.style.setProperty('--dpk-zoom-scale', '1');
    report();
  };

  /** Back to the content's start, or to a box's own start: the least this canvas can do without a zoom. */
  const start = (at?: ViewportPoint): void => {
    canvas.scrollLeft = at?.x ?? 0;
    canvas.scrollTop = at?.y ?? 0;
    report();
  };

  const onScroll = (): void => report();

  const onClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element) || onPath(event, canvas, INTERACTIVE) !== null) return;
    onClearSelection();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.target !== canvas || event.key !== 'Escape') return;
    if (onClearSelection() === false) return;
    event.preventDefault();
  };

  canvas.addEventListener('scroll', onScroll);
  canvas.addEventListener('click', onClick, true);
  canvas.addEventListener('keydown', onKeyDown);
  // A canvas that is resized shows more or less of the same content: the
  // offset it reports is unchanged, but the room around it is not.
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => report());
  observer?.observe(canvas);

  return {
    setContent() {
      // The canvas is sized by its own layout (the panel writes the content's
      // box onto the world), so there is no world box to derive a view from.
      apply();
    },
    apply,
    fit: () => start(),
    fitWidth: () => start(),
    fitTo: (box) => start(box),
    reset: (corner) => start(corner),
    zoom: () => undefined,
    view,
    destroy() {
      observer?.disconnect();
      canvas.removeEventListener('scroll', onScroll);
      canvas.removeEventListener('click', onClick, true);
      canvas.removeEventListener('keydown', onKeyDown);
    },
  };
};
