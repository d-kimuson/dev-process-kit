import { describe, expect, it } from 'vitest';

import {
  constrainView,
  expandedBounds,
  MAX_SCALE,
  MIN_SCALE,
  openingCorner,
  PAN_SLACK_FRACTION,
  pinchZoomFactor,
  wheelPan,
  type ViewportBounds,
} from './viewport';
describe('viewport geometry', () => {
  it('grows the content box by 10% per side', () => {
    expect(expandedBounds([{ x: 100, y: 200, width: 1000, height: 500 }])).toEqual({
      x: 0,
      y: 150,
      width: 1200,
      height: 600,
    });
    expect(expandedBounds([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it('keeps the content reachable at every zoom level', () => {
    const area = expandedBounds([{ x: 0, y: 0, width: 800, height: 400 }]);
    const axes = ['x', 'y'] as const;
    const samples = [MIN_SCALE, 0.5, 1, MAX_SCALE].flatMap((scale) =>
      [-1e6, 1e6].flatMap((offset) => {
        const view = constrainView({ x: offset, y: offset, scale }, area, 500, 350);
        return axes.map((axis) => {
          const start = view[axis] + area[axis] * scale;
          const viewport = axis === 'x' ? 500 : 350;
          return {
            axis,
            scale,
            offset,
            begin: start,
            end: start + area[axis === 'x' ? 'width' : 'height'] * scale,
            centred: (viewport - area[axis === 'x' ? 'width' : 'height'] * scale) / 2,
            viewport,
            fits: area[axis === 'x' ? 'width' : 'height'] * scale <= viewport,
          };
        });
      }),
    );
    const centred = samples.filter((sample) => sample.fits);
    const overflowing = samples.filter((sample) => !sample.fits);
    // Both branches have to be exercised, or this test would pass vacuously.
    expect(centred.length).toBeGreaterThan(0);
    expect(overflowing.length).toBeGreaterThan(0);
    for (const sample of centred) {
      const slack = sample.viewport * PAN_SLACK_FRACTION;
      const edge = sample.centred + Math.sign(sample.offset) * slack;
      expect(sample.begin).toBeCloseTo(edge, 6);
    }
    for (const sample of overflowing) {
      const slack = sample.viewport * PAN_SLACK_FRACTION;
      expect(sample.begin).toBeLessThanOrEqual(slack + 1e-6);
      expect(sample.end).toBeGreaterThanOrEqual(sample.viewport - slack - 1e-6);
    }
    const empty: ViewportBounds = expandedBounds([]);
    expect(constrainView({ x: 1e6, y: -1e6, scale: 1 }, empty, 500, 350)).toEqual({ x: 0, y: 0, scale: 1 });
  });

  it('allows a symmetric, zoom-independent pan slack around overflowing content (#156)', () => {
    // Both dimensions overflow the viewport even at MIN_SCALE, so every sampled
    // scale exercises the overflow branch.
    const content = { x: 0, y: 0, width: 20_000, height: 6000 };
    const area = expandedBounds([content]);
    const width = 800;
    const height = 500;
    for (const scale of [MIN_SCALE, 0.5, 1, MAX_SCALE]) {
      const past = { x: 1e7, y: 1e7, scale };
      const before = { x: -1e7, y: -1e7, scale };
      const top = constrainView(past, area, width, height);
      const bottom = constrainView(before, area, width, height);
      const left = constrainView(past, area, width, height);
      const right = constrainView(before, area, width, height);

      const slackX = width * PAN_SLACK_FRACTION;
      const slackY = height * PAN_SLACK_FRACTION;
      expect(top.y + area.y * scale).toBeCloseTo(slackY, 6);
      expect(left.x + area.x * scale).toBeCloseTo(slackX, 6);
      expect(bottom.y + (area.y + area.height) * scale).toBeCloseTo(height - slackY, 6);
      expect(right.x + (area.x + area.width) * scale).toBeCloseTo(width - slackX, 6);
      expect(slackX).toBe(width * PAN_SLACK_FRACTION);
      expect(slackY).toBe(height * PAN_SLACK_FRACTION);
    }
  });

  it('rests content that fits at the top-left corner when aligned to the start, with the same slack as centred content', () => {
    const area = expandedBounds([{ x: 0, y: 0, width: 300, height: 200 }]);
    expect(constrainView({ x: 1e6, y: -1e6, scale: 1 }, area, 500, 350, 'start')).toEqual({
      x: 16 + 500 * PAN_SLACK_FRACTION,
      y: 16 - 350 * PAN_SLACK_FRACTION,
      scale: 1,
    });
    expect(constrainView({ x: 20, y: 10, scale: 0.5 }, area, 500, 350, 'start')).toEqual({
      x: 20,
      y: 10,
      scale: 0.5,
    });
    const wide = expandedBounds([{ x: 0, y: 0, width: 900, height: 200 }]);
    const view = { x: -100, y: 0, scale: 1 };
    expect(constrainView(view, wide, 500, 350, 'start').x).toBe(constrainView(view, wide, 500, 350).x);
  });

  it('allows a symmetric, zoom-independent pan slack around content that fits the canvas (#156)', () => {
    const content = { x: 0, y: 0, width: 3000, height: 100 };
    const area = expandedBounds([content]);
    const width = 800;
    const height = 500;
    for (const scale of [MIN_SCALE, 0.1, 0.2]) {
      expect(area.height * scale).toBeLessThanOrEqual(height);
      const rest = (height - area.height * scale) / 2 - area.y * scale;
      const slack = height * PAN_SLACK_FRACTION;
      const past = constrainView({ x: 0, y: 1e7, scale }, area, width, height);
      const before = constrainView({ x: 0, y: -1e7, scale }, area, width, height);
      expect(past.y).toBeCloseTo(rest + slack, 6);
      expect(before.y).toBeCloseTo(rest - slack, 6);
      expect(slack).toBe(height * PAN_SLACK_FRACTION);
    }
  });
});

describe('openingCorner', () => {
  const box = (x: number, y: number) => ({ x, y, width: 200, height: 100 });

  it('is the top-left of the content when something stands there', () => {
    expect(openingCorner([box(0, 0), box(300, 200)], 500)).toEqual({ x: 0, y: 0 });
  });

  it('skips an outlier further down the left than the first screenful reaches', () => {
    expect(openingCorner([box(400, 0), box(800, 0), box(0, 800)], 500)).toEqual({ x: 400, y: 0 });
  });

  it('keeps a box on the left that the first screenful does reach', () => {
    expect(openingCorner([box(400, 0), box(0, 300)], 500)).toEqual({ x: 0, y: 0 });
  });

  it('has nothing to open on without content', () => {
    expect(openingCorner([], 500)).toBeNull();
  });
});

describe('wheel pan', () => {
  const area = expandedBounds([{ x: 0, y: 0, width: 800, height: 500 }]);
  const top = constrainView({ x: 0, y: 1e6, scale: 1 }, area, 500, 350);
  const bottom = constrainView({ x: 0, y: -1e6, scale: 1 }, area, 500, 350);

  it('pans the diagram while it can still move along the scrolled axis', () => {
    expect(wheelPan(top, area, 500, 350, 0, 40)).toEqual({ ...top, y: top.y - 40 });
    expect(wheelPan(bottom, area, 500, 350, 0, -40)).toEqual({ ...bottom, y: bottom.y + 40 });
  });

  it('hands a vertical scroll to the page once the diagram is at that edge', () => {
    expect(wheelPan(bottom, area, 500, 350, 0, 40)).toBeNull();
    expect(wheelPan(top, area, 500, 350, 0, -40)).toBeNull();
    // Trackpad jitter on the other axis does not keep the page from scrolling.
    expect(wheelPan(bottom, area, 500, 350, 3, 40)).toBeNull();
  });

  it('hands every vertical scroll to the page when the content fits vertically', () => {
    const short = expandedBounds([{ x: 0, y: 0, width: 800, height: 100 }]);
    const view = constrainView({ x: 0, y: 0, scale: 1 }, short, 500, 350);
    expect(wheelPan(view, short, 500, 350, 0, 40)).toBeNull();
  });

  it('keeps a horizontal scroll inside the diagram even at its edge', () => {
    const right = constrainView({ x: -1e6, y: 0, scale: 1 }, area, 500, 350);
    expect(wheelPan(right, area, 500, 350, 40, 0)).toEqual(right);
  });
});

describe('pinch zoom factor', () => {
  it('matches the whiteboard and event-storming canvases, exp(-deltaY * 0.01)', () => {
    expect(pinchZoomFactor(-10)).toBeCloseTo(Math.exp(0.1), 10);
    expect(pinchZoomFactor(10)).toBeCloseTo(Math.exp(-0.1), 10);
    expect(pinchZoomFactor(0)).toBe(1);
  });

  it('compounds a pinch-like sequence (10 events of deltaY -10) to a clear zoom-in, not an imperceptible one', () => {
    const factor = Array.from({ length: 10 }, () => pinchZoomFactor(-10)).reduce((acc, f) => acc * f, 1);
    expect(factor).toBeCloseTo(Math.exp(1), 10);
    expect(factor).toBeGreaterThan(2.5);
  });
});
