/**
 * The spot belongs to the reader, not to the page: it is never part of the
 * draft, and it outlives the page in LocalStorage unless the page keeps its
 * state in memory or turns storage off.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';

import { defaultJsonStore, memoryJsonStore, type JsonStore } from '../../lib/dom/json-store';
import {
  clampMenuDock,
  draggedMenuBox,
  droppedMenuSpot,
  FLOATING_MENU,
  keyedMenuSpot,
  measuredMenu,
  menuGhostOf,
  menuPlacedAt,
  menuRowWidth,
  menuSlotOf,
  parseMenuSpot,
  restingMenuBox,
  restingMenuInsets,
  spotOrientation,
  HEADER_SPOT,
  type MenuArea,
  type MenuBox,
  type MenuDrag,
  type MenuOrientation,
  type MenuPlacement,
  type MeasuredRect,
  type MenuSize,
  type MenuSpot,
} from './floating-menu';

const storageKey = (key: string): string => `dev-process-kit:menu:${key}`;

/** Not measurable yet: it still docks, by the edge alone. */
const menuSizeOf = (rect: MeasuredRect | null): MenuSize =>
  rect === null ? { width: 0, height: 0 } : { width: rect.width, height: rect.height };

type DragState =
  | { readonly kind: 'idle' }
  | {
      readonly kind: 'dragging';
      readonly pointerId: number;
      readonly drag: MenuDrag;
      /** The menu's size as the drag started, which is the orientation it is carried in. */
      readonly size: MenuSize;
      readonly orientation: MenuOrientation;
      readonly box: MenuBox;
    };

const IDLE: DragState = { kind: 'idle' };

/**
 * Kept so a surface whose geometry never settles cannot spin: it is forgotten as
 * soon as the menu is drawn where the state would draw it.
 */
type Correction = 'none' | 'unmeasurable' | 'misplaced';

type Screen = {
  readonly rect: MeasuredRect | null;
  readonly slot: MeasuredRect | null;
  readonly area: MenuArea;
};

export type FloatingMenuGripHandlers = {
  readonly pointerdown: (event: PointerEvent) => void;
  readonly pointermove: (event: PointerEvent) => void;
  readonly pointerup: (event: PointerEvent) => void;
  readonly pointercancel: (event: PointerEvent) => void;
  /** The browser can take the capture back (focus lost, gesture cancelled). */
  readonly lostpointercapture: (event: PointerEvent) => void;
  readonly keydown: (event: KeyboardEvent) => void;
};

export type FloatingMenuOptions = {
  readonly surface: () => HTMLElement | null;
  /**
   * One that is not laid out (a narrow screen hides it) leaves a header spot at
   * its fallback edge.
   */
  readonly header: () => HTMLElement | null;
  readonly area: () => MenuArea;
  /** Read on connect: `null` keeps the spot to this page load. */
  readonly persistKey: () => string | null;
};

export class FloatingMenuController implements ReactiveController {
  readonly #host: ReactiveControllerHost;
  readonly #options: FloatingMenuOptions;
  #store: JsonStore<MenuSpot> | null = null;
  #key = '';
  #spot: MenuSpot | null = null;
  #drag: DragState = IDLE;
  #correction: Correction = 'none';
  readonly #observer: ResizeObserver | null =
    typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.#host.requestUpdate());
  #observed: HTMLElement | null = null;

