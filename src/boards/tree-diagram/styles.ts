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

export const treeDiagramStyles = [
  toneScale,
  css`
    .tree-level {
      position: absolute;
      box-sizing: border-box;
      border-radius: var(--dpk-radius);
      background: color-mix(in srgb, var(--dpk-paper-sunken) 70%, transparent);
      pointer-events: none;
    }

    .tree-level:nth-of-type(even) {
      background: transparent;
      border: 1px dashed color-mix(in srgb, var(--dpk-rule) 80%, transparent);
    }

    .tree-level-label {
      position: absolute;
      font-family: var(--dpk-mono);
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      white-space: nowrap;
      color: var(--dpk-ink-faint);
    }

    .tree-level.is-row .tree-level-label {
      top: 50%;
      left: 12px;
      max-width: 72px;
      overflow: hidden;
      text-overflow: ellipsis;
      transform: translateY(-50%);
    }

    .tree-level.is-column .tree-level-label {
      top: 8px;
      left: 10px;
      right: 10px;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .tree-level.is-too-deep {
      background: color-mix(in srgb, var(--dpk-accent) 7%, transparent);
    }

    .tree-level.is-too-deep .tree-level-label {
      color: var(--dpk-ink);
    }

    .tree-items {
      display: contents;
    }

    .tree-node {
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 2px;
      box-sizing: border-box;
      padding: 0 14px;
      border: 1px solid color-mix(in srgb, var(--tone) 52%, var(--dpk-rule));
      border-radius: var(--dpk-radius);
      background: color-mix(in srgb, var(--tone) 9%, var(--dpk-paper-raised));
      color: var(--dpk-ink);
      font-family: var(--dpk-body);
      text-align: center;
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-xs);
      transition:
        opacity var(--dpk-dur-fast) var(--dpk-ease),
        border-color var(--dpk-dur) var(--dpk-ease),
        box-shadow var(--dpk-dur) var(--dpk-ease),
        transform var(--dpk-dur) var(--dpk-ease);
    }

    .tree-node.is-emphasis {
      border-color: color-mix(in srgb, var(--tone) 78%, var(--dpk-paper-raised));
      background: color-mix(in srgb, var(--tone) 16%, var(--dpk-paper-raised));
    }

    .tree-node.is-emphasis .tree-label {
      font-weight: 650;
      color: color-mix(in srgb, var(--tone) 55%, var(--dpk-ink));
    }

    .tree-label,
    .tree-detail {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .tree-label {
      font-size: 13px;
      font-weight: 560;
      line-height: 1.25;
    }

    .tree-detail {
      font-family: var(--dpk-mono);
      font-size: 11px;
      line-height: 1.25;
      color: var(--dpk-ink-faint);
    }

    .tree-node:hover {
      border-color: var(--tone);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
    }

    .tree-node.is-related {
      border-color: color-mix(in srgb, var(--dpk-green) 70%, var(--dpk-rule));
    }

    .tree-node.is-selected {
      border-color: var(--dpk-blue);
      box-shadow:
        var(--dpk-bevel),
        var(--dpk-shadow-sm),
        0 0 0 3px var(--dpk-blue-soft);
    }

    .tree-node:focus-visible {
      outline: none;
      box-shadow: var(--dpk-focus);
    }

    .tree-node.is-too-deep {
      border-color: var(--dpk-accent);
      box-shadow:
        var(--dpk-bevel),
        var(--dpk-shadow-xs),
        0 0 0 3px color-mix(in srgb, var(--dpk-accent) 22%, transparent);
    }

    .tree-node.is-changed {
      border-style: dashed;
    }

    .tree-node.is-folded {
      box-shadow:
        var(--dpk-bevel),
        2px 2px 0 -1px var(--dpk-paper-raised),
        2px 2px 0 0 color-mix(in srgb, var(--tone) 46%, var(--dpk-rule)),
        var(--dpk-shadow-xs);
    }

    .tree-deep {
      position: absolute;
      top: -9px;
      right: -8px;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--dpk-accent);
      color: var(--dpk-accent-ink);
      font-family: var(--dpk-mono);
      font-size: 9.5px;
      font-weight: 650;
      line-height: 1.5;
      white-space: nowrap;
      box-shadow: var(--dpk-shadow-xs);
    }

    .tree-edge {
      fill: none;
      stroke: var(--dpk-rule-strong);
      stroke-width: 1.5;
      stroke-linejoin: round;
      stroke-linecap: round;
      transition:
        opacity var(--dpk-dur-fast) var(--dpk-ease),
        stroke var(--dpk-dur) var(--dpk-ease);
    }

    .tree-edge.is-related {
      stroke: var(--dpk-green);
      stroke-width: 2;
    }

    .tree-edge.is-dimmed,
    .tree-edge-label.is-dimmed {
      opacity: 0.26;
    }

    .tree-edge-label {
      font-family: var(--dpk-mono);
      font-size: 10.5px;
      fill: var(--dpk-ink-soft);
      paint-order: stroke;
      stroke: var(--dpk-paper-raised);
      stroke-width: 4px;
      stroke-linejoin: round;
      pointer-events: none;
    }

    .tree-link {
      --d-edge-line: color-mix(in srgb, var(--tone) 80%, var(--dpk-ink-faint));
    }

    .tree-link .d-edge-path {
      stroke-width: 1.4;
    }

    .tree-link.is-dashed .d-edge-path {
      stroke-dasharray: 6 4;
    }

    .tree-link.is-dotted .d-edge-path {
      stroke-dasharray: 1.5 4;
    }

    .tree-link.is-related {
      --d-edge-line: var(--dpk-green);
    }

    .tree-link.is-dimmed {
      opacity: 0.26;
    }

    .tree-link-chip {
      position: absolute;
      z-index: 1;
      box-sizing: border-box;
      margin: 0;
      padding: 0 8px;
      overflow: hidden;
      border: 1px solid color-mix(in srgb, var(--tone) 55%, transparent);
      border-radius: 999px;
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink-soft);
      font: inherit;
      font-size: 11px;
      font-weight: 550;
      line-height: 1;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;
      transition:
        opacity var(--dpk-dur-fast) var(--dpk-ease),
        border-color var(--dpk-dur) var(--dpk-ease);
    }

    .tree-link-chip.is-related {
      border-color: var(--dpk-green);
      color: var(--dpk-ink);
    }

    .tree-link-chip.is-selected {
      border-color: var(--dpk-blue);
      color: var(--dpk-ink);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--dpk-blue) 28%, transparent);
    }

    .tree-link-chip.is-dimmed {
      opacity: 0.26;
    }

    .tree-toggle {
      position: absolute;
      z-index: 2;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      min-width: 18px;
      height: 18px;
      margin: 0;
      padding: 0 4px;
      border: 1px solid var(--dpk-rule-strong);
      border-radius: 999px;
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 10.5px;
      font-weight: 650;
      line-height: 1;
      transform: translate(-50%, -50%);
      cursor: pointer;
      opacity: 0;
      transition:
        opacity var(--dpk-dur-fast) var(--dpk-ease),
        border-color var(--dpk-dur) var(--dpk-ease),
        color var(--dpk-dur) var(--dpk-ease);
    }

    .diagram-world:hover .tree-toggle,
    .tree-toggle:focus-visible,
    .tree-toggle.is-folded {
      opacity: 1;
    }

    .tree-toggle.is-folded {
      border-color: var(--dpk-blue);
      background: var(--dpk-blue-soft);
      color: color-mix(in srgb, var(--dpk-blue) 70%, var(--dpk-ink));
    }

    .tree-toggle:hover {
      border-color: var(--dpk-ink-soft);
      color: var(--dpk-ink);
    }

    .tree-toggle:focus-visible {
      outline: none;
      box-shadow: var(--dpk-focus);
    }

    .diagram-world:hover .tree-toggle.is-dimmed,
    .tree-toggle.is-folded.is-dimmed {
      opacity: 0.4;
    }

    .tree-actions {
      position: absolute;
      z-index: 3;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      width: max-content;
      max-width: 380px;
      padding: 6px;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius);
      background: var(--dpk-glass, var(--dpk-paper-raised));
      box-shadow: var(--dpk-shadow-sm);
      backdrop-filter: blur(8px);
    }

    .tree-actions .dpk-btn {
      padding: 3px 9px;
      font-size: 12px;
    }

    .tree-actions .tree-step {
      min-width: 26px;
      padding: 3px 6px;
    }

    .tree-actions .dpk-input {
      font-size: 12.5px;
    }

    .tree-actions input.dpk-input {
      width: 180px;
    }

    .tree-actions select.dpk-input {
      width: auto;
      max-width: 180px;
      padding-block: 3px;
    }

    .tree-actions-error {
      flex-basis: 100%;
      font-size: 11.5px;
      line-height: 1.4;
      color: var(--dpk-accent);
    }

    .tree-legend {
      position: absolute;
      display: flex;
      align-items: center;
      gap: 18px;
      box-sizing: border-box;
      width: max-content;
      height: 38px;
      padding: 0 14px;
      border: 1px solid var(--dpk-rule-strong);
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      font-size: 11.5px;
      white-space: nowrap;
      color: var(--dpk-ink-soft);
      pointer-events: none;
    }

    .tree-legend-heading {
      font-family: var(--dpk-mono);
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--dpk-ink-faint);
    }

    .tree-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .tree-swatch {
      flex: none;
      box-sizing: border-box;
      width: 22px;
      height: 14px;
    }

    .tree-swatch.is-kind {
      border: 1px solid color-mix(in srgb, var(--tone) 46%, var(--dpk-rule));
      border-radius: 4px;
      background: color-mix(in srgb, var(--tone) 7%, var(--dpk-paper-raised));
    }

    .tree-swatch.is-kind.is-emphasis {
      border-color: color-mix(in srgb, var(--tone) 78%, var(--dpk-paper-raised));
      background: color-mix(in srgb, var(--tone) 16%, var(--dpk-paper-raised));
    }

    .tree-swatch.is-too-deep {
      border: 1.5px solid var(--dpk-accent);
      border-radius: 4px;
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--dpk-accent) 22%, transparent);
    }

    .tree-swatch-line {
      fill: none;
      stroke: color-mix(in srgb, var(--tone) 80%, var(--dpk-ink-faint));
      stroke-width: 1.6;
      stroke-linecap: round;
    }

    .tree-swatch-line.is-dashed {
      stroke-dasharray: 5 3;
    }

    .tree-swatch-line.is-dotted {
      stroke-dasharray: 1.5 3.5;
    }
  `,
];
