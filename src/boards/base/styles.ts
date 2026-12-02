import { css } from 'lit';

import { edgeStyles } from '../../components/diagram/edge/styles';
import { controls, popoverSurface, tokens } from '../../core/theme-styles';
import { chromelessCanvasStyles } from './chrome-styles';

/**
 * Chrome every element with this shell shares, canvas or not: the toolbar
 * rows and the contextual comment trigger. A document-flow
 * component (the kanban) uses this on its own; `canvasStyles` below adds what
 * only a pan/zoom canvas needs.
 */
export const chromeStyles = [
  tokens,
  controls,
  popoverSurface,
  css`
    :host {
      display: block;
      container-type: inline-size;
      /* Cells declare their own alignment; this stops an ancestor's text-align
         (e.g. a centered preview stage) leaking into whichever one does not. */
      text-align: start;
    }

    /* A page-content board fills its host instead of relying on the maximize
       affordance embedded use has. */
    :host([data-dpk-page-content]) {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
    }

    /* On a page-content board the panel frame is the screen edge: square its
       corners, as a maximized panel's already are. */
    :host([data-dpk-page-content]) dpk-dialog-panel {
      flex: 1;
      min-height: 0;
      --dpk-dialog-panel-height: 100%;
      --dpk-dialog-panel-radius: 0;
    }

    .diagram-toolbar-rows {
      flex-shrink: 0;
      /* One fade for the rows the toolbar carries, not one per row. */
      animation: dpk-fade-in var(--dpk-dur) var(--dpk-ease-out);
    }

    /*
     * The board's one control row: the tag chips take the left, the board's own
     * controls sit at the right end. The chips keep a preferred
     * width of their own, so a narrow screen moves the right group to a second
     * line instead of squeezing the chips out of the row.
     */
    .diagram-toolbar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px 10px;
      /* The row keeps a button's height even when it carries only the counts,
         so a board without tag chips does not draw a thinner bar than its
         neighbours. */
      min-height: 40px;
      padding: 6px 12px;
      border-bottom: 1px solid var(--dpk-rule);
      background: linear-gradient(180deg, var(--dpk-paper-raised), var(--dpk-paper));
    }

    .diagram-toolbar dpk-tag-filter {
      flex: 1 1 16rem;
      min-width: 0;
    }

    .diagram-toolbar-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-left: auto;
      justify-content: flex-end;
    }

    /*
     * On a narrow screen the floating menu sits over the screen's top-right
     * corner, where a board's own controls end. Only a board that fills the
     * page is at that corner: an embedded one sits somewhere down the page,
     * where reserving the menu's room would only take width from its row.
     */
    @media (max-width: 720px) {
      :host([data-dpk-page-content]) .diagram-toolbar {
        padding-right: calc(12px + var(--dpk-floating-menu-clearance, 0px));
      }
    }

    /* On a narrow screen the chips take a line of their own, which scrolls sideways (see dpk-tag-filter). */
    @media (max-width: 720px) {
      .diagram-toolbar dpk-tag-filter {
        flex-basis: 100%;
      }
    }

    .diagram-comment-trigger {
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      padding: 5px;
      border: 1px solid var(--dpk-rule-strong);
      border-radius: var(--dpk-radius-sm);
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink-soft);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-xs);
      cursor: pointer;
      opacity: 0;
      pointer-events: none;
      transition:
        opacity var(--dpk-dur-fast) var(--dpk-ease),
        background var(--dpk-dur) var(--dpk-ease),
        color var(--dpk-dur) var(--dpk-ease),
        border-color var(--dpk-dur) var(--dpk-ease),
        box-shadow var(--dpk-dur) var(--dpk-ease),
        transform var(--dpk-dur) var(--dpk-ease-spring);
    }

    .diagram-comment-trigger.is-placed {
      position: absolute;
      z-index: 2;
    }

    .diagram-comment-trigger svg {
      width: 16px;
      height: 16px;
    }

    .diagram-edge-comment {
      overflow: visible;
    }

    .diagram-edge-comment .diagram-comment-trigger {
      margin: 2px;
    }

    :is(.d-node, .d-edge):is(:hover, :focus-within, .is-selected) .diagram-comment-trigger,
    :is(:hover, :focus-visible, .is-selected) + .diagram-comment-trigger,
    .diagram-comment-trigger:is(:hover, :focus-visible, [aria-expanded='true']) {
      opacity: 1;
      pointer-events: auto;
    }

    .diagram-comment-trigger:hover,
    .diagram-comment-trigger:focus-visible {
      color: var(--dpk-accent);
      border-color: var(--dpk-accent);
      background: var(--dpk-accent-soft);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
      transform: translateY(-1px);
    }

    .diagram-comment-trigger:focus-visible {
      outline: none;
      box-shadow: var(--dpk-focus);
    }

    @media (hover: none) {
      .diagram-comment-trigger {
        opacity: 1;
        pointer-events: auto;
      }
    }

    .comment-target {
      font-size: 12px;
      overflow-wrap: anywhere;
    }

    .comment-error {
      margin: 0;
      font-size: 11px;
      color: var(--dpk-accent);
    }
  `,
];

/**
 * The shared edge paint comes first, so a board's own rules after it win where
 * they refine a shared one.
 */
