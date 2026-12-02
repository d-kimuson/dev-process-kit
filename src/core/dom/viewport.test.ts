import { afterEach, describe, expect, it, vi } from 'vitest';

import { MAX_SCALE, MIN_SCALE, PAN_SLACK_FRACTION } from '../../lib/layout/viewport';
import { createScrollCanvas, createViewport } from './viewport';

describe('viewport controller', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  const mount = (onClearSelection = () => undefined, align?: 'center' | 'start') => {
    const canvas = document.createElement('div');
    const world = document.createElement('div');
    canvas.append(world);
    document.body.append(canvas);
    return {
      canvas,
      world,
      viewport: createViewport({ canvas, world, onClearSelection, ...(align === undefined ? {} : { align }) }),
    };
  };

  it('does not clear selection on the click synthesized after a completed drag', () => {
    const clear = vi.fn();
    const { canvas, viewport } = mount(clear);
    canvas.setPointerCapture = vi.fn();
    try {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 }));
      canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 120, clientY: 100 }));
      canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 120, clientY: 100 }));
      canvas.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 1 }));
      canvas.click();
      expect(clear).not.toHaveBeenCalled();
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2 }));
      canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2 }));
      canvas.click();
      expect(clear).toHaveBeenCalledOnce();
    } finally {
      viewport.destroy();
    }
  });

  it('starts a mouse pan without starting a text selection, and still focuses the canvas', () => {
    const { canvas, world, viewport } = mount();
    canvas.tabIndex = 0;
    canvas.setPointerCapture = vi.fn();
    const card = document.createElement('div');
    card.textContent = 'customer_id';
    const button = document.createElement('button');
    world.append(card, button);
    const press = (target: Element, pointerType: string, pointerId: number): boolean => {
      const allowed = target.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId, pointerType, bubbles: true, cancelable: true }),
      );
      canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId, bubbles: true }));
      return allowed;
    };
    try {
      // A cancelled pointerdown suppresses the mousedown whose default action selects text.
      expect(press(card, 'mouse', 1)).toBe(false);
      expect(document.activeElement).toBe(canvas);
      expect(press(canvas, 'pen', 2)).toBe(false);
      expect(press(button, 'mouse', 3)).toBe(true);
      expect(press(card, 'touch', 4)).toBe(true);
    } finally {
      viewport.destroy();
    }
  });

  it('opens at 100% and returns to it after zooming or fitting', () => {
    const { canvas, world, viewport } = mount();
    try {
      viewport.setContent({ x: 0, y: 0, width: 900, height: 600 });
      viewport.reset();
      expect(viewport.view().scale).toBe(1);
      expect(world.style.transform).toContain('scale(1)');

      viewport.zoom(1 / 1.1);
      expect(viewport.view().scale).toBeLessThan(1);
      viewport.reset();
      expect(viewport.view().scale).toBe(1);

      viewport.fit();
      expect(viewport.view().scale).toBeLessThanOrEqual(1);
      expect(viewport.view().scale).toBeGreaterThanOrEqual(MIN_SCALE);
      viewport.fitWidth();
      expect(canvas.style.transform).toBe('');
    } finally {
      viewport.destroy();
    }
  });

  it('opens on a given corner of the content instead of the content box’s own', () => {
    const { viewport } = mount();
    try {
      viewport.setContent({ x: 0, y: 0, width: 1200, height: 900 });
      viewport.reset({ x: 200, y: 0 });
      expect(viewport.view()).toEqual({ x: 16 - 200, y: 16, scale: 1 });
    } finally {
      viewport.destroy();
    }
  });

  it('opens with the content itself, not its pan margin, at the top-left corner', () => {
    // happy-dom lays nothing out: the canvas falls back to 1000×560.
    const { viewport } = mount();
    try {
      viewport.setContent({ x: 0, y: 0, width: 1200, height: 900 });
      viewport.reset();
      expect(viewport.view()).toEqual({ x: 16, y: 16, scale: 1 });
    } finally {
      viewport.destroy();
    }
  });

  it('keeps content that fits at the top-left corner when aligned to the start', () => {
    const { viewport } = mount(undefined, 'start');
    try {
      viewport.setContent({ x: 0, y: 0, width: 400, height: 300 });
      viewport.reset();
      expect(viewport.view()).toEqual({ x: 16, y: 16, scale: 1 });
      viewport.fit();
      expect(viewport.view()).toMatchObject({ x: 16, y: 16 });
    } finally {
      viewport.destroy();
    }
  });

  it('moves a fitting axis with the keyboard, within the new pan slack, and fit/reset recentre through it (#156)', () => {
    // Horizontal overflows, vertical fits. happy-dom lays nothing out, so the
    // canvas falls back to 1000×560, taller than this 100px content.
    const { canvas, viewport } = mount();
    canvas.tabIndex = 0;
    const arrow = (key: string): boolean =>
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
    try {
      viewport.setContent({ x: 0, y: 0, width: 5000, height: 100 });
      viewport.reset();
      const resting = viewport.view().y;
      arrow('ArrowDown');
      expect(viewport.view().y).toBeLessThan(resting);
      for (let index = 0; index < 50; index++) arrow('ArrowDown');
      const clamped = viewport.view().y;
      expect(clamped).toBeGreaterThan(resting - 560 * PAN_SLACK_FRACTION - 1);
      expect(clamped).toBeLessThan(resting);
      arrow('ArrowDown');
      expect(viewport.view().y).toBe(clamped);
      viewport.reset();
      expect(viewport.view().y).toBe(resting);
      viewport.fit();
      const fitRest = viewport.view().y;
      arrow('ArrowDown');
      expect(viewport.view().y).toBeLessThan(fitRest);
      viewport.fit();
      expect(viewport.view().y).toBe(fitRest);
    } finally {
      viewport.destroy();
    }
  });

  it('lets the page scroll once a wheel reaches the bottom of the diagram', () => {
    const { canvas, viewport } = mount();
    const wheel = (deltaY: number): boolean =>
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true }));
    try {
      viewport.setContent({ x: 0, y: 0, width: 900, height: 1200 });
      viewport.reset();
      // `dispatchEvent` is false when the diagram consumed (cancelled) the wheel.
      expect(wheel(200)).toBe(false);
      const panned = viewport.view().y;
      for (let index = 0; index < 20; index++) wheel(200);
      expect(wheel(200)).toBe(true);
      expect(viewport.view().y).toBeLessThan(panned);
      expect(wheel(-200)).toBe(false);
    } finally {
      viewport.destroy();
    }
  });

  it('zooms a trackpad pinch (ctrl-wheel) at the same sensitivity as the whiteboard and event-storming canvases', () => {
    const { canvas, viewport } = mount();
    const pinch = (deltaY: number): void => {
      const event = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true });
      // happy-dom's WheelEvent extends UIEvent, not MouseEvent, so `ctrlKey`
      // is not settable through the constructor's init dict as it is in a
      // real browser; set it directly to simulate a trackpad pinch.
      Object.defineProperty(event, 'ctrlKey', { value: true });
      canvas.dispatchEvent(event);
    };
    try {
      viewport.setContent({ x: 0, y: 0, width: 2000, height: 2000 });
      viewport.reset();
      expect(viewport.view().scale).toBe(1);
      for (let index = 0; index < 3; index++) pinch(-10);
      expect(viewport.view().scale).toBeCloseTo(Math.exp(0.3), 5);
    } finally {
      viewport.destroy();
    }
  });

  it('clamps zoom to the supported range', () => {
    const { viewport } = mount();
    try {
      viewport.setContent({ x: 0, y: 0, width: 200, height: 200 });
      viewport.zoom(100);
      expect(viewport.view().scale).toBe(MAX_SCALE);
      viewport.zoom(0.0001);
      expect(viewport.view().scale).toBe(MIN_SCALE);
    } finally {
      viewport.destroy();
    }
  });
});

