/**
 * The review's sections come last, so the review opens right under the menu's
 * other controls.
 */
import { css, html, nothing, type TemplateResult } from 'lit';

import type { CoreMessages } from '../messages';

import { iconArrowUpToLine, iconGrip, iconGripHorizontal } from '../icons';
import {
  spotOrientation,
  type MenuGhost,
  type MenuInset,
  type MenuOrientation,
  type MenuPlacement,
} from './floating-menu';

export type FloatingMenuPlacement = MenuPlacement;

export type FloatingMenuContents = {
  readonly undoRedo: TemplateResult;
  readonly review: TemplateResult;
  readonly checkMode: TemplateResult;
  readonly notices: TemplateResult | typeof nothing;
};

export type FloatingMenuIntents = {
  readonly grip: {
    readonly pointerdown: (event: PointerEvent) => void;
    readonly pointermove: (event: PointerEvent) => void;
    readonly pointerup: (event: PointerEvent) => void;
    readonly pointercancel: (event: PointerEvent) => void;
    readonly lostpointercapture: (event: PointerEvent) => void;
    readonly keydown: (event: KeyboardEvent) => void;
  };
};

export type FloatingMenuSlotIntents = {
  readonly toHeader: () => void;
};

/**
 * The grip is a real button, so the menu's position is reachable with the arrow
 * keys and Home/End without a drag. The menu is drawn at the reader's dock from
 * the first render, by the dock's own insets, so it never waits for a
 * measurement to become visible.
 */
export const renderFloatingMenu = (
  m: CoreMessages,
  placement: FloatingMenuPlacement,
  contents: FloatingMenuContents,
  intents: FloatingMenuIntents,
  dragging: boolean,
): TemplateResult => {
  const orientation = spotOrientation(placement.spot);
  const box = placement.box;
  return html`${renderMenuGhost(placement.ghost)}
    <div
      class="dpk-floating-menu"
      data-edge=${placement.spot.kind === 'header' ? 'header' : placement.spot.dock.edge}
      data-orientation=${orientation}
      ?data-dragging=${dragging}
      style=${box === null ? insetStyle(placement.insets) : `left: ${box.left}px; top: ${box.top}px`}
      role="group"
      aria-label=${m.menu}
    >
      <button
        class="dpk-chrome-action dpk-menu-grip"
        type="button"
        aria-label=${m.menuMove}
        data-tooltip=${m.menuMove}
        @pointerdown=${intents.grip.pointerdown}
        @pointermove=${intents.grip.pointermove}
        @pointerup=${intents.grip.pointerup}
        @pointercancel=${intents.grip.pointercancel}
        @lostpointercapture=${intents.grip.lostpointercapture}
        @keydown=${intents.grip.keydown}
      >
        ${orientation === 'horizontal' ? iconGripHorizontal() : iconGrip()}
      </button>
      ${contents.undoRedo} ${separator(orientation)}
      <div class="dpk-menu-tools">${contents.checkMode} ${contents.notices}</div>
      ${separator(orientation)} ${contents.review}
    </div>`;
};

/**
 * While the menu is in the header it is the room the menu takes: the menu stays
 * in the overlay, so a drag keeps its pointer capture. Its width does not change
 * under a drag, so neither does the header.
 */
export const renderFloatingMenuSlot = (
  m: CoreMessages,
  placement: FloatingMenuPlacement,
  intents: FloatingMenuSlotIntents,
): TemplateResult => {
  const slot = placement.slot;
  if (slot.kind === 'return')
    return html`<button
      class="dpk-chrome-action dpk-menu-slot dpk-menu-return"
      type="button"
      data-drop=${slot.drop}
      aria-label=${m.menuReturn}
      data-tooltip=${m.menuReturn}
      @click=${intents.toHeader}
    >
      ${iconArrowUpToLine()}
    </button>`;
  return html`<div
    class="dpk-menu-slot"
    data-drop=${slot.drop}
    style=${slot.width === null ? '' : `width: ${slot.width}px`}
    aria-hidden="true"
  ></div>`;
};

const renderMenuGhost = (ghost: MenuGhost | null): TemplateResult | typeof nothing =>
  ghost === null
    ? nothing
    : html`<div
        class="dpk-menu-drop"
        style="left: ${ghost.left}px; top: ${ghost.top}px; width: ${ghost.width}px; height: ${ghost.height}px"
        aria-hidden="true"
      ></div>`;

const insetStyle = (insets: readonly MenuInset[]): string =>
  insets.map(({ side, value }) => `${side}: ${value}px`).join('; ');

