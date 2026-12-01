// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  dockedMenuBox,
  FLOATING_MENU,
  type MenuArea,
  type MenuBox,
  type MenuDock,
  type MenuSize,
} from './floating-menu';
import { FloatingMenuController } from './floating-menu-controller';

/** A 1200x800 viewport, which is the whole area the menu may occupy. */
const AREA: MenuArea = { left: 0, top: 0, width: 1_200, height: 800 };
/** The menu as a column, which is how it opens (docked to the right edge). */
const SIZE = { width: 44, height: 240 };
const EMPTY = {
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  right: 0,
  bottom: 0,
  x: 0,
  y: 0,
  toJSON: () => ({}),
} as DOMRect;

const rectOf = (box: MenuBox, size: MenuSize): DOMRect =>
  ({
    ...box,
    width: size.width,
    height: size.height,
    right: box.left + size.width,
    bottom: box.top + size.height,
    x: box.left,
    y: box.top,
    toJSON: () => ({}),
  }) as DOMRect;

/**
 * A host and a menu surface driven by hand: jsdom lays nothing out, so the test
 * supplies the two things a browser does — when the page's layout settles, and
 * where the last render drew the menu.
 */
const harness = (stored?: unknown) => {
  const state = { measurable: false, drawn: null as MenuBox | null, size: SIZE as MenuSize };
  const surface = document.createElement('div');
  surface.getBoundingClientRect = () =>
    state.measurable && state.drawn !== null ? rectOf(state.drawn, state.size) : EMPTY;
  if (stored !== undefined) localStorage.setItem('dev-process-kit:menu:plain', JSON.stringify(stored));
  const host = {
    updates: 0,
    addController: (_controller: unknown): void => {},
    requestUpdate: (): void => {
      host.updates += 1;
    },
  };
  const controller = new FloatingMenuController(host as never, {
    surface: () => surface,
    area: () => AREA,
    persistKey: () => (stored === undefined ? null : 'plain'),
  });
  controller.hostConnected();
  /**
   * One render of the element whose chrome the menu is: the view draws it, then
   * the controller measures. The correction it asks for is made after that
   * update finishes, so the test lets the microtask that carries it run.
   */
  const render = async (): Promise<void> => {
    const placement = controller.placement;
    state.drawn = placement.box ?? dockedMenuBox(placement.spot.dock, SIZE, AREA);
    controller.hostUpdated();
    await Promise.resolve();
  };
  return { controller, host, state, render };
};

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe('FloatingMenuController placement', () => {
  // The ERD case: a board whose layout settles after its first render. The menu
  // was drawn, but nothing was measurable yet, and returning early there left it
  // unplaced for the rest of the page's life.
  it('places the menu after a first render with no measurable surface', async () => {
    const { controller, host, state, render } = harness();
    await render();
    expect(controller.placement.box).toBeNull();
    // It asks for the one render that can place it.
    expect(host.updates).toBe(1);

    // The page's layout arrives, and the correction it asked for finds a size.
    state.measurable = true;
    await render();
    expect(controller.placement.box).toEqual({
      left: AREA.width - SIZE.width - FLOATING_MENU.margin,
      top: AREA.top + FLOATING_MENU.margin,
    });
    expect(host.updates).toBe(1);
  });

  it('asks once for a surface that never becomes measurable, so nothing spins', async () => {
    const { host, render } = harness();
    await render();
    await render();
    await render();
    expect(host.updates).toBe(1);
  });

  // The menu is drawn at its dock from the very first render: the insets that
  // place it need no measurement, so nothing gates its visibility on one.
  it('is drawn at its dock before it can be measured', () => {
    const { controller } = harness();
    const placement = controller.placement;
    expect(placement.box).toBeNull();
    expect(placement.insets).toEqual([
      { side: 'right', value: FLOATING_MENU.margin },
      { side: 'top', value: AREA.top + FLOATING_MENU.margin },
    ]);
  });

  it('asks for the render that moves a menu drawn where the state would not', async () => {
    const { controller, host, state, render } = harness();
    state.measurable = true;
    state.drawn = { left: 0, top: 0 };
    controller.hostUpdated();
    await Promise.resolve();
    expect(host.updates).toBe(1);

    await render();
    expect(host.updates).toBe(1);
    // Placed: the guard is cleared, so a later geometry change is corrected again.
    state.drawn = { left: 0, top: 0 };
    controller.hostUpdated();
    await Promise.resolve();
    expect(host.updates).toBe(2);
  });

  it('re-clamps a remembered dock that the screen no longer has room for', async () => {
    const { controller, host, state, render } = harness({ kind: 'edge', dock: { edge: 'bottom', offset: 5_000 } });
    state.measurable = true;
    // Nothing is drawn yet, so the offset cannot be held inside the edge: it is clamped once the menu has a size.
    await render();
    expect(host.updates).toBe(1);
    await render();
    // The correction brings it back inside, and the dock it reports is the one drawn.
    const clamped: MenuDock = { edge: 'bottom', offset: AREA.width - SIZE.width - FLOATING_MENU.margin };
    expect(controller.placement.spot).toEqual({ kind: 'edge', dock: clamped });
    expect(controller.placement.box).toEqual(dockedMenuBox(clamped, SIZE, AREA));
    expect(host.updates).toBe(1);
  });

  // The header is gone, so a spot stored while the menu sat in it names no place
  // this version has: the default places the menu, and the reader's next move
  // writes over it.
  it('opens at the top of the right edge when storage holds a header spot', async () => {
    const { controller, state, render } = harness({ kind: 'header' });
    expect(controller.placement.spot).toEqual(FLOATING_MENU.default);
    state.measurable = true;
    await render();
    expect(controller.placement.box).toEqual({
      left: AREA.width - SIZE.width - FLOATING_MENU.margin,
      top: FLOATING_MENU.margin,
    });
  });
});