describe('non-interactive viewport', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  const staticMount = (onClearSelection: () => boolean | void = () => undefined) => {
    const canvas = document.createElement('div');
    const world = document.createElement('div');
    canvas.append(world);
    document.body.append(canvas);
    const viewport = createViewport({ canvas, world, onClearSelection, interactive: false });
    viewport.setContent({ x: 0, y: 0, width: 900, height: 1200 });
    return { canvas, world, viewport };
  };

  it('hands a wheel to the page instead of panning the figure', () => {
    const { canvas, viewport } = staticMount();
    try {
      const before = viewport.view();
      const allowed = canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 200, cancelable: true, bubbles: true }));
      expect(allowed).toBe(true);
      expect(viewport.view()).toEqual(before);
    } finally {
      viewport.destroy();
    }
  });

  it('takes no pointer capture and does not pan on a drag', () => {
    const { canvas, viewport } = staticMount();
    const capture = vi.fn();
    canvas.setPointerCapture = capture;
    try {
      const before = viewport.view();
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 10, clientY: 10 }));
      canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 60, clientY: 60 }));
      canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 60, clientY: 60 }));
      expect(capture).not.toHaveBeenCalled();
      expect(viewport.view()).toEqual(before);
    } finally {
      viewport.destroy();
    }
  });

  it('ignores the zoom keys but keeps Escape for the selection', () => {
    const clear = vi.fn(() => true);
    const { canvas, viewport } = staticMount(clear);
    try {
      expect(canvas.dispatchEvent(new KeyboardEvent('keydown', { key: '+', cancelable: true }))).toBe(true);
      expect(viewport.view().scale).toBe(1);
      expect(canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))).toBe(false);
      expect(clear).toHaveBeenCalledOnce();
    } finally {
      viewport.destroy();
    }
  });

  it('still clears the selection on a background click, but not on a control', () => {
    const clear = vi.fn();
    const { canvas, viewport } = staticMount(clear);
    try {
      canvas.click();
      expect(clear).toHaveBeenCalledOnce();
      const button = document.createElement('button');
      canvas.append(button);
      button.click();
      expect(clear).toHaveBeenCalledOnce();
    } finally {
      viewport.destroy();
    }
  });
});

