import { css } from 'lit';

/** Board chrome of `<dpk-view-usm>`: table, headers, rows, cells. Cards style themselves. */
export const usmStyles = css`
  :host {
    --dpk-usm-accent: var(--dpk-blue);
  }
  /*
   * A wide table must scroll inside itself and never widen the template shell.
   * It scrolls both ways so the backbone can stick to its top and the
   * milestone column to its left: a box that scrolls only sideways still
   * becomes the sticky ancestor, and its top would never move. It takes the
   * height left under the board head (tabs and toolbar), down to the page's
   * bottom edge: the hand-off dock floats over its corner, and the map's own
   * padding lets the last row scroll clear of it, so the page body keeps no
   * second clearance under it.
   *
   * The map's row is the space that is actually left, never a fixed minimum:
   * a floor taller than what remains would push the map's last rows off screen,
   * with nothing left to scroll them into view. The map itself scrolls; it does
   * not need to be tall.
   */
  .dpk-main-body:has(> dpk-matrix) {
    flex: 1 1 0;
    min-height: 0;
    grid-template-rows: auto minmax(0, 1fr);
    padding-bottom: 16px;
  }
  /* The grid, its scroll, its sticky head and lead column are \`<dpk-matrix>\`'s
     own; this only wires the hand-off dock's clearance through to matrix's
     own variable, which it does not otherwise know about. Every head here
     (\`.corner\`, \`.act-head\`, \`.col-head\`, \`.row-lead\`) already carries its
     own full padding, so matrix's own generic head padding is kept to a
     small edge buffer rather than stack a second full inset around each
     one — just enough room that a grip never sits flush against the
     column/row rule it's next to, the way every head had before this board
     moved its padding onto \`<dpk-matrix>\`; the cell keeps matrix's own
     padding and paper surface, now that \`.cell\` no longer sets either
     itself. */
  dpk-matrix {
    --dpk-matrix-dock-clearance: var(--dpk-dock-clearance, 0px);
    --dpk-matrix-head-pad: 4px;
    /* A grid item will not shrink below its own content unless told to; the map
       is a scroll frame, so it may be exactly as tall as the row it was given. */
    min-height: 0;
  }
  .row-lead {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 2px;
    min-width: 0;
    padding: 8px 6px 8px 4px;
    background: var(--dpk-paper-sunken);
  }
  /* Row names and their meta line share one column: past \`<dpk-matrix>\`'s own
     grip and gap (its exposed span) and the inline edit's own padding (4px). */
  .row-lead {
    --usm-row-indent: calc(var(--dpk-matrix-grip-span, 22px) + 4px);
  }
  /* \`<dpk-matrix>\`'s own grip bleed (\`margin-inline-start: -grip-span\` plus a
     matching \`padding-inline-start\`) lands on this box, the slot's direct
     child — but this box's own left padding above (4px, for the ungripped
     case) is a physical property on the same side, so it wins the cascade
     over the matrix's logical one and leaves the title undercompensated,
     pulled in under the grip instead of past it. Matching the matrix's own
     target value here, rather than fighting over which side wins, keeps the
     title's start exactly where the grip's own gap ends (the same inset a
     column head's flat, ungrouped slot node gets for free). The column heads
     below carry the identical fix, for the identical reason. */
  .row-lead[draggable='true'] {
    padding-inline-start: var(--dpk-matrix-grip-span, 22px);
  }
  .row-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    padding-left: var(--usm-row-indent);
    font-size: 10.5px;
    color: var(--dpk-ink-faint);
  }
  .row-timeframe {
    color: var(--dpk-ink-soft);
    font-weight: 600;
  }
  .row-count {
    font-family: var(--dpk-mono);
    font-variant-numeric: tabular-nums;
  }
  .corner {
    display: grid;
    gap: 3px;
    align-content: start;
  }
  /* The backbone is read on every scroll, so its rows are kept short: the
     axis labels sit tight and the step names get a single slim line. */
  .corner {
    gap: 1px;
    padding: 7px 10px;
    line-height: 1.3;
    text-wrap: balance;
  }

  /* Above the content: the page tabs (map / milestones) and, on the map, the
     unit toggle (group band vs one column per activity). */

  /* The board bar and the map's toolbar stay on top together while a long
     milestone list or the map scrolls under them. */
  .board-head {
    position: sticky;
    top: 0;
    z-index: 5;
    margin: -24px -24px 0;
    background: var(--dpk-glass);
    backdrop-filter: saturate(1.6) blur(14px);
    min-width: 0;
  }

  .board-bar {
    --usm-bar-pad: 6px;
    border-bottom: 1px solid var(--dpk-rule);
    padding: var(--usm-bar-pad) 24px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    min-width: 0;
  }

  /* The pages: an underlined tab strip, heavier than the view toggle. The
     tabs that do not fit fold behind the more button beside it (\`.page-nav\`);
     the bottom padding keeps the selected tab's underline, which sits on the
     bar's bottom rule, inside the clip. */
  .page-tabs {
    --dpk-tabstrip-pad: var(--usm-bar-pad);
    --dpk-tabstrip-accent: var(--dpk-usm-accent);
    display: inline-flex;
    margin-bottom: calc(-1 * var(--usm-bar-pad) - 1px);
    padding-bottom: calc(var(--usm-bar-pad) + 1px);
    border-bottom: none;
    overflow: hidden;
  }

  /* Activity band: raised above the working canvas. A head spans its steps,
     so its contents stay in view beside the sticky column while the map
     scrolls sideways. */
  .act-head {
    position: relative;
    /* The head fills its column's head row, so the progress bar at its bottom
       edge lines up with every other group's, however many steps (and so
       however tall) a group lists beside it. */
    align-self: stretch;
    display: grid;
    align-content: start;
    gap: 4px;
    padding: 7px 10px 11px;
    background: var(--dpk-paper-raised);
    box-shadow:
      var(--dpk-bevel),
      inset 0 -1px 0 var(--dpk-rule-strong);
    font-size: 13px;
    font-weight: 650;
    letter-spacing: -0.005em;
  }
  /* Same undercompensation as \`.row-lead\` above, same fix: this box's own
     left padding (10px, physical) otherwise wins over \`<dpk-matrix>\`'s grip
     bleed compensation (logical), leaving the title pulled in under the
     grip. */
  .act-head[draggable='true'] {
    padding-inline-start: var(--dpk-matrix-grip-span, 22px);
  }
  .act-title,
  .act-steps {
    position: sticky;
    left: 150px;
    width: min(100%, 340px);
    min-width: 0;
  }
  .act-title {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  /* The name wraps at the column width, and the actor only drops to its own
     line when the two cannot share one; a long name is then read in full
     instead of being cut to a stub beside a shrunken actor. */
  .act-name {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    min-width: 0;
  }
  .act-name > dpk-inline-edit {
    flex: 0 1 auto;
    max-width: 100%;
  }
  /* How far the group's stories have come: a strip along the head's bottom
     edge, as wide as the steps it spans, so it costs the band no line. */
  .act-head > .status-bar {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 4px;
    gap: 1px;
  }
  .act-head > .status-bar .status-bar-part {
    border-radius: 0;
  }
  /* Whose experience the activity is: a label beside the name, editable in place. */
  .act-actor {
    display: flex;
    flex: 0 1 auto;
    min-width: 24px;
    max-width: 100%;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--dpk-blue-soft);
    color: var(--dpk-blue);
    font-size: 11px;
    font-weight: 650;
    line-height: 20px;
  }
  .act-actor > dpk-inline-edit {
    min-width: 0;
  }
  .act-actor[data-empty='true'] {
    background: transparent;
    opacity: 0;
    transition: opacity 150ms ease;
  }
  .act-head:hover .act-actor[data-empty='true'],
  .act-actor[data-empty='true']:focus-within {
    opacity: 1;
  }
  /* The group view gives the steps no columns; the head lists them instead. */
  .act-steps {
    display: grid;
    gap: 3px;
    margin: 0;
    padding: 0 0 0 18px;
    color: var(--dpk-ink-soft);
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.45;
  }
  .act-steps li::marker {
    color: var(--dpk-ink-faint);
    font-family: var(--dpk-mono);
    font-size: 10px;
  }
  .col-head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    background: var(--dpk-paper-sunken);
    transition: background 160ms var(--dpk-ease);
  }
  .col-head h4 {
    flex: 1 1 auto;
    min-width: 0;
  }
  .col-head[data-current='true'] {
    background: color-mix(in srgb, var(--dpk-usm-accent) 8%, var(--dpk-paper-sunken));
  }
  /* Same undercompensation as \`.row-lead\` above, same fix. */
  .col-head[draggable='true'] {
    padding-inline-start: var(--dpk-matrix-grip-span, 22px);
  }
  .col-head h4 {
    font-size: 13px;
    font-weight: 600;
    margin: 0;
  }

  .row-head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px;
  }

  /* Milestone row label: plain text with a grip, not a chip. The "add
     milestone" row reuses \`.row-head\` for its ghost button. */
  .row-head[data-milestone] {
    align-self: stretch;
    margin: 0;
    padding: 0 6px 0 0;
    color: var(--dpk-ink);
    font-size: 12.5px;
    font-weight: 650;
    max-width: 100%;
  }

  /* \`<dpk-matrix>\` is the row's drag handle, grip and cursor now; this only
     keeps a browser-native drag affordance off the name editor inside it. */
  .row-head dpk-inline-edit {
    -webkit-user-drag: none;
  }

  /* Column drag: a group's head or a step's head is its column's handle, the
     way a row head is a milestone's; \`<dpk-matrix>\` is the handle, grip and
     cursor now. This only keeps native drag off the editors inside. */
  .act-head dpk-inline-edit,
  .col-head dpk-inline-edit {
    -webkit-user-drag: none;
  }

  /* Unassigned is a holding area, not a release: its label is quieter. */
  .row-head[data-unassigned='true'] {
    padding-left: var(--usm-row-indent);
    color: var(--dpk-ink-soft);
  }

  /* Cells are the working canvas: sunken, with a quiet dot lattice, so raised
     story cards read as things placed on the board. */
  /* The padding and the sunken dot surface are \`<dpk-matrix>\`'s own now; this
     only stacks cards inside the cell it already gives us. */
  .cell {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 100px;
  }
  .cell[data-drop='true'] {
    outline: 2px dashed var(--dpk-blue);
    outline-offset: -2px;
  }
  .card-list {
    display: grid;
    gap: 10px;
    align-content: start;
    flex: 1 1 auto;
  }
  /* A grid item keeps the default min-width (auto), so a card whose foot
     cannot shrink (a long step-name chip in it) would widen the column instead
     of ellipsis-ing inside it. The card shrinks to the column; its own foot
     clips. */
  .card-list > * {
    min-width: 0;
  }
  /* The add button (the kit's add atom) shows on the cell's hover only. */
  .add-cell {
    margin-top: auto;
    opacity: 0;
    transition:
      opacity 180ms var(--dpk-ease),
      background 160ms var(--dpk-ease),
      border-color 160ms var(--dpk-ease),
      color 160ms var(--dpk-ease);
  }
  .add-cell:focus-visible {
    opacity: 1;
  }
  .cell:hover .add-cell {
    opacity: 1;
  }
  .empty {
    border: 1px dashed var(--dpk-rule-strong);
    border-radius: var(--dpk-radius-lg);
    padding: 28px 24px;
    background: var(--dpk-dots), var(--dpk-paper-sunken);
    max-width: 620px;
    display: grid;
    gap: 10px;
  }

  /* ------------------------------------------------------ milestones tab */

  /* The release slices as a timeline, like the experience section of a
     portfolio: when on the left, one node per slice on a single rail, what
     and how big on the right. Nothing is boxed; the rail carries the order. */
  .ms-overview {
    --ms-node: 30px;
    --ms-when: 132px;
    --ms-gap: 44px;
    display: grid;
    gap: 28px;
    max-width: 920px;
    padding: 28px 0 40px;
  }
  .ms-timeline {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ms-entry,
  .ms-add {
    display: grid;
    grid-template-columns: var(--ms-when) var(--ms-node) minmax(0, 1fr);
    grid-template-areas: 'when rail body';
    column-gap: 24px;
  }
  .ms-entry {
    padding-bottom: var(--ms-gap);
  }
  .ms-when {
    grid-area: when;
    display: flex;
    justify-content: flex-end;
    padding-top: 5px;
  }
  .ms-timeframe {
    color: var(--dpk-ink);
    font-size: 13px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.01em;
    text-align: right;
  }
  .ms-timeframe[data-empty='true'] {
    color: var(--dpk-ink-faint);
    font-weight: 500;
  }

  /* The rail runs through every entry's padding, so the nodes read as one line;
     it starts at the first node and fades out into the add node. */
  .ms-rail {
    grid-area: rail;
    position: relative;
    display: flex;
    justify-content: center;
  }
  .ms-rail::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: calc(-1 * var(--ms-gap));
    left: calc(50% - 1px);
    width: 2px;
    border-radius: 1px;
    background: var(--dpk-rule-strong);
  }
  .ms-entry:first-child .ms-rail::before {
    top: calc(var(--ms-node) / 2);
  }
  .ms-add .ms-rail::before {
    bottom: auto;
    height: calc(var(--ms-node) / 2);
    background: repeating-linear-gradient(to bottom, var(--dpk-rule-strong) 0 3px, transparent 3px 7px);
  }
  .ms-node {
    position: relative;
    display: grid;
    place-items: center;
    width: var(--ms-node);
    height: var(--ms-node);
    box-sizing: border-box;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: 50%;
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink);
    font-family: var(--dpk-mono);
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    /* A ring of page color cuts the rail around the node. */
    box-shadow:
      0 0 0 5px var(--dpk-paper),
      var(--dpk-bevel),
      var(--dpk-shadow-xs);
    transition:
      border-color 160ms var(--dpk-ease),
      color 160ms var(--dpk-ease);
  }
  .ms-entry:hover .ms-node,
  .ms-entry:focus-within .ms-node {
    border-color: var(--dpk-blue);
    color: var(--dpk-blue-strong);
  }
  .ms-node--add {
    border-style: dashed;
    background: var(--dpk-paper);
    box-shadow: 0 0 0 5px var(--dpk-paper);
  }
  .ms-node--add::before,
  .ms-node--add::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: 10px;
    height: 1.5px;
    border-radius: 1px;
    background: var(--dpk-ink-faint);
    transform: translate(-50%, -50%);
  }
  .ms-node--add::after {
    transform: translate(-50%, -50%) rotate(90deg);
  }
  .ms-add .ms-body {
    display: flex;
    align-items: center;
    min-height: var(--ms-node);
  }
  /* The label lines up with the names above; the button's padding hangs out. */
  .ms-add .dpk-btn {
    margin-left: -12px;
  }

  .ms-body {
    grid-area: body;
    display: grid;
    gap: 10px;
    min-width: 0;
    justify-items: start;
  }
  .ms-name {
    justify-self: stretch;
    min-width: 0;
    margin: 0;
    padding-top: 1px;
    font-size: 19px;
    font-weight: 700;
    line-height: 1.4;
    letter-spacing: -0.015em;
  }
  /* The field pads its text by 4px; pull it out by as much so the name lines
     up with the description and keeps its place when editing starts. */
  .ms-name dpk-inline-edit {
    display: block;
    margin: 0 -4px;
  }
  .ms-description {
    margin: 0;
    max-width: 64ch;
    color: var(--dpk-ink-soft);
    font-size: 14px;
    line-height: 1.75;
    white-space: pre-wrap;
  }
  .ms-description[data-empty='true'] {
    color: var(--dpk-ink-faint);
    font-size: 13px;
  }
  .ms-facts {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 36px;
    margin: 6px 0 0;
  }
  .ms-facts dt {
    margin-bottom: 3px;
    color: var(--dpk-ink-faint);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .ms-facts dd {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    color: var(--dpk-ink-faint);
    font-size: 12px;
  }
  .ms-facts strong {
    color: var(--dpk-ink);
    font-size: 15px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  .ms-meter {
    display: block;
    width: 72px;
    height: 4px;
    border-radius: 2px;
    background: var(--dpk-paper-inset);
    overflow: hidden;
  }
  .ms-meter > span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--dpk-blue);
  }

  /* Where the slice's stories sit across the backbone, in activity tones. */
  .ms-breakdown {
    display: grid;
    gap: 10px;
    width: min(100%, 460px);
    margin-top: 4px;
  }
  .ms-breakdown .status-bar {
    height: 8px;
  }
  .ms-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ms-legend li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--dpk-ink-soft);
    font-size: 12px;
  }
  .ms-breakdown-count {
    color: var(--dpk-ink-faint);
    font-family: var(--dpk-mono);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  /* Narrow: the date moves above the name, the rail stays on the left. */
  @media (max-width: 640px) {
    .ms-overview {
      --ms-node: 26px;
    }
    .ms-entry,
    .ms-add {
      grid-template-columns: var(--ms-node) minmax(0, 1fr);
      grid-template-areas:
        'rail when'
        'rail body';
      column-gap: 16px;
    }
    .ms-add {
      grid-template-areas: 'rail body';
    }
    .ms-add .ms-when {
      display: none;
    }
    .ms-when {
      justify-content: flex-start;
      padding: 4px 0 2px;
    }
    .ms-timeframe {
      text-align: left;
    }
  }

  /*
   * The statuses, labels and members overviews are no longer styled here: they
   * are rendered by <dpk-usm-settings-section>, which carries its own copy of
   * that CSS in its own shadow root, because the settings are drawn
   * in the side panel's shadow root (see that file).
   */

  /* Step picker shown after a cross-activity drop. */
  .move-dialog {
    min-width: 220px;
  }
  .move-dialog .dpk-rich-select {
    width: 100%;
  }

  /* ------------------------------------------------------------ list tab */

  /* The flat view of every story: dpk-table supplies its own
     chrome, this just gives it the page's margins. */
  /* The tab names the list, so the table starts where the other tabs' content does. */
  .story-table {
    display: block;
    max-width: 1200px;
    padding: 12px 0 40px;
  }
  .story-table dpk-table {
    margin-block: 0;
  }

  /* ------------------------------------------------- dependencies tab */

  /*
   * The graph is a canvas that pans inside, so it takes the height left under
   * the tabs instead of scrolling the page, the way the map does; the panel
   * around it fills what is left of that height.
   */
  .dpk-main-body:has(> .usm-dependencies) {
    flex: 1 1 0;
    min-height: 0;
    grid-template-rows: auto minmax(0, 1fr);
    padding-bottom: 16px;
  }
  .usm-dependencies {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding-top: 12px;
  }
  .dep-panel {
    --dpk-dialog-panel-height: 100%;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
  }
  /* The panel's own head carries the counts and what the marks mean, not a
     second copy of the tab's name. */
  .dep-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 14px;
    min-width: 0;
  }
  .dep-summary,
  .dep-unrelated {
    color: var(--dpk-ink-soft);
    font-family: var(--dpk-mono);
    font-size: 11.5px;
  }
  .dep-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    color: var(--dpk-ink-soft);
    font-size: 11.5px;
  }
  .dep-legend-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .dep-legend-item::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--dpk-ink-faint);
  }
  .dep-legend-item[data-kind='critical']::before {
    background: var(--dpk-blue);
  }
  .dep-legend-item[data-kind='finished']::before {
    opacity: 0.4;
  }
  .dep-hint {
    padding: 0 16px 8px;
    color: var(--dpk-ink-soft);
    font-size: 12px;
  }
  /* The lines run behind the boxes, in world pixels, and take no pointer. */
  .dep-lines {
    position: absolute;
    top: 0;
    left: 0;
    overflow: visible;
    pointer-events: none;
  }
  .dep-line {
    fill: none;
    stroke: var(--dpk-rule-strong);
    stroke-width: 1.5;
  }
  .dep-line[data-critical='true'] {
    stroke: var(--dpk-blue);
    stroke-width: 2.5;
  }
  .dep-arrow {
    fill: var(--dpk-ink-faint);
  }
  .dep-arrow[data-kind='critical'] {
    fill: var(--dpk-blue);
  }
  /* A story that is finished no longer holds anyone up: it reads as background. */
  .dep-node[data-finished='true'] {
    opacity: 0.42;
  }
  .dep-node[data-finished='true']:hover,
  .dep-node[data-finished='true']:focus-visible {
    opacity: 0.85;
  }
  .dep-node[data-critical='true'] {
    border-color: var(--dpk-blue);
    box-shadow:
      var(--dpk-bevel),
      var(--dpk-shadow-sm),
      inset 0 0 0 1px var(--dpk-blue);
  }
  .dep-node[aria-current='true'] {
    background: var(--dpk-paper-inset);
    border-color: var(--dpk-ink-soft);
  }
  .dep-node {
    position: absolute;
    display: grid;
    gap: 3px;
    align-content: center;
    padding: 7px 10px;
    border: 1px solid color-mix(in oklab, var(--usm-tone) 34%, var(--dpk-rule));
    border-radius: var(--dpk-radius);
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink);
    font-family: inherit;
    text-align: left;
    box-shadow: var(--dpk-bevel), var(--dpk-shadow-xs);
    cursor: pointer;
  }
  .dep-node:hover {
    border-color: color-mix(in oklab, var(--usm-tone) 62%, var(--dpk-rule));
  }
  .dep-node:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .dep-node-head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .dep-node-name {
    overflow: hidden;
    font-size: var(--dpk-text-sm);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dep-node-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--dpk-ink-soft);
    font-family: var(--dpk-mono);
    font-size: 10.5px;
  }
  .dep-node-key {
    flex: none;
  }
  .dep-node-place {
    overflow: hidden;
    font-family: var(--dpk-body);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* The critical-path mark: one dot in the corner the arrow leaves from. */
  .dep-node-mark {
    position: absolute;
    top: 7px;
    right: 8px;
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--dpk-blue);
  }

  /* -------------------------------------------------------- tasks tab */

  .usm-tasks {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    padding: 12px 0 8px;
  }
  /* The lanes scroll sideways on their own — never the page — once they no
     longer fit, the way the kanban board draws its columns. */
  .tasks-lanes {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    max-width: 100%;
    padding-bottom: 4px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
  }
  .tasks-lane {
    display: flex;
    flex: 1 1 232px;
    flex-direction: column;
    gap: 8px;
    min-width: 232px;
    max-width: 320px;
    padding: 10px;
    border: 1px solid var(--dpk-rule);
    border-radius: var(--dpk-radius-lg);
    background: var(--dpk-paper-sunken);
    box-shadow: inset 0 1px 3px var(--dpk-shade-1);
    transition:
      border-color 120ms var(--dpk-ease),
      background 120ms var(--dpk-ease);
  }
  .tasks-lane[data-drop='true'] {
    border-color: var(--dpk-blue);
    background: var(--dpk-paper-inset);
  }
  .tasks-lane-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 2px;
  }
  .tasks-lane-member {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }
  .tasks-lane-avatar {
    --tone: var(--usm-tone);
  }
  .tasks-lane-name {
    overflow: hidden;
    color: var(--dpk-ink);
    font-size: 12.5px;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tasks-lane-count {
    flex: none;
    margin-left: auto;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink-soft);
    font-family: var(--dpk-mono);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    box-shadow: var(--dpk-bevel), var(--dpk-shadow-xs);
  }
  .tasks-cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 44px;
  }
  .tasks-lane-empty {
    margin: 0;
    padding: 10px 2px;
    color: var(--dpk-ink-faint);
    font-size: 12px;
  }
  /* ------------------------------------------------- dependencies tab */

  /*
   * The figure is the kit's diagram: it fits the column and scrolls sideways
   * when it cannot, so the tab takes the height it needs instead of a canvas.
   */
  .usm-dependencies {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 0 40px;
  }
  /* The head says how big the figure is and offers the map's own highlight:
     the counts, then the toggle at the end of the row. */
  .dep-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 14px;
    min-width: 0;
  }
  .dep-summary {
    color: var(--dpk-ink-soft);
    font-family: var(--dpk-mono);
    font-size: 11.5px;
  }
  .dep-unrelated {
    color: var(--dpk-ink-faint);
    font-size: 12px;
  }
  .dep-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    color: var(--dpk-ink-soft);
    font-size: 11.5px;
  }
  .dep-legend-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .dep-legend-item::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--dpk-blue);
  }
  .dep-figure {
    min-width: 0;
    /* Wide enough for a story's name and its key, narrow enough to keep a
       chain from running off the column. */
    --dpk-diagram-node-max: 248px;
    --dpk-diagram-edge-line: color-mix(in srgb, var(--dpk-ink-faint) 78%, transparent);
  }
  /* The box's own face: the status, the story's name, then its key and place.
     The diagram centers a label; a story reads from the left. */
  .dep-figure dpk-diagram-node {
    place-items: stretch;
    padding: 9px 12px;
    text-align: left;
  }
  /* A finished story no longer holds anyone up: it reads as background. */
  .dep-figure dpk-diagram-node[data-finished='true'] {
    opacity: 0.5;
  }
  .dep-figure dpk-diagram-node[data-finished='true']:hover,
  .dep-figure dpk-diagram-node[data-finished='true']:focus-visible {
    opacity: 0.9;
  }
  /* On the critical path: the same accent the map's own highlight uses. */
  .dep-figure dpk-diagram-node[data-critical='true'] {
    outline: 2px solid color-mix(in srgb, var(--dpk-blue) 70%, transparent);
    outline-offset: 2px;
  }
  .dep-node {
    position: relative;
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .dep-node-head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .dep-node-name {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .dep-node-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--dpk-ink-soft);
    font-family: var(--dpk-mono);
    font-size: 11px;
  }
  .dep-node-key {
    flex: none;
  }
  .dep-node-place {
    overflow: hidden;
    font-family: var(--dpk-body);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* The critical-path mark: one dot where the arrow leaves the box. */
  .dep-node-mark {
    position: absolute;
    top: 0;
    right: 0;
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--dpk-blue);
  }
  /* The legend under the figure names what the dimming means. */
  .dep-finished-note {
    margin: 0;
    color: var(--dpk-ink-faint);
    font-size: 11.5px;
  }
  .dep-finished-note::before {
    content: '';
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 5px;
    border-radius: 999px;
    background: var(--dpk-ink-faint);
    opacity: 0.45;
  }
`;
