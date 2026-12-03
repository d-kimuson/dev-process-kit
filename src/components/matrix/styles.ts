import { css } from 'lit';

export const matrixStyles = css`
  :host {
    display: block;
    --dpk-matrix-row-head-width: 140px;
    --dpk-matrix-column-width: minmax(180px, 240px);
    --dpk-matrix-dock-clearance: 0px;
    /* A host with its own fully-styled head content (a raised band, say) sets
       this to 0 on its own \`<dpk-matrix>\` rather than fight the padding from
       outside the shadow root; the cell pad has no such escape hatch yet, since
       every host so far wants it. */
    --dpk-matrix-head-pad: 10px;
    --dpk-matrix-cell-pad: 10px;
    --dpk-matrix-grip-span: 22px;
  }
  /* The scroll frame fills the host a fill layout gave a height to, so the
     grid scrolls inside it instead of spilling out of it: a frame taller than
     its host would push the whole page into scrolling under a board that was
     supposed to scroll itself, taking anything pinned to the page's bottom
     edge with it. A host whose own height is its content keeps that height
     (a percentage against an automatic height resolves to the content's). */
  .matrix-scroll {
    min-width: 0;
    max-width: 100%;
    height: 100%;
    overflow: auto;
    overscroll-behavior-x: contain;
    border: 1px solid var(--dpk-rule);
    border-radius: var(--dpk-radius-lg);
    background: var(--dpk-paper-sunken);
    box-shadow: var(--dpk-shadow);
  }
  .matrix-grid {
    display: grid;
    gap: 0;
    min-width: max-content;
    padding-bottom: var(--dpk-matrix-dock-clearance);
  }
  .matrix-row {
    display: grid;
    grid-template-columns: var(--dpk-matrix-row-head-width) repeat(var(--matrix-cols), var(--dpk-matrix-column-width));
  }
  /*
   * The floating menu floats over the page's right edge, so the grid scrolls its
   * last column clear of it: a margin on the row's last cell widens the row, and
   * the margin is room the scroll reaches rather than padding it drops.
   */
  .matrix-row > :last-child {
    margin-inline-end: var(--dpk-floating-menu-clearance, 0px);
  }
  .matrix-row + .matrix-row {
    border-top: 1px solid var(--dpk-rule);
  }

  .matrix-head {
    position: sticky;
    top: 0;
    z-index: 3;
    border-bottom: 1px solid var(--dpk-rule-strong);
    box-shadow: 0 8px 14px -12px var(--dpk-shade-3);
  }

  /* Opaque: a row's head is taller than its label, so a cell scrolled under it must not show through. */
  .matrix-corner,
  .matrix-row-head {
    position: sticky;
    left: 0;
    z-index: 2;
    padding: var(--dpk-matrix-head-pad);
    background: var(--dpk-paper-sunken);
    box-shadow: 1px 0 0 var(--dpk-rule);
  }

  .matrix-col-head,
  .matrix-sub-head {
    padding: var(--dpk-matrix-head-pad);
    background: var(--dpk-paper-sunken);
    border-left: 1px solid var(--dpk-rule);
  }

  .matrix-row-head,
  .matrix-col-head,
  .matrix-sub-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .matrix-row-head ::slotted(*),
  .matrix-col-head ::slotted(*),
  .matrix-sub-head ::slotted(*) {
    flex: 1 1 auto;
    min-width: 0;
  }
  /* The grip is the component's and the surface the host's: slotted content bleeds left by the grip span and pads it back, so the host's background runs under the grip. */
  .matrix-row-head[draggable='true'] ::slotted(*),
  .matrix-col-head[draggable='true'] ::slotted(*),
  .matrix-sub-head[draggable='true'] ::slotted(*) {
    margin-inline-start: calc(-1 * var(--dpk-matrix-grip-span));
    padding-inline-start: var(--dpk-matrix-grip-span);
  }

  .matrix-grip {
    position: relative;
    z-index: 1;
    flex: none;
    display: inline-flex;
    color: var(--dpk-ink-faint);
    transition: color 140ms ease;
  }
  .matrix-grip svg {
    display: block;
    width: 14px;
    height: 14px;
  }
  .matrix-row-head:hover .matrix-grip,
  .matrix-col-head:hover .matrix-grip,
  .matrix-sub-head:hover .matrix-grip {
    color: var(--dpk-blue);
  }
  .matrix-cell {
    display: grid;
    background: var(--dpk-dots), var(--dpk-paper-sunken);
    border-left: 1px solid var(--dpk-rule);
    border-top: 1px solid var(--dpk-rule);
  }
  .matrix-cell ::slotted(*) {
    box-sizing: border-box;
    padding: var(--dpk-matrix-cell-pad);
  }

  .matrix-row-head[draggable='true'] {
    cursor: grab;
    -webkit-user-select: none;
    user-select: none;
  }
  .matrix-row-head[draggable='true']:active {
    cursor: grabbing;
  }
  .matrix-row[data-draggable='true'] {
    cursor: grab;
  }
  .matrix-row[data-draggable='true']:active {
    cursor: grabbing;
  }
  /*
   * Dragging state: entire row fades. Never disable pointer events on the
   * source here: Lit applies this state in the microtask right after
   * dragstart, and Blink then re-hit-tests the pointer and aborts the drag
   * when the source is no longer under it.
   */
  .matrix-row[data-row-dragging='true'] {
    opacity: 0.45;
  }
  .matrix-row[data-row-drop='true'] {
    outline: 2px dashed var(--dpk-blue);
    outline-offset: -2px;
  }

  .matrix-col-head[draggable='true'],
  .matrix-sub-head[draggable='true'] {
    cursor: grab;
    -webkit-user-select: none;
    user-select: none;
  }
  .matrix-col-head[draggable='true']:active,
  .matrix-sub-head[draggable='true']:active {
    cursor: grabbing;
  }
  .matrix-col-head[data-col-dragging='true'],
  .matrix-sub-head[data-col-dragging='true'],
  .matrix-cell[data-col-dragging='true'] {
    opacity: 0.45;
  }
  .matrix-col-head:is([data-col-drop='column'], [data-col-drop='subColumn']),
  .matrix-sub-head:is([data-col-drop='column'], [data-col-drop='subColumn']),
  .matrix-cell:is([data-col-drop='column'], [data-col-drop='subColumn']) {
    --matrix-col-left: 2px;
    --matrix-col-right: 2px;
    --matrix-col-top: 0px;
    box-shadow:
      inset var(--matrix-col-left) 0 0 var(--dpk-blue),
      inset calc(var(--matrix-col-right) * -1) 0 0 var(--dpk-blue),
      inset 0 var(--matrix-col-top) 0 var(--dpk-blue);
  }
  [data-col-drop='column'][data-sub-edge]:not([data-sub-edge~='first']) {
    --matrix-col-left: 0px;
  }
  [data-col-drop='column'][data-sub-edge]:not([data-sub-edge~='last']) {
    --matrix-col-right: 0px;
  }
  .matrix-col-head[data-col-drop='column'],
  .matrix-sub-head[data-col-drop='subColumn'] {
    --matrix-col-top: 2px;
  }
  .matrix-cell:is([data-col-drop='column'], [data-col-drop='subColumn']) {
    background: linear-gradient(var(--dpk-blue-soft), var(--dpk-blue-soft)), var(--dpk-dots), var(--dpk-paper-sunken);
  }
  .matrix-col-head:is([data-col-drop='column'], [data-col-drop='subColumn']),
  .matrix-sub-head:is([data-col-drop='column'], [data-col-drop='subColumn']) {
    background-image: linear-gradient(var(--dpk-blue-soft), var(--dpk-blue-soft));
  }
`;