const separator = (orientation: MenuOrientation): TemplateResult =>
  orientation === 'horizontal'
    ? html`<span class="dpk-menu-separator" role="separator" aria-orientation="vertical"></span>`
    : html`<span class="dpk-menu-separator" role="separator" aria-orientation="horizontal"></span>`;

/**
 * The header row and the hand-off dock are the two other fixed surfaces, so the
 * menu keeps clear of both by its own margin and by the area the controller
 * measures.
 */
export const floatingMenuStyles = css`
  .dpk-floating-menu {
    position: fixed;
    z-index: 50;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: var(--dpk-radius-lg);
    background: var(--dpk-glass);
    backdrop-filter: saturate(1.6) blur(14px);
    box-shadow: var(--dpk-bevel), var(--dpk-shadow-lg);
    /* A reader with no position yet sees it appear, not slide in from somewhere. */
    animation: dpk-scale-in 160ms var(--dpk-ease);
    /* A drag must not select the page's text under the pointer. */
    user-select: none;
  }

  .dpk-floating-menu[data-orientation='vertical'] {
    flex-direction: column;
  }

  .dpk-floating-menu[data-dragging] {
    cursor: grabbing;
    box-shadow:
      var(--dpk-bevel),
      var(--dpk-shadow-lg),
      0 18px 40px -18px var(--dpk-shade-3);
  }

  .dpk-floating-menu[data-edge='header']:not([data-dragging]) {
    padding: 0;
    border-width: 0;
    background: transparent;
    backdrop-filter: none;
    box-shadow: none;
    animation: none;
  }

  /* Its width is not animated: the menu is drawn where the slot is, measured
     after each render. */
  .dpk-menu-slot {
    flex: none;
    height: 32px;
    border-radius: var(--dpk-radius-lg);
    outline: 1.5px dashed transparent;
    outline-offset: 3px;
    transition:
      outline-color 160ms var(--dpk-ease),
      background-color 160ms var(--dpk-ease),
      color 160ms var(--dpk-ease);
  }

  .dpk-menu-slot[data-drop='offered'] {
    outline-color: color-mix(in srgb, var(--dpk-blue) 70%, transparent);
    border-color: color-mix(in srgb, var(--dpk-blue) 45%, transparent);
    background: var(--dpk-blue-soft);
    color: var(--dpk-blue);
  }

  .dpk-menu-slot[data-drop='targeted'] {
    outline-style: solid;
    outline-color: var(--dpk-blue);
    border-color: var(--dpk-blue);
    background: color-mix(in srgb, var(--dpk-blue) 22%, transparent);
    color: var(--dpk-blue);
  }

  .dpk-menu-drop {
    position: fixed;
    z-index: 49;
    box-sizing: border-box;
    border: 1.5px dashed var(--dpk-blue);
    border-radius: var(--dpk-radius-lg);
    background: color-mix(in srgb, var(--dpk-blue-soft) 70%, transparent);
    pointer-events: none;
  }

  .dpk-floating-menu .dpk-menu-grip {
    cursor: grab;
    border-style: dashed;
    color: var(--dpk-ink-faint);
    box-shadow: none;
    background: transparent;
  }

  .dpk-floating-menu .dpk-menu-grip:hover {
    color: var(--dpk-ink-soft);
    transform: none;
    box-shadow: none;
  }

  .dpk-floating-menu[data-dragging] .dpk-menu-grip {
    cursor: grabbing;
  }

  .dpk-floating-menu[data-edge='bottom'] .dpk-chrome-action[data-tooltip]::after {
    top: auto;
    bottom: calc(100% + 8px);
  }

  .dpk-floating-menu[data-orientation='vertical'] .dpk-chrome-action[data-tooltip]::after {
    right: auto;
    left: calc(100% + 8px);
    top: 0;
  }

  .dpk-menu-separator {
    flex: none;
    align-self: stretch;
    width: 1px;
    margin: 2px;
    background: var(--dpk-rule);
  }

  .dpk-floating-menu[data-orientation='vertical'] .dpk-menu-separator {
    width: auto;
    height: 1px;
    margin: 2px 4px;
  }

  .dpk-menu-tools {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .dpk-floating-menu[data-orientation='vertical'] .dpk-undo-redo,
  .dpk-floating-menu[data-orientation='vertical'] .dpk-review-toggles,
  .dpk-floating-menu[data-orientation='vertical'] .dpk-menu-tools {
    flex-direction: column;
  }

  @media (max-width: 720px) {
    .dpk-floating-menu {
      max-width: calc(100vw - 24px);
    }

    /* A narrow header has no row to spare: a menu kept in it falls back to its edge. */
    .dpk-menu-slot {
      display: none;
    }
  }
`;
