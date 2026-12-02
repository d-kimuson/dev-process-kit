import type { LayoutPoint } from '../../lib/layout/layered';

export type GesturePoint = {
  readonly screenX: number;
  readonly screenY: number;
};

/** `pointerId` is the pointer that started the gesture; every other pointer's events are ignored. */
export type DragGesture =
  | { readonly kind: 'idle' }
  | {
      readonly kind: 'node';
      readonly id: string;
      readonly pointerId: number;
      readonly target: HTMLElement;
      readonly start: LayoutPoint;
      readonly origin: GesturePoint;
      readonly moved: boolean;
      readonly preview: LayoutPoint | null;
    }
  | {
      readonly kind: 'group';
      readonly key: string;
      readonly pointerId: number;
      readonly target: HTMLElement;
      readonly starts: ReadonlyMap<string, LayoutPoint>;
      readonly origin: GesturePoint;
      readonly moved: boolean;
      readonly preview: ReadonlyMap<string, LayoutPoint> | null;
    };

export const IDLE_DRAG: DragGesture = { kind: 'idle' };

/** Only builds the gesture; the caller owns the DOM wiring (listeners, pointer capture). */
export const beginNodeDrag = (args: {
  readonly id: string;
  readonly pointerId: number;
  readonly target: HTMLElement;
  readonly start: LayoutPoint;
  readonly origin: GesturePoint;
}): DragGesture => ({ kind: 'node', ...args, moved: false, preview: null });

/** Only builds the gesture; the caller owns the DOM wiring (listeners, pointer capture). */
export const beginGroupDrag = (args: {
  readonly key: string;
  readonly pointerId: number;
  readonly target: HTMLElement;
  readonly starts: ReadonlyMap<string, LayoutPoint>;
  readonly origin: GesturePoint;
}): DragGesture => ({ kind: 'group', ...args, moved: false, preview: null });

/** Below `thresholdPx` nothing changes, so the press is still a possible click. */
export const updateDrag = (
  gesture: DragGesture,
  point: GesturePoint,
  scale: number,
  thresholdPx: number,
): DragGesture => {
  if (gesture.kind === 'idle') return gesture;
  const screenDx = point.screenX - gesture.origin.screenX;
  const screenDy = point.screenY - gesture.origin.screenY;
  if (!gesture.moved && Math.hypot(screenDx, screenDy) <= thresholdPx) return gesture;
  const dx = screenDx / scale;
  const dy = screenDy / scale;
  if (gesture.kind === 'node') {
    const preview: LayoutPoint = { x: Math.max(0, gesture.start.x + dx), y: Math.max(0, gesture.start.y + dy) };
    return { ...gesture, moved: true, preview };
  }
  const preview = new Map<string, LayoutPoint>();
  for (const [id, start] of gesture.starts)
    preview.set(id, { x: Math.max(0, start.x + dx), y: Math.max(0, start.y + dy) });
  return { ...gesture, moved: true, preview };
};