export const canvasStyles = [
  edgeStyles,
  css`
    /* --diagram-height sizes the panel; the canvas takes whatever is left. */
    .diagram {
      --dpk-dialog-panel-height: var(--diagram-height, 560px);
      --dpk-dialog-panel-min-height: 260px;
    }

    /* No fixed height to fall back to when the host is the full screen. */
    :host([data-dpk-page-content]) .diagram {
      --dpk-dialog-panel-height: 100%;
      flex: 1 1 0%;
      min-height: 0;
    }

    .diagram-world {
      position: relative;
      width: 100%;
      height: 100%;
    }

    .diagram-overlay {
      display: contents;
    }

    .diagram-edges {
      position: absolute;
      inset: 0;
      overflow: visible;
      pointer-events: none;
      /* One animation for the whole layer: a plan of four hundred links must
         not cost four hundred animations. */
      animation: dpk-fade-in var(--dpk-dur-slow) var(--dpk-ease-out) backwards;
      animation-delay: calc(var(--dpk-stagger) * 2);
    }

    .diagram-legend {
      position: absolute;
      left: 12px;
      bottom: calc(14px + var(--dpk-dock-overlap, 0px));
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      max-width: calc(100% - 240px);
      padding: 4px 8px;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius-xs);
      background: var(--dpk-glass);
      backdrop-filter: blur(10px);
      box-shadow: var(--dpk-shadow-xs);
      font-size: 11px;
      color: var(--dpk-ink-soft);
      animation: dpk-rise-in var(--dpk-dur) var(--dpk-ease-out) backwards;
      animation-delay: calc(var(--dpk-stagger) * 3);
    }

    .diagram-legend span {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    .diagram-legend i {
      width: 16px;
      border-top: 1.6px solid var(--dpk-rule-strong);
    }

    .diagram-empty,
    .diagram-notice {
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      margin: 0;
      max-width: min(80%, 360px);
      font-size: 12px;
      color: var(--dpk-ink-faint);
      text-align: center;
      pointer-events: none;
      /* Fade only: their own transform centers them, so a moving entrance would
       knock them off the canvas middle. */
      animation: dpk-fade-in var(--dpk-dur-slow) var(--dpk-ease-out) backwards;
      animation-delay: calc(var(--dpk-stagger) * 2);
    }

    .diagram-empty {
      padding: 16px 26px;
      border: 1.5px dashed var(--dpk-rule-strong);
      border-radius: var(--dpk-radius);
      background: color-mix(in srgb, var(--dpk-paper-raised) 55%, transparent);
    }

    .diagram-notice {
      pointer-events: auto;
      padding: 12px 16px 12px 19px;
      border: 1px solid color-mix(in srgb, var(--dpk-danger) 35%, transparent);
      border-radius: var(--dpk-radius);
      background: linear-gradient(90deg, var(--dpk-danger) 0 3px, transparent 3px), var(--dpk-danger-soft);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow);
      color: var(--dpk-ink-soft);
      text-align: left;
    }

    .diagram-notice p {
      margin: 0 0 9px;
    }

    .d-node {
      position: absolute;
      cursor: pointer;
      transition:
        opacity var(--dpk-dur-fast) var(--dpk-ease),
        border-color var(--dpk-dur) var(--dpk-ease),
        box-shadow var(--dpk-dur) var(--dpk-ease),
        background var(--dpk-dur) var(--dpk-ease),
        transform var(--dpk-dur) var(--dpk-ease);
    }

    /* :where() on purpose: a board that gives its own node a bigger gesture
   keeps it. */
    :where(.d-node):hover:not(.is-dragging) {
      transform: translateY(var(--dpk-lift));
    }

    .d-node.is-dimmed,
    .d-edge.is-dimmed {
      opacity: 0.26;
    }

    .d-node.is-dragging {
      cursor: grabbing;
      transition: none;
      z-index: 3;
    }

    .d-edge {
      outline: none;
      cursor: pointer;
    }

    /* The line colour a board does not name. The zero-specificity selector
       keeps it under every colour a board sets, including the one below: a
       board's kind is one class more than nothing, a state one more than a
       kind. */
    :where(.d-edge) {
      --d-edge-line: var(--dpk-rule-strong);
    }

    /* The hit area, not the <g>, takes focus: the UA's default ring would
   outline the whole route's bounding box instead of the line. */
    .d-edge-hit {
      outline: none;
      fill: none;
      stroke: transparent;
      stroke-width: 16;
      pointer-events: stroke;
      cursor: pointer;
    }

    /* Boards colour the line and its glyphs with --d-edge-line. */
    .d-edge-path {
      fill: none;
      stroke: var(--d-edge-line);
      stroke-width: 1.5;
      stroke-linejoin: round;
      stroke-linecap: round;
      transition:
        stroke var(--dpk-dur) var(--dpk-ease),
        stroke-width var(--dpk-dur) var(--dpk-ease);
    }

    /* One colour for a selected edge in every board. The line, its glyphs and
       its flow all read --d-edge-line, so no board restates the stroke. */
    .d-edge.is-selected,
    .d-edge:has(.d-edge-hit:focus-visible) {
      --d-edge-line: var(--d-edge-selected-line, var(--dpk-ink));
    }

    .d-edge.is-selected .d-edge-path,
    .d-edge:has(.d-edge-hit:focus-visible) .d-edge-path {
      stroke-width: 2.6;
    }

    .d-edge:has(.d-edge-hit:focus-visible) .d-edge-hit {
      stroke: var(--dpk-blue-soft);
    }

    .d-edge-label {
      font-size: 9.5px;
      fill: var(--dpk-ink-faint);
      paint-order: stroke;
      stroke: var(--dpk-paper-raised);
      stroke-width: 5px;
      stroke-linejoin: round;
    }

    .d-edge-label.is-dimmed {
      opacity: 0.3;
    }
  `,
];

/**
 * Shared diagram chrome on top of the panel (a canvas) and tag filter elements:
 * the world, legend, empty state and the contextual comment trigger and
 * composer. Components add their own node/edge styling on top and only
 * use the `.is-*` state classes defined here.
 */
export const diagramStyles = [...chromeStyles, ...canvasStyles, chromelessCanvasStyles];