describe('scroll canvas', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  const mount = (onClearSelection: () => boolean | void = () => undefined) => {
    const canvas = document.createElement('div');
    const world = document.createElement('div');
    canvas.append(world);
    document.body.append(canvas);
    const views: { x: number; y: number; scale: number }[] = [];
    const viewport = createScrollCanvas({
      canvas,
      world,
      onClearSelection,
      onView: (view) => views.push(view),
    });
    return { canvas, world, viewport, views };
  };

  it('reports where the canvas is scrolled, at 100% and without moving the world itself', () => {
    const { canvas, world, viewport, views } = mount();
    try {
      // A transform left by a panned or fitted view would shrink the scroll
      // area away from the content's own box.
      world.style.transform = 'translate(12px, 20px) scale(0.58)';
      viewport.apply();
      expect(world.style.transform).toBe('');
      expect(viewport.view()).toEqual({ x: 0, y: 0, scale: 1 });
      canvas.scrollLeft = 240;
      canvas.scrollTop = 60;
      canvas.dispatchEvent(new Event('scroll'));
      expect(views.at(-1)).toEqual({ x: -240, y: -60, scale: 1 });
      expect(world.style.transform).toBe('');
      expect(viewport.view()).toEqual({ x: -240, y: -60, scale: 1 });
    } finally {
      viewport.destroy();
    }
  });

  it('returns to the content start for fit and reset, since there is no zoom to fit with', () => {
    const { canvas, viewport } = mount();
    try {
      canvas.scrollLeft = 240;
      canvas.scrollTop = 60;
      viewport.reset();
      expect(viewport.view()).toEqual({ x: 0, y: 0, scale: 1 });
      canvas.scrollLeft = 240;
      viewport.fit();
      expect(viewport.view().x).toBe(0);
      canvas.scrollLeft = 240;
      viewport.fitWidth();
      expect(viewport.view().x).toBe(0);
      canvas.scrollLeft = 240;
      viewport.zoom(2);
      expect(viewport.view()).toEqual({ x: -240, y: 0, scale: 1 });
    } finally {
      viewport.destroy();
    }
  });

  it('scrolls a world box to the canvas start when asked to show it', () => {
    const { canvas, viewport } = mount();
    try {
      viewport.setContent({ x: 0, y: 0, width: 900, height: 600 });
      viewport.fitTo({ x: 300, y: 120, width: 200, height: 80 });
      expect(viewport.view()).toEqual({ x: -300, y: -120, scale: 1 });
      expect(canvas.scrollLeft).toBe(300);
    } finally {
      viewport.destroy();
    }
  });

  it('takes no gestures: a drag neither captures the pointer nor moves anything', () => {
    const { canvas, viewport } = mount();
    const capture = vi.fn();
    canvas.setPointerCapture = capture;
    try {
      const before = viewport.view();
      canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 10, clientY: 10 }));
      canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 60, clientY: 60 }));
      canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 60, clientY: 60 }));
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 200, ctrlKey: true, cancelable: true }));
      expect(capture).not.toHaveBeenCalled();
      expect(viewport.view()).toEqual(before);
    } finally {
      viewport.destroy();
    }
  });

  it('still clears the selection on a background click, and leaves a control click alone', () => {
    const clear = vi.fn();
    const { canvas, viewport } = mount(clear);
    try {
      canvas.click();
      expect(clear).toHaveBeenCalledOnce();
      const button = document.createElement('button');
      canvas.append(button);
      button.click();
      expect(clear).toHaveBeenCalledOnce();
    } finally {
      viewport.destroy();
    }
  });

  it('keeps Escape for the selection', () => {
    const clear = vi.fn(() => true);
    const { canvas, viewport } = mount(clear);
    try {
      expect(canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))).toBe(false);
      expect(clear).toHaveBeenCalledOnce();
    } finally {
      viewport.destroy();
    }
  });
});
