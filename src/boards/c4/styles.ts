import { css } from 'lit';

/**
 * The C4 notation tells abstraction levels apart by depth of colour, not by
 * hue: a software system is the deepest blue tint, a container a lighter one
 * and a component the lightest, while a person keeps its own hue and anything
 * outside the system being described turns grey.
 */
export const c4Styles = css`
  :host {
    --c4-line: var(--dpk-ink-faint);
    --c4-frame: color-mix(in srgb, var(--dpk-ink-faint) 70%, transparent);
  }

  .c4-toggle {
    min-height: 26px;
    padding: 0 9px;
    font-size: 11px;
  }

  .c4-toggle[aria-pressed='true'] {
    border-color: color-mix(in srgb, var(--dpk-blue) 40%, transparent);
    background: var(--dpk-blue-soft);
    color: color-mix(in srgb, var(--dpk-blue) 78%, var(--dpk-ink));
  }

  .c4-boundary {
    position: absolute;
    box-sizing: border-box;
    border: 1.5px dashed var(--c4-frame);
    border-radius: var(--dpk-radius-lg);
    background: color-mix(in srgb, var(--dpk-ink-faint) 3%, transparent);
    pointer-events: none;
  }

  .c4-boundary.is-system {
    --c4-frame: color-mix(in srgb, var(--dpk-blue) 60%, var(--dpk-ink-faint));
    background: color-mix(in srgb, var(--dpk-blue) 3%, transparent);
  }

  .c4-boundary.is-container {
    --c4-frame: color-mix(in srgb, var(--dpk-blue) 42%, var(--dpk-ink-faint));
    background: color-mix(in srgb, var(--dpk-blue) 2%, transparent);
  }

  .c4-boundary-title {
    position: absolute;
    top: -12px;
    left: 12px;
    box-sizing: border-box;
    height: 22px;
    max-width: calc(100% - 24px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 0 9px;
    border: 1px solid var(--c4-frame);
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-paper-raised);
    font-size: 11.5px;
    line-height: 20px;
    color: var(--dpk-ink);
  }

  .c4-boundary-name {
    font-weight: 650;
  }

  .c4-boundary-type {
    font-family: var(--dpk-mono);
    font-size: 10.5px;
    color: var(--dpk-ink-faint);
  }

  .c4-element {
    --c4-hue: var(--dpk-blue);
    --c4-fill: color-mix(in srgb, var(--c4-hue) 9%, var(--dpk-paper-raised));
    --c4-edge: color-mix(in srgb, var(--c4-hue) 58%, var(--dpk-paper-raised));
    --c4-ring-width: 1px;
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    box-sizing: border-box;
    padding: 12px 16px;
    border: var(--c4-ring-width) solid var(--c4-edge);
    border-radius: var(--dpk-radius);
    background: var(--c4-fill);
    box-shadow: var(--dpk-bevel), var(--dpk-shadow-xs);
    color: var(--dpk-ink);
    text-align: center;
    overflow: hidden;
    transition:
      border-color 160ms var(--dpk-ease),
      box-shadow 160ms var(--dpk-ease),
      transform 160ms var(--dpk-ease),
      opacity var(--dpk-dur) var(--dpk-ease);
  }

  .c4-system {
    --c4-fill: color-mix(in srgb, var(--c4-hue) 17%, var(--dpk-paper-raised));
    --c4-edge: var(--c4-hue);
    --c4-ring-width: 1.5px;
  }

  .c4-component {
    --c4-fill: color-mix(in srgb, var(--c4-hue) 4%, var(--dpk-paper-raised));
    --c4-edge: color-mix(in srgb, var(--c4-hue) 40%, var(--dpk-paper-raised));
  }

  .c4-person {
    --c4-hue: var(--dpk-violet);
    --c4-fill: color-mix(in srgb, var(--c4-hue) 12%, var(--dpk-paper-raised));
    --c4-edge: color-mix(in srgb, var(--c4-hue) 62%, var(--dpk-paper-raised));
    border-radius: 26px;
  }

  .c4-element.is-external {
    --c4-hue: var(--dpk-ink-faint);
    --c4-fill: color-mix(in srgb, var(--dpk-ink-faint) 9%, var(--dpk-paper-raised));
    --c4-edge: color-mix(in srgb, var(--dpk-ink-faint) 62%, var(--dpk-paper-raised));
  }

  /* A shaped card draws its own outline, so the box itself steps back. */
  .c4-element:is(.is-database, .is-queue) {
    border-color: transparent;
    background: transparent;
    box-shadow: none;
    overflow: visible;
  }

  .c4-element.is-database {
    padding-top: 26px;
  }

  .c4-element.is-queue {
    padding-right: 34px;
    padding-left: 22px;
  }

  .c4-shape {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }

  .c4-shape-body {
    fill: var(--c4-fill);
    stroke: var(--c4-edge);
    stroke-width: 1.5;
  }

  .c4-shape-rim {
    fill: none;
    stroke: var(--c4-edge);
    stroke-width: 1.5;
  }

  .c4-element > :not(.c4-shape) {
    position: relative;
    max-width: 100%;
  }

  .c4-element:hover {
    --c4-edge: var(--c4-hue);
    box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
    transform: translateY(-1px);
  }

  .c4-element:is(.is-database, .is-queue):hover {
    box-shadow: none;
  }

  .c4-element.is-selected {
    --c4-edge: var(--dpk-blue);
    box-shadow:
      var(--dpk-bevel),
      var(--dpk-shadow-sm),
      0 0 0 3px color-mix(in srgb, var(--dpk-blue) 28%, transparent);
  }

  .c4-element.is-related {
    --c4-edge: var(--dpk-green);
  }

  .c4-element:is(.is-database, .is-queue).is-selected .c4-shape {
    filter: drop-shadow(0 0 2px color-mix(in srgb, var(--dpk-blue) 55%, transparent));
  }

  .c4-element.is-dimmed {
    opacity: 0.42;
  }

  .c4-type {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    overflow: hidden;
    white-space: nowrap;
    font-family: var(--dpk-mono);
    font-size: 10px;
    line-height: 1.3;
    letter-spacing: 0.01em;
    color: color-mix(in srgb, var(--c4-hue) 70%, var(--dpk-ink));
  }

  .c4-type-text {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .c4-glyph {
    display: inline-grid;
    flex: none;
    width: 13px;
    height: 13px;
  }

  .c4-glyph > svg {
    width: 100%;
    height: 100%;
  }

  .c4-name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 14.5px;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: -0.01em;
  }

  .c4-description {
    display: -webkit-box;
    overflow: hidden;
    font-size: 11.5px;
    line-height: 1.45;
    color: var(--dpk-ink-soft);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  :where(.c4-link) {
    /* The shared edge paint (src/components/diagram/edge/styles.ts) colours the line, glyph and flow from this one property. */
    --d-edge-line: var(--c4-line);
  }

  .c4-link .d-edge-path {
    stroke-width: 1.5;
  }

  :where(.c4-link.is-related) {
    --d-edge-line: var(--dpk-green);
  }

  .c4-link.is-related .d-edge-path {
    stroke-width: 2;
  }

  .c4-link.is-selected .d-edge-path {
    stroke-width: 2.2;
  }

  .c4-link .d-edge-end {
    stroke-width: 1.3px;
  }

  .c4-link.is-related .d-edge-end,
  .c4-link.is-selected .d-edge-end {
    stroke-width: 1.6px;
  }

  .c4-link-chip {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    box-sizing: border-box;
    margin: 0;
    padding: 0 8px;
    border: 1px solid color-mix(in srgb, var(--dpk-ink-faint) 50%, transparent);
    border-radius: 999px;
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink-soft);
    font: inherit;
    line-height: 1.15;
    cursor: pointer;
    transition:
      opacity var(--dpk-dur-fast) var(--dpk-ease),
      border-color var(--dpk-dur) var(--dpk-ease),
      color var(--dpk-dur) var(--dpk-ease);
  }

  .c4-link-chip.is-detailed {
    border-radius: 9px;
  }

  .c4-link-chip > span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .c4-link-purpose {
    font-size: 11px;
    font-weight: 550;
  }

  .c4-link-technology {
    font-family: var(--dpk-mono);
    font-size: 10px;
    color: var(--dpk-ink-faint);
  }

  .c4-link-chip.is-related {
    border-color: var(--dpk-green);
    color: var(--dpk-ink);
  }

  .c4-link-chip.is-selected {
    border-color: var(--dpk-blue);
    color: var(--dpk-ink);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--dpk-blue) 28%, transparent);
  }

  .c4-link-chip.is-dimmed {
    opacity: 0.26;
  }

  .c4-legend {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 18px;
    box-sizing: border-box;
    width: max-content;
    height: 40px;
    padding: 0 14px;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: var(--dpk-radius);
    background: var(--dpk-paper-raised);
    font-size: 11.5px;
    white-space: nowrap;
    color: var(--dpk-ink-soft);
    pointer-events: none;
  }

  .c4-legend-heading {
    font-family: var(--dpk-mono);
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--dpk-ink-faint);
  }

  .c4-legend-item {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .c4-swatch {
    --c4-hue: var(--dpk-blue);
    --c4-fill: color-mix(in srgb, var(--c4-hue) 9%, var(--dpk-paper-raised));
    --c4-edge: color-mix(in srgb, var(--c4-hue) 58%, var(--dpk-paper-raised));
    flex: none;
    box-sizing: border-box;
    width: 22px;
    height: 14px;
    border: 1px solid var(--c4-edge);
    border-radius: 3px;
    background: var(--c4-fill);
  }

  .c4-swatch.is-system {
    --c4-fill: color-mix(in srgb, var(--c4-hue) 17%, var(--dpk-paper-raised));
    --c4-edge: var(--c4-hue);
  }

  .c4-swatch.is-component {
    --c4-fill: color-mix(in srgb, var(--c4-hue) 4%, var(--dpk-paper-raised));
    --c4-edge: color-mix(in srgb, var(--c4-hue) 40%, var(--dpk-paper-raised));
  }

  .c4-swatch:is(.is-person, .is-external-person) {
    border-radius: 7px;
  }

  .c4-swatch.is-person {
    --c4-hue: var(--dpk-violet);
    --c4-fill: color-mix(in srgb, var(--c4-hue) 12%, var(--dpk-paper-raised));
    --c4-edge: color-mix(in srgb, var(--c4-hue) 62%, var(--dpk-paper-raised));
  }

  .c4-swatch:is(.is-external-person, .is-external-system, .is-external-container) {
    --c4-hue: var(--dpk-ink-faint);
    --c4-fill: color-mix(in srgb, var(--dpk-ink-faint) 9%, var(--dpk-paper-raised));
    --c4-edge: color-mix(in srgb, var(--dpk-ink-faint) 62%, var(--dpk-paper-raised));
  }

  .c4-swatch.is-database {
    width: 16px;
    height: 18px;
    border-radius: 8px / 4px;
  }

  .c4-swatch.is-queue {
    border-radius: 5px / 7px;
  }

  .c4-swatch.is-line {
    border: 0;
    border-radius: 0;
    background: none;
    overflow: visible;
  }

  .c4-swatch-line {
    fill: none;
    stroke: var(--c4-line);
    stroke-width: 1.5;
  }

  .c4-swatch-line.is-dashed {
    stroke-dasharray: 5 4;
  }

  .c4-swatch-ball {
    fill: var(--dpk-paper-raised);
    stroke: var(--c4-line);
    stroke-width: 1.3;
  }
`;