  constructor(host: ReactiveControllerHost, options: FloatingMenuOptions) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  hostConnected(): void {
    if (this.#store === null) {
      const key = this.#options.persistKey();
      this.#store = key === null ? memoryJsonStore(parseMenuSpot) : defaultJsonStore(parseMenuSpot);
      this.#key = storageKey(key ?? '');
      this.#spot = this.#store.read(this.#key) ?? FLOATING_MENU.default;
    }
    // A narrower window may leave the menu outside the room it has, so it is re-clamped.
    if (typeof window !== 'undefined') window.addEventListener('resize', this.#onResize);
  }

  hostDisconnected(): void {
    this.#drag = IDLE;
    this.#observer?.disconnect();
    this.#observed = null;
    if (typeof window !== 'undefined') window.removeEventListener('resize', this.#onResize);
  }

  /**
   * A render is placed by the size measured before it, so a spot the menu has
   * just moved to needs one more render. It is asked for only while the menu is
   * drawn somewhere else than this state would draw it, and once even before the
   * menu can be measured, or a page whose layout settles after its first render
   * would never ask for the render that places it.
   */
  hostUpdated(): void {
    this.#observe(this.#options.surface());
    const screen = this.#screen();
    const box = this.#boxOf(this.#resolved(screen), screen);
    if (screen.rect !== null && box !== null && menuPlacedAt(screen.rect, box)) {
      this.#correction = 'none';
      return;
    }
    const asked: Correction = screen.rect === null ? 'unmeasurable' : 'misplaced';
    if (this.#correction === asked) return;
    this.#correction = asked;
    // Asked for once this update has finished: an update requested from
    // `hostUpdated` is scheduled inside the update that is completing, which Lit
    // reports as an inefficient change-in-update.
    queueMicrotask(() => this.#host.requestUpdate());
  }

  get placement(): MenuPlacement {
    const screen = this.#screen();
    const spot = this.#resolved(screen);
    const drag = this.#drag;
    const drop =
      drag.kind === 'dragging' ? droppedMenuSpot(drag.box, drag.size, screen.area, screen.slot !== null) : null;
    const ghost =
      drag.kind === 'dragging' && drop?.kind === 'edge'
        ? menuGhostOf(drop.dock, drag.size, drag.orientation, screen.area)
        : null;
    // The slot holds open the room of the menu lying as one row, whichever way it
    // lies now; while it is carried, the room it had as the drag started, so the
    // header does not shift.
    const size = drag.kind === 'dragging' ? drag.size : screen.rect;
    const width = size === null ? null : menuRowWidth(size);
    return {
      spot,
      box: this.#boxOf(spot, screen),
      insets: restingMenuInsets(spot, screen.slot, screen.area),
      drop,
      ghost,
      slot: menuSlotOf(spot, drop, width),
    };
  }

  get dragging(): boolean {
    return this.#drag.kind === 'dragging';
  }

  readonly toHeader = (): void => {
    this.#spot = HEADER_SPOT;
    this.#save();
    this.#host.requestUpdate();
  };

  readonly grip: FloatingMenuGripHandlers = {
    pointerdown: (event) => {
      if (event.button !== 0) return;
      // Keeps focus and the page's own click behaviour out of a drag of the menu.
      event.preventDefault();
      if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId);
      // Carried from where it is drawn, which is its spot until the pointer moves it.
      const screen = this.#screen();
      const spot = this.#resolved(screen);
      const size = menuSizeOf(screen.rect);
      const box =
        screen.rect === null
          ? restingMenuBox(spot, screen.slot, size, screen.area)
          : { left: screen.rect.left, top: screen.rect.top };
      this.#drag = {
        kind: 'dragging',
        pointerId: event.pointerId,
        drag: { startX: event.clientX, startY: event.clientY, box },
        size,
        orientation: spotOrientation(spot),
        box,
      };
      this.#host.requestUpdate();
    },
    pointermove: (event) => {
      const drag = this.#drag;
      if (drag.kind !== 'dragging' || drag.pointerId !== event.pointerId) return;
      this.#drag = { ...drag, box: draggedMenuBox(drag.drag, event.clientX, event.clientY) };
      this.#host.requestUpdate();
    },
    pointerup: (event) => this.#endDrag(event, event),
    pointercancel: (event) => this.#endDrag(event, event),
    // No last position: the menu lands where the box it was last carried to would.
    lostpointercapture: (event) => this.#endDrag(event, null),
    keydown: (event) => {
      const screen = this.#screen();
      const next = keyedMenuSpot(
        this.#resolved(screen),
        event,
        menuSizeOf(screen.rect),
        screen.area,
        screen.slot !== null,
      );
      if (next === null) return;
      event.preventDefault();
      this.#spot = next;
      this.#save();
      this.#host.requestUpdate();
    },
  };

  readonly #onResize = (): void => {
    this.#host.requestUpdate();
  };

  #endDrag(event: PointerEvent, at: { readonly clientX: number; readonly clientY: number } | null): void {
    const drag = this.#drag;
    if (drag.kind !== 'dragging' || drag.pointerId !== event.pointerId) return;
    this.#drag = IDLE;
    const screen = this.#screen();
    const box = at === null ? drag.box : draggedMenuBox(drag.drag, at.clientX, at.clientY);
    this.#spot = droppedMenuSpot(box, drag.size, screen.area, screen.slot !== null);
    this.#save();
    this.#host.requestUpdate();
  }

  /** Written once the gesture is over, not on every pointer move. */
  #save(): void {
    if (this.#spot !== null) this.#store?.write(this.#key, this.#spot);
  }

  #screen(): Screen {
    const surface = this.#options.surface();
    const header = this.#options.header();
    return {
      rect: surface === null ? null : measuredMenu(surface),
      slot: header === null ? null : measuredMenu(header),
      area: this.#options.area(),
    };
  }

  /**
   * The menu's first size arrives with the page's layout, after the render that
   * drew it, so the observer is what asks for the render that places the menu by
   * a measurement at all.
   */
  #observe(surface: HTMLElement | null): void {
    if (surface === this.#observed) return;
    if (this.#observed !== null) this.#observer?.unobserve(this.#observed);
    this.#observed = surface;
    // Its border box: the pill it becomes while carried differs only in padding.
    if (surface !== null) this.#observer?.observe(surface, { box: 'border-box' });
  }

  #resolved({ rect, slot, area }: Screen): MenuSpot {
    const spot = this.#spot ?? FLOATING_MENU.default;
    if (spot.kind === 'header' && slot !== null) return spot;
    const dock = spot.kind === 'edge' ? spot.dock : FLOATING_MENU.fallback;
    return { kind: 'edge', dock: clampMenuDock(dock, menuSizeOf(rect), area) };
  }

  #boxOf(spot: MenuSpot, { rect, slot, area }: Screen): MenuBox | null {
    const drag = this.#drag;
    if (drag.kind === 'dragging') return drag.box;
    return rect === null ? null : restingMenuBox(spot, slot, rect, area);
  }
}
