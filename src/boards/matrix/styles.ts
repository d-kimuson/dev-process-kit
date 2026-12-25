import { css } from 'lit';

/** Each tone as the `--tone` color an element tints itself with. */
const toneScale = css`
  [data-tone='neutral'] {
    --tone: var(--dpk-ink-faint);
  }
  [data-tone='accent'] {
    --tone: var(--dpk-accent);
  }
  [data-tone='blue'] {
    --tone: var(--dpk-blue);
  }
  [data-tone='green'] {
    --tone: var(--dpk-green);
  }
  [data-tone='amber'] {
    --tone: var(--dpk-amber);
  }
  [data-tone='violet'] {
    --tone: var(--dpk-violet);
  }
  [data-tone='danger'] {
    --tone: var(--dpk-danger);
  }
`;

export const glyphStyles = [
  toneScale,
  css`
    .matrix-glyph {
      display: block;
      width: 16px;
      height: 16px;
      color: var(--tone, var(--dpk-ink));
    }
  `,
];

export const matrixStyles = [
  toneScale,
  glyphStyles,
  css`
    .matrix-body {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 20px;
      min-width: 0;
    }

    .matrix-main {
      display: grid;
      gap: 12px;
      flex: 0 1 auto;
      min-width: 0;
      max-width: 100%;
    }

    .matrix-scroll {
      width: fit-content;
      max-width: 100%;
      max-height: 78vh;
      overflow: auto;
      overscroll-behavior-x: contain;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius-lg);
      background: var(--dpk-paper-raised);
    }

    .matrix-table {
      border-collapse: separate;
      border-spacing: 0;
      font-family: var(--dpk-body);
      font-size: var(--dpk-text-sm, 13px);
      color: var(--dpk-ink);
    }

    :where(.matrix-table) th,
    :where(.matrix-table) td {
      padding: 0;
      border-right: 1px solid var(--dpk-rule);
      border-bottom: 1px solid var(--dpk-rule);
      text-align: start;
      vertical-align: middle;
    }

    .matrix-table tr > :last-child {
      border-right: 0;
    }

    .matrix-table tbody:last-of-type tr:last-child > * {
      border-bottom: 0;
    }

    /* The head row and the row heads stay in view while a wide or tall matrix scrolls. */
    .matrix-table thead th,
    .matrix-table thead td {
      position: sticky;
      top: 0;
      z-index: 2;
      background: var(--dpk-paper-sunken);
    }

    .matrix-table thead tr.matrix-axis-row + tr > * {
      top: var(--matrix-axis-height, 30px);
    }

    .matrix-axis-row > * {
      height: var(--matrix-axis-height, 30px);
      box-sizing: border-box;
    }

    .matrix-row-head,
    .matrix-corner,
    .matrix-corner-spacer {
      position: sticky;
      left: 0;
      z-index: 1;
      background: var(--dpk-paper-sunken);
    }

    .matrix-table thead .matrix-corner,
    .matrix-table thead .matrix-corner-spacer {
      z-index: 3;
    }

    .matrix-axis,
    .matrix-corner {
      padding: 6px 12px;
    }

    .matrix-axis {
      text-align: center;
    }

    .matrix-axis-label {
      display: block;
      color: var(--dpk-ink-soft);
      font-size: var(--dpk-text-xs, 12px);
      font-weight: 650;
    }

    .matrix-axis-range {
      display: block;
      color: var(--dpk-ink-faint);
      white-space: nowrap;
      font-size: var(--dpk-text-xs, 12px);
    }

    .matrix-axis .matrix-axis-label,
    .matrix-axis .matrix-axis-range {
      display: inline;
      margin-inline: 4px;
    }

    .matrix-head {
      min-width: 88px;
      padding: 8px 12px;
      font-weight: 650;
      cursor: pointer;
      outline: none;
    }

    .matrix-row-head {
      min-width: 120px;
      max-width: 240px;
    }

    .matrix-head-inner {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }

    .matrix-head-value {
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: var(--dpk-text-xs, 12px);
    }

    .matrix-head-label {
      overflow-wrap: anywhere;
    }

    /* Stage heads read as one chevron after another along the columns. */
    .has-stages .matrix-column-head {
      padding: 0;
    }

    .has-stages .matrix-column-head .matrix-head-inner {
      margin: 6px 0 6px -6px;
      padding: 8px 18px 8px 16px;
      background: color-mix(in srgb, var(--dpk-accent) 14%, var(--dpk-paper-sunken));
      color: var(--dpk-ink);
      clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%, 10px 50%);
    }

    .has-stages .matrix-column-head:first-of-type .matrix-head-inner {
      clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%);
    }

    .matrix-group th {
      position: sticky;
      left: 0;
      padding: 6px 12px;
      background: color-mix(in srgb, var(--dpk-accent) 8%, var(--dpk-paper-sunken));
      color: var(--dpk-ink-soft);
      font-size: var(--dpk-text-xs, 12px);
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    .matrix-cell {
      position: relative;
      min-width: 132px;
      padding: 10px 12px;
      background: color-mix(in srgb, var(--tone, transparent) 14%, var(--dpk-paper-raised));
      cursor: pointer;
      outline: none;
      transition: background-color 150ms var(--dpk-ease);
    }

    .matrix-cell:hover {
      background: color-mix(in srgb, var(--tone, var(--dpk-ink)) 20%, var(--dpk-paper-raised));
    }

    .matrix-cell-inner {
      display: grid;
      gap: 4px;
      justify-items: start;
      min-height: 22px;
    }

    .matrix-cell-title {
      color: var(--dpk-ink-soft);
      font-size: var(--dpk-text-xs, 12px);
      font-weight: 650;
    }

    .matrix-cell-value {
      font-family: var(--dpk-display);
      font-size: var(--dpk-text-2xl, 24px);
      font-weight: 700;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }

    .matrix-cell-text {
      color: var(--dpk-ink-soft);
      line-height: 1.45;
      overflow-wrap: anywhere;
    }

    .matrix-cell-dash {
      color: var(--dpk-ink-faint);
    }

    .matrix-cell-score {
      display: block;
      margin: -4px -4px 2px 0;
      text-align: end;
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 10px;
    }

    .matrix-mark {
      display: inline-grid;
      place-items: center;
      width: 16px;
      height: 16px;
    }

    .matrix-mark-blank {
      border: 1px dashed var(--dpk-rule-strong);
      border-radius: 3px;
      width: 12px;
      height: 12px;
    }

    /* Rings sit on every side, never a stripe on one edge. */
    .matrix-cell.is-emphasis,
    .matrix-item.is-emphasis {
      box-shadow: inset 0 0 0 2px var(--dpk-accent);
    }

    .matrix-cell.is-gap {
      background: color-mix(in srgb, var(--dpk-accent) 6%, var(--dpk-paper-raised));
      outline: 2px dashed color-mix(in srgb, var(--dpk-accent) 70%, transparent);
      outline-offset: -4px;
    }

    .matrix-cell.is-changed {
      box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--dpk-blue) 60%, transparent);
    }

    .matrix-cell.is-drop {
      background: color-mix(in srgb, var(--dpk-blue-soft) 70%, var(--dpk-paper-raised));
      box-shadow: inset 0 0 0 2px var(--dpk-blue);
    }

    .matrix-head.is-selected,
    .matrix-cell.is-selected {
      box-shadow: inset 0 0 0 2px var(--dpk-blue);
    }

    .matrix-head:focus-visible,
    .matrix-cell:focus-visible {
      box-shadow:
        inset 0 0 0 2px var(--dpk-accent),
        inset 0 0 0 4px color-mix(in srgb, var(--dpk-accent) 25%, transparent);
    }

    .is-dimmed {
      opacity: 0.38;
    }

    .matrix-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .matrix-item {
      display: inline-flex;
      align-items: baseline;
      gap: 5px;
      max-width: 220px;
      padding: 3px 8px;
      border: 1px solid var(--dpk-rule);
      border-radius: 999px;
      background: color-mix(in srgb, var(--tone, transparent) 16%, var(--dpk-paper));
      color: var(--dpk-ink);
      font-size: var(--dpk-text-xs, 12px);
      line-height: 1.35;
      cursor: grab;
      outline: none;
    }

    .matrix-item:hover {
      border-color: var(--dpk-rule-hover);
    }

    .matrix-item:focus-visible {
      box-shadow: var(--dpk-focus);
    }

    .matrix-item.is-selected {
      border-color: var(--dpk-blue);
      box-shadow: 0 0 0 1px var(--dpk-blue);
    }

    .matrix-item.is-moved {
      border-color: var(--dpk-blue);
      background: var(--dpk-blue-soft);
    }

    .matrix-item.is-dragging {
      opacity: 0.45;
    }

    .matrix-item-code {
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 11px;
      font-weight: 650;
    }

    .matrix-item-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .matrix-plane {
      position: relative;
      width: 100%;
      min-width: 220px;
      height: 180px;
    }

    .matrix-item.is-placed {
      position: absolute;
      left: calc(var(--x) * 100%);
      top: calc(var(--y) * 100%);
      transform: translate(-50%, -50%);
      white-space: nowrap;
    }

    .matrix-menu {
      position: absolute;
      top: calc(100% - 4px);
      left: 8px;
      z-index: 5;
      display: grid;
      min-width: 160px;
      padding: 4px;
      border: 1px solid var(--dpk-rule-strong);
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      box-shadow: 0 8px 24px var(--dpk-shade-2);
      outline: none;
    }

    .matrix-menu-option {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 8px;
      border-radius: var(--dpk-radius-xs);
      cursor: pointer;
    }

    .matrix-menu-option:hover,
    .matrix-menu-option.is-active {
      background: var(--dpk-paper-sunken);
    }

    .matrix-menu-option[aria-selected='true'] {
      font-weight: 650;
    }

    .matrix-note {
      margin: 0;
      color: var(--dpk-ink-soft);
      font-size: var(--dpk-text-sm, 13px);
    }

    .matrix-legend ul {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 16px;
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--dpk-ink-soft);
      font-size: var(--dpk-text-xs, 12px);
    }

    .matrix-legend li {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .matrix-legend-range {
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
    }

    .matrix-swatch {
      width: 14px;
      height: 14px;
      border-radius: 3px;
      background: color-mix(in srgb, var(--tone, transparent) 30%, var(--dpk-paper-raised));
      box-shadow: inset 0 0 0 1px var(--dpk-rule);
    }

    .matrix-swatch.is-emphasis {
      box-shadow: inset 0 0 0 2px var(--dpk-accent);
    }

    .matrix-swatch.is-gap {
      background: color-mix(in srgb, var(--dpk-accent) 6%, var(--dpk-paper-raised));
      box-shadow: none;
      outline: 2px dashed color-mix(in srgb, var(--dpk-accent) 70%, transparent);
      outline-offset: -2px;
    }

    .matrix-aside {
      display: grid;
      gap: 10px;
      flex: 0 1 280px;
      min-width: 220px;
    }

    .matrix-aside-heading {
      margin: 0;
      font-size: var(--dpk-text-sm, 13px);
      font-weight: 700;
    }

    .matrix-aside-list {
      display: grid;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .matrix-aside-entry {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink);
      font: inherit;
      font-size: var(--dpk-text-sm, 13px);
      text-align: start;
    }

    button.matrix-aside-entry {
      cursor: pointer;
    }

    button.matrix-aside-entry:hover {
      border-color: var(--dpk-rule-hover);
    }

    button.matrix-aside-entry:focus-visible {
      outline: none;
      box-shadow: var(--dpk-focus);
    }

    .matrix-aside-entry.is-selected {
      border-color: var(--dpk-blue);
      box-shadow: 0 0 0 1px var(--dpk-blue);
    }

    .matrix-aside-value {
      flex: none;
      min-width: 2.4em;
      padding: 2px 6px;
      border-radius: var(--dpk-radius-xs);
      background: color-mix(in srgb, var(--tone, transparent) 18%, var(--dpk-paper-sunken));
      font-family: var(--dpk-display);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      text-align: center;
    }

    .matrix-aside-text {
      display: grid;
      gap: 2px;
      min-width: 0;
    }

    .matrix-aside-label {
      display: inline-flex;
      gap: 6px;
      align-items: baseline;
      overflow-wrap: anywhere;
    }

    .matrix-aside-detail {
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: var(--dpk-text-xs, 12px);
    }

    .matrix-notice,
    .matrix-empty {
      margin: 0;
      color: var(--dpk-ink-soft);
    }

    .matrix-notice {
      color: var(--dpk-danger);
    }
  `,
];