describe('FloatingMenuController drag and keys', () => {
  const down = (x: number, y: number): PointerEvent =>
    new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: x, clientY: y });
  const at = (type: string, x: number, y: number): PointerEvent =>
    new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y });

  it('picks the menu up where it is drawn and drops it on the nearest edge', async () => {
    const { controller, state, render } = harness({ kind: 'edge', dock: { edge: 'right', offset: 300 } });
    state.measurable = true;
    await render();
    expect(controller.dragging).toBe(false);
    const from = controller.placement.box ?? { left: 0, top: 0 };
    controller.grip.pointerdown(down(from.left + 10, from.top + 10));
    expect(controller.dragging).toBe(true);
    // Carried down to the bottom of the screen: the bottom edge is where it would land, drawn as a row.
    controller.grip.pointermove(at('pointermove', 400, 780));
    expect(controller.placement.drop).toMatchObject({ kind: 'edge', dock: { edge: 'bottom' } });
    expect(controller.placement.ghost).toMatchObject({ width: SIZE.height, height: SIZE.width });
    controller.grip.pointerup(at('pointerup', 400, 780));
    expect(controller.dragging).toBe(false);
    expect(controller.placement.drop).toBeNull();
    expect(controller.placement.spot).toMatchObject({ kind: 'edge', dock: { edge: 'bottom' } });
    expect(JSON.parse(localStorage.getItem('dev-process-kit:menu:plain') ?? 'null')).toMatchObject({
      kind: 'edge',
      dock: { edge: 'bottom' },
    });
  });

  it('docks with the arrows on the grip, and remembers the dock it lands on', async () => {
    const { controller, state, render } = harness({ kind: 'edge', dock: { edge: 'top', offset: 300 } });
    state.measurable = true;
    await render();
    controller.grip.keydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(controller.placement.spot).toEqual({ kind: 'edge', dock: { edge: 'bottom', offset: 300 } });
    expect(JSON.parse(localStorage.getItem('dev-process-kit:menu:plain') ?? 'null')).toEqual({
      kind: 'edge',
      dock: { edge: 'bottom', offset: 300 },
    });
  });

  // A key the menu does not use belongs to the page, and must not be taken.
  it('leaves a key it does not dock with to the page', async () => {
    const { controller, state, render } = harness({ kind: 'edge', dock: { edge: 'left', offset: 300 } });
    state.measurable = true;
    await render();
    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    controller.grip.keydown(event);
    expect(event.defaultPrevented).toBe(false);
    expect(controller.placement.spot).toEqual({ kind: 'edge', dock: { edge: 'left', offset: 300 } });
  });
});
