import type { ReactiveController, ReactiveControllerHost } from 'lit';

import { defaultJsonStore, memoryJsonStore, type JsonStore } from '../../../lib/dom/json-store';
import {
  draggedSidebarWidth,
  keyedSidebarWidth,
  parseSidebarWidth,
  SIDEBAR_WIDTH,
  type SidebarBounds,
  type SidebarDrag,
  type SidebarSide,
} from './model';

/**
 * The width is the reader's taste, but a navigation list and a right-hand rail
 * call for different widths.
 */
const storageKey = (key: string): string => `dev-process-kit:sidebar-width:${key}`;

type DragState = { readonly kind: 'idle' } | ({ readonly kind: 'dragging'; readonly pointerId: number } & SidebarDrag);

const IDLE: DragState = { kind: 'idle' };

export type SidebarEdgeHandlers = {
  readonly pointerdown: (event: PointerEvent) => void;
  readonly pointermove: (event: PointerEvent) => void;
  readonly pointerup: (event: PointerEvent) => void;
  readonly pointercancel: (event: PointerEvent) => void;
  readonly lostpointercapture: (event: PointerEvent) => void;
  readonly keydown: (event: KeyboardEvent) => void;
  readonly dblclick: () => void;
};

export type SidebarResizeOptions = {
  /** Read on first connect: `null` keeps the width to this page load. */
  readonly persistKey: () => string | null;
  readonly side: () => SidebarSide;
  readonly defaultWidth: () => number;
  readonly bounds?: SidebarBounds;
};

export class SidebarResizeController implements ReactiveController {
  readonly #host: ReactiveControllerHost;
  readonly #options: SidebarResizeOptions;
  #store: JsonStore<number> | null = null;
  #key = '';
  #preference: number | null = null;
  #drag: DragState = IDLE;
  #windowListening = false;

  constructor(host: ReactiveControllerHost, options: SidebarResizeOptions) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  hostConnected(): void {
    if (this.#store !== null) return;
    const key = this.#options.persistKey();
    const parse = (value: unknown): number | null => parseSidebarWidth(value, this.#bounds);
    this.#store = key === null ? memoryJsonStore(parse) : defaultJsonStore(parse);
    this.#key = storageKey(key ?? '');
    this.#preference = this.#store.read(this.#key);
  }

  hostDisconnected(): void {
    this.#stopWindowDrag();
    this.#drag = IDLE;
  }

  get #bounds(): SidebarBounds {
    return this.#options.bounds ?? SIDEBAR_WIDTH;
  }

  get width(): number {
    return this.#preference ?? this.#options.defaultWidth();
  }

  get dragging(): boolean {
    return this.#drag.kind === 'dragging';
  }

  readonly handlers: SidebarEdgeHandlers = {
    pointerdown: (event) => {
      if (event.button !== 0) return;
      // Keeps the press from starting a text selection across the page.
      event.preventDefault();
      if (event.currentTarget instanceof Element) {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Window-level listeners keep the drag alive when capture is unavailable.
        }
      }
      this.#drag = {
        kind: 'dragging',
        pointerId: event.pointerId,
        side: this.#options.side(),
        startX: event.clientX,
        startWidth: this.width,
      };
      this.#listenWindowDrag();
      this.#host.requestUpdate();
    },
    pointermove: (event) => this.#onPointerMove(event),
    pointerup: (event) => this.#endDrag(event),
    pointercancel: (event) => this.#endDrag(event),
    lostpointercapture: (event) => this.#endDrag(event),
    keydown: (event) => {
      const next = keyedSidebarWidth(this.width, this.#options.side(), event, this.#bounds);
      if (next === null) return;
      event.preventDefault();
      this.#show(next);
      this.#save();
    },
    dblclick: () => {
      this.#show(this.#options.defaultWidth());
      this.#save();
    },
  };

  readonly #onWindowPointerMove = (event: PointerEvent): void => {
    this.#onPointerMove(event);
  };

  readonly #onWindowPointerEnd = (event: PointerEvent): void => {
    this.#endDrag(event);
  };

  readonly #onWindowBlur = (): void => {
    this.#endDrag();
  };

  #onPointerMove(event: PointerEvent): void {
    const drag = this.#drag;
    if (drag.kind !== 'dragging' || drag.pointerId !== event.pointerId) return;
    this.#show(draggedSidebarWidth(drag, event.clientX, this.#bounds));
  }

  #listenWindowDrag(): void {
    if (this.#windowListening) return;
    this.#windowListening = true;
    window.addEventListener('pointermove', this.#onWindowPointerMove);
    window.addEventListener('pointerup', this.#onWindowPointerEnd);
    window.addEventListener('pointercancel', this.#onWindowPointerEnd);
    window.addEventListener('blur', this.#onWindowBlur);
  }

  #stopWindowDrag(): void {
    if (!this.#windowListening) return;
    this.#windowListening = false;
    window.removeEventListener('pointermove', this.#onWindowPointerMove);
    window.removeEventListener('pointerup', this.#onWindowPointerEnd);
    window.removeEventListener('pointercancel', this.#onWindowPointerEnd);
    window.removeEventListener('blur', this.#onWindowBlur);
  }

  #endDrag(event?: PointerEvent): void {
    const drag = this.#drag;
    if (drag.kind !== 'dragging') return;
    if (event !== undefined && drag.pointerId !== event.pointerId) return;
    this.#drag = IDLE;
    this.#stopWindowDrag();
    this.#save();
    this.#host.requestUpdate();
  }

  /** Landing on the default keeps no preference, so the layout's default applies again. */
  #show(width: number): void {
    const next = width === this.#options.defaultWidth() ? null : width;
    if (next === this.#preference) return;
    this.#preference = next;
    this.#host.requestUpdate();
  }

  #save(): void {
    if (this.#preference === null) this.#store?.remove(this.#key);
    else this.#store?.write(this.#key, this.#preference);
  }
}
