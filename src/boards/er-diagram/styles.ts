import { css } from 'lit';

export const erStyles = css`
  .er-search {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .er-search .dpk-input {
    width: 150px;
    min-height: 26px;
    font-size: 11px;
  }

  /*
   * One padded box per Bounded Context, behind the aggregate frames and everything else: a
   * wider, solid region framing a whole BC. Unlike \`.er-aggregate\` it is never draggable (plain
   * backdrop, \`pointer-events: none\`) and \`is-bc-dimmed\` is purely visual — see the filter rule below.
   */
  .er-bc {
    position: absolute;
    box-sizing: border-box;
    border: 1.5px solid color-mix(in srgb, var(--dpk-ink-faint) 35%, transparent);
    border-radius: var(--dpk-radius);
    background: color-mix(in srgb, var(--dpk-paper-inset) 35%, transparent);
    pointer-events: none;
    transition: opacity 160ms ease;
  }

  .er-bc-label {
    position: absolute;
    left: 12px;
    top: 6px;
    padding: 2px 9px;
    border-radius: 999px;
    background: var(--dpk-paper-inset);
    font-family: var(--dpk-mono);
    font-size: 10.5px;
    font-weight: 600;
    color: var(--dpk-ink-soft);
    white-space: nowrap;
    /*
     * At the fit-to-content zoom of a large diagram \`--dpk-zoom-scale\` (set by the
     * viewport on the world element, see viewport.ts) can be well under 1, which would
     * shrink this label below reading size along with everything else. Counter-scale it
     * so its on-screen size never drops under its own 1x authored size; zooming in past
     * 100% still grows it like any other content (the \`clamp\` floors at 1).
     *
     * The upper bound (2.2) is not cosmetic: the label's on-screen size divided by
     * \`view.scale\` is its effective footprint in *world* space — the space the layout's
     * fixed padding (\`BC_LABEL_SPACE\` in view.ts) was sized against. Floored-but-uncapped
     * growth (as zoom keeps shrinking) makes that footprint grow without bound, which is
     * exactly what let this label grow into the first nested aggregate's label at low
     * zoom. Capping the scale factor caps the footprint at (natural size × 2.2) for *any*
     * zoom, which \`BC_LABEL_SPACE\` is sized to clear; see the comment there.
     */
    transform-origin: top left;
    transform: scale(clamp(1, calc(1 / var(--dpk-zoom-scale, 1)), 2.2));
  }

  /*
   * Its outline takes pointer events, so grabbing the frame or a gap between
   * tables drags every member table together.
   */
  .er-aggregate {
    position: absolute;
    box-sizing: border-box;
    border: 1.5px dashed color-mix(in srgb, var(--dpk-ink-faint) 55%, transparent);
    border-radius: var(--dpk-radius);
    cursor: grab;
    touch-action: none;
  }

  .er-aggregate.is-dragging {
    cursor: grabbing;
  }

  .er-aggregate-label {
    position: absolute;
    left: 10px;
    top: 4px;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--dpk-paper-inset);
    font-family: var(--dpk-mono);
    font-size: 9.5px;
    font-weight: 560;
    color: var(--dpk-ink-faint);
    white-space: nowrap;
    /* Same zoomed-out floor and footprint cap as \`.er-bc-label\` above, one nesting level down. */
    transform-origin: top left;
    transform: scale(clamp(1, calc(1 / var(--dpk-zoom-scale, 1)), 2.2));
  }

  .er-table {
    /* The left padding plus the icon and its gap. */
    --er-indent: 33px;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: var(--dpk-radius-xs);
    background: var(--dpk-paper-raised);
    box-shadow: var(--dpk-shadow-sm);
    overflow: hidden;
    cursor: default;
    transition: opacity 160ms ease;
  }

  .er-table.has-diff {
    --er-indent: 50px;
  }

  .er-table.is-added {
    border-color: color-mix(in srgb, var(--dpk-green) 60%, transparent);
  }

  .er-table.is-removed {
    border-style: dashed;
    border-color: color-mix(in srgb, var(--dpk-accent) 60%, transparent);
  }

  .er-table.is-changed {
    border-color: color-mix(in srgb, var(--dpk-amber) 55%, transparent);
  }

  .er-table.is-lit {
    border-color: var(--dpk-blue);
    box-shadow:
      var(--dpk-shadow-sm),
      0 0 18px color-mix(in srgb, var(--dpk-blue) 30%, transparent);
  }

  .er-table.is-selected {
    border-color: var(--dpk-blue);
    box-shadow:
      inset 0 0 0 1px var(--dpk-blue),
      var(--dpk-shadow-sm),
      0 0 22px color-mix(in srgb, var(--dpk-blue) 40%, transparent);
  }

  .er-head {
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 48px;
    flex-shrink: 0;
    padding-right: 6px;
    border-bottom: 1px solid var(--dpk-rule);
    background: color-mix(in srgb, var(--dpk-paper-inset) 60%, var(--dpk-paper-raised));
  }

  .er-head-select {
    display: flex;
    align-items: center;
    gap: 7px;
    flex: 1;
    min-width: 0;
    align-self: stretch;
    padding: 8px 4px 8px 10px;
    border: 0;
    background: none;
    color: var(--dpk-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .er-head-select:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px var(--dpk-blue);
  }

  .er-title {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
    flex: 1;
  }

  .er-title-top {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 7px;
    min-width: 0;
  }

  .er-name {
    /* The id is what the schema is read by: wrap it, never cut it. */
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .er-table.is-removed .er-name {
    text-decoration: line-through;
    color: var(--dpk-ink-soft);
  }

  .er-label {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    color: var(--dpk-ink-faint);
  }

  /* An auxiliary badge, never a filter. */
  .er-pattern-badge {
    flex-shrink: 0;
    padding: 1px 6px;
    border-radius: 999px;
    border: 1px solid var(--dpk-rule-strong);
    background: var(--dpk-paper-inset);
    font-family: var(--dpk-mono);
    font-size: 9px;
    font-weight: 560;
    color: var(--dpk-ink-soft);
    white-space: nowrap;
  }

  .er-status {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    flex-shrink: 0;
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 560;
    line-height: 1.5;
  }

  .er-status > span {
    font-family: var(--dpk-mono);
  }

  .er-table.is-added .er-status {
    background: var(--dpk-green-soft);
    color: var(--dpk-green);
  }

  .er-table.is-removed .er-status {
    background: var(--dpk-accent-soft);
    color: var(--dpk-accent);
  }

  .er-table.is-changed .er-status {
    background: var(--dpk-amber-soft);
    color: var(--dpk-amber);
  }

  .er-head .diagram-comment-trigger {
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    padding: 4px;
    border-radius: var(--dpk-radius-xs);
  }

  .er-head .diagram-comment-trigger svg {
    width: 14px;
    height: 14px;
  }

  .er-fields {
    display: flex;
    flex-direction: column;
  }

  .er-field {
    flex-shrink: 0;
    border-bottom: 1px solid var(--dpk-rule);
    font-size: 12px;
    transition: background 120ms ease;
  }

  .er-field:last-child {
    border-bottom: 0;
  }

  .er-field:hover {
    background: color-mix(in srgb, var(--dpk-paper-inset) 45%, transparent);
  }

  .er-field-line {
    display: grid;
    /*
     * Kept wide enough for a handful of glyphs: without it a wide type diff
     * squeezes an identifier to one character per line.
     */
    grid-template-columns: auto 16px minmax(64px, 1fr) auto auto;
    align-items: center;
    gap: 7px;
    min-height: 31px;
    padding: 4px 6px 4px 10px;
  }

  .er-field-mark {
    width: 10px;
    font-family: var(--dpk-mono);
    font-size: 11px;
    font-weight: 600;
    text-align: center;
  }

  .er-table:not(.has-diff) .er-field-mark {
    display: none;
  }

  .er-table:not(.has-diff) .er-field-line {
    grid-template-columns: 16px minmax(64px, 1fr) auto auto;
  }

  .er-icon {
    display: grid;
    place-items: center;
    width: 16px;
    color: var(--dpk-ink-faint);
  }

  .er-icon svg {
    width: 13px;
    height: 13px;
  }

  .er-icon:is([data-icon='primary'], [data-icon='foreign']) {
    color: var(--dpk-blue);
  }

  .er-icon[data-icon='not-null'] {
    color: var(--dpk-ink-soft);
  }

  .er-icon[data-icon='not-null'] svg {
    fill: currentColor;
  }

  .er-field-name {
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--dpk-ink);
  }

  .er-key {
    display: inline-block;
    margin-left: 6px;
    padding: 0 4px;
    border-radius: 3px;
    background: var(--dpk-paper-inset);
    font-family: var(--dpk-mono);
    font-size: 9px;
    line-height: 1.6;
    color: var(--dpk-ink-soft);
    vertical-align: 1px;
  }

  .er-field-type {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: baseline;
    gap: 0 5px;
    max-width: 168px;
    min-width: 0;
    font-family: var(--dpk-mono);
    font-size: 11px;
    color: var(--dpk-ink-faint);
    text-align: right;
  }

  .er-field-type > :is(del, ins) {
    white-space: nowrap;
  }

  .er-field-action {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .er-field-edit {
    width: 20px;
    height: 20px;
    padding: 3px;
    opacity: 0;
  }

  .er-field-edit svg {
    width: 12px;
    height: 12px;
  }

  .er-field:hover .er-field-edit,
  .er-field:focus-within .er-field-edit {
    opacity: 1;
  }

  @media (hover: none) {
    .er-field-edit {
      opacity: 1;
    }
  }

  /* Never diffed, like a table's own name. */
  .er-field-description {
    margin: -4px 0 6px;
    padding: 0 8px 0 var(--er-indent);
    overflow-wrap: anywhere;
    font-size: 10.5px;
    line-height: 1.4;
    color: var(--dpk-ink-faint);
  }

  /* The row a lit relation lands on. */
  .er-field.is-lit {
    background: color-mix(in srgb, var(--dpk-blue) 16%, var(--dpk-paper-raised));
  }

  .er-field.is-lit .er-field-name {
    /*
     * Color only: a weight change shifts a long name's wrap points (bold glyphs
     * are wider), so the row would jitter instead of just tinting.
     */
    color: var(--dpk-blue);
  }

  .er-field.is-lit .er-field-type {
    color: var(--dpk-ink-soft);
  }

  .er-field.is-added {
    background: color-mix(in srgb, var(--dpk-green) 9%, transparent);
  }

  .er-field.is-removed {
    background: color-mix(in srgb, var(--dpk-accent) 8%, transparent);
  }

  .er-field.is-removed :is(.er-field-name, .er-field-type) {
    text-decoration: line-through;
    color: var(--dpk-ink-faint);
  }

  .er-field.is-changed {
    background: color-mix(in srgb, var(--dpk-amber) 9%, transparent);
  }

  .er-field.is-added .er-field-mark {
    color: var(--dpk-green);
  }

  .er-field.is-removed .er-field-mark {
    color: var(--dpk-accent);
  }

  .er-field.is-changed .er-field-mark {
    color: var(--dpk-amber);
  }

  .er-field.is-match {
    box-shadow: inset 0 0 0 1px var(--dpk-blue);
  }

  .er-field del {
    color: var(--dpk-accent);
    text-decoration: line-through;
  }

  .er-field ins {
    color: var(--dpk-green);
    text-decoration: none;
  }

  .er-deltas {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    margin: -3px 0 0;
    padding: 0 8px 6px var(--er-indent);
    list-style: none;
    font-family: var(--dpk-mono);
    font-size: 10px;
    line-height: 1.5;
  }

  .er-delta {
    display: flex;
    align-items: baseline;
    gap: 4px;
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--dpk-ink-faint);
  }

  .er-delta-name {
    font-family: var(--dpk-body);
    font-size: 9.5px;
  }

  .er-constraints {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 7px 10px 7px var(--er-indent);
    border-top: 1px solid var(--dpk-rule);
    list-style: none;
    font-family: var(--dpk-mono);
    font-size: 10px;
    color: var(--dpk-ink-faint);
  }

  .er-constraint {
    overflow-wrap: anywhere;
  }

  /*
   * The fit view is left-heavy, so the bottom-left is where the bottom row of
   * cards sits; keep the legend off the schema.
   */
  .diagram-legend {
    left: auto;
    right: 12px;
  }

  .er-edge {
    --er-line: color-mix(in srgb, var(--dpk-ink-faint) 75%, transparent);
    /* The shared edge paint colours the line, glyphs and flow from this one property. */
    --d-edge-line: var(--er-line);
  }

  .er-edge.is-added {
    --er-line: var(--dpk-green);
  }

  .er-edge.is-removed {
    --er-line: var(--dpk-accent);
  }

  .er-edge.is-changed {
    --er-line: var(--dpk-amber);
  }

  .er-edge.is-same:is(.is-lit, .is-selected) {
    --er-line: var(--dpk-blue);
  }

  .er-edge .d-edge-path {
    stroke: var(--er-line);
    stroke-width: 1.25;
  }

  .er-edge {
    transition:
      opacity 160ms ease,
      visibility 160ms;
  }

  .er-edge.is-faded {
    opacity: 0.28;
  }

  .er-edge.is-removed .d-edge-path {
    stroke-dasharray: 5 4;
  }

  .er-edge:is(.is-lit, :hover, :focus-visible) .d-edge-path {
    stroke: var(--er-line);
    stroke-width: 1.75;
  }

  .er-edge.is-selected .d-edge-path {
    stroke: var(--er-line);
    stroke-width: 2.25;
  }

  .er-end {
    pointer-events: none;
    fill: var(--dpk-paper-sunken);
    stroke: var(--er-line);
    stroke-width: 1.25;
    stroke-linecap: round;
  }

  .er-edge:is(.is-lit, .is-selected) .er-end {
    stroke-width: 1.75;
  }

  /*
   * Multiplicities are part of the relation's meaning, not hover decoration: they
   * stay visible at rest, settled to a softer ink, and sharpen on hover.
   */
  .er-cardinality,
  .er-relation-label {
    paint-order: stroke;
    stroke: var(--dpk-paper-sunken);
    stroke-linejoin: round;
    fill: var(--dpk-ink-soft);
    opacity: 0.85;
    transition: opacity 120ms ease;
  }

  .er-edge:is(.is-lit, .is-selected, .is-changed, :hover, :focus-within) :is(.er-cardinality, .er-relation-label) {
    opacity: 1;
  }

  .er-cardinality {
    font-family: var(--dpk-mono);
    font-size: 10px;
    stroke-width: 5px;
  }

  .er-relation-label {
    font-size: 10px;
    font-style: italic;
    stroke-width: 4px;
  }

  .er-edge.is-same:is(.is-lit, .is-selected) :is(.er-cardinality, .er-relation-label) {
    fill: var(--dpk-blue);
  }

  .er-cardinality.is-added,
  .er-relation-label.is-added {
    fill: var(--dpk-green);
  }

  .er-cardinality.is-removed,
  .er-relation-label.is-removed {
    fill: var(--dpk-accent);
  }

  .er-cardinality.is-changed,
  .er-relation-label.is-changed {
    fill: var(--dpk-amber);
  }

  .er-was {
    fill: var(--dpk-accent);
    text-decoration: line-through;
  }

  .diagram-legend .er-swatch-added {
    border-color: var(--dpk-green);
  }

  .diagram-legend .er-swatch-removed {
    border-color: var(--dpk-accent);
  }

  .diagram-legend .er-swatch-changed {
    border-color: var(--dpk-amber);
  }

  /*
   * Choosing a Bounded Context in the tag filter never hides the other tables (\`filtered()\` in
   * element.ts keeps them in \`visible\` on purpose): everything outside it, and every relation
   * touching one, just dims, so the chosen BC's place in the whole schema still reads while the
   * view pans/zooms onto it. After \`.is-faded\` so the two combine (an edge the selection also
   * faded) toward the more dimmed result, not back toward full opacity.
   */
  .er-table.is-bc-dimmed,
  .er-bc.is-bc-dimmed {
    opacity: 0.3;
  }

  .er-edge.is-bc-dimmed {
    opacity: 0.12;
  }

  /*
   * A relation outside the chosen scope (Bounded Context or aggregate) stays undrawn until a
   * hover or the selection lights it (\`concealedRelations\` in view.ts). Hidden, not just transparent, so its
   * invisible hit path neither catches the pointer nor takes a tab stop. After
   * \`.is-bc-dimmed\` so it wins over that opacity.
   */
  .er-edge.is-concealed {
    visibility: hidden;
    opacity: 0;
  }

  .er-add {
    border-top: 1px solid var(--dpk-rule);
  }

  .er-add-button {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    min-height: 30px;
    padding: 4px 10px 4px calc(var(--er-indent) - 23px);
    border: 0;
    background: none;
    color: var(--dpk-ink-faint);
    font-family: var(--dpk-body);
    font-size: 11.5px;
    text-align: left;
    cursor: pointer;
    transition:
      background 120ms ease,
      color 120ms ease;
  }

  .er-add-button:hover {
    background: color-mix(in srgb, var(--dpk-paper-inset) 45%, transparent);
    color: var(--dpk-ink);
  }

  .er-add-button:focus-visible {
    outline: none;
    color: var(--dpk-ink);
    box-shadow: inset 0 0 0 2px var(--dpk-blue);
  }

  .er-add-button.is-open {
    background: color-mix(in srgb, var(--dpk-blue) 9%, transparent);
    color: var(--dpk-ink);
  }

  .er-field.is-editing {
    background: color-mix(in srgb, var(--dpk-blue) 9%, var(--dpk-paper-raised));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dpk-blue) 65%, transparent);
  }

  .er-field.is-editing .er-field-edit {
    opacity: 1;
    color: var(--dpk-blue);
  }

  /*
   * Slotted into dpk-dialog-panel's own floating controls bar, beside zoom and
   * maximize: the \`.dpk-segmented\` atom (via \`controlAtom\`, composed into
   * this component's own styles) trimmed down to that bar's compact height.
   * \`renderControls\` wraps both segmented groups (relation lines shown,
   * grouping frames) in \`.er-controls-row\` so they sit side by side as one slotted
   * flex item.
   */
  .er-controls-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .er-relation-scope,
  .er-grouping-filter {
    height: 28px;
  }

  .er-relation-scope > button,
  .er-grouping-filter > button {
    padding: 0 10px;
    font-size: 10.5px;
  }

  /*
   * A chrome-less figure is static: its frames are drawn, not grabbed, so a touch
   * drag inside one scrolls the page instead.
   */
  :host([chrome='none']) .er-aggregate {
    cursor: default;
    touch-action: auto;
  }
`;
