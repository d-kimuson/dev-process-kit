import { css } from 'lit';

export const sequenceStyles = css`
  .sequence::part(canvas) {
    background-image: none;
  }

  .sequence-rail {
    position: relative;
    height: 62px;
    flex-shrink: 0;
    overflow: hidden;
    border-bottom: 1px solid var(--dpk-rule);
    background: linear-gradient(180deg, var(--dpk-paper-raised), var(--dpk-paper));
  }

  .sequence-rail-world {
    position: absolute;
    top: 0;
    left: 0;
    height: 62px;
    transform-origin: 0 0;
  }

  /*
   * A card keeps its size at any zoom (only its centre follows the lifeline),
   * and narrows only when zooming out brings the lifelines closer than it is wide.
   */
  .sequence-participant {
    --sequence-card-width: min(190px, calc(var(--sequence-pitch) * var(--sequence-scale, 1) - 12px));
    position: absolute;
    top: 9px;
    left: calc(var(--sequence-center) * var(--sequence-scale, 1) - var(--sequence-card-width) / 2);
    width: var(--sequence-card-width);
    height: 44px;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 6px 10px;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-paper-raised);
    border-color: color-mix(in srgb, var(--sequence-hue) 40%, var(--dpk-rule-strong));
    box-shadow: var(--dpk-bevel), var(--dpk-shadow-xs);
    text-align: left;
    cursor: pointer;
    transition:
      border-color 160ms var(--dpk-ease),
      box-shadow 160ms var(--dpk-ease),
      transform 160ms var(--dpk-ease);
  }

  .sequence-participant.is-external {
    border-style: dashed;
  }

  .sequence-participant:hover {
    border-color: var(--dpk-blue);
    box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
    transform: translateY(-1px);
  }

  .sequence-participant[aria-pressed='true'] {
    border-color: var(--dpk-blue);
    box-shadow:
      var(--dpk-bevel),
      var(--dpk-shadow-sm),
      0 0 0 3px var(--dpk-blue-soft);
  }

  .sequence-participant.is-related {
    border-color: color-mix(in srgb, var(--dpk-green) 60%, transparent);
  }

  .sequence-symbol {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: var(--dpk-radius-xs);
    background: color-mix(in srgb, var(--sequence-hue) 16%, transparent);
    color: var(--sequence-hue);
    font-family: var(--dpk-mono);
    font-size: 10px;
    font-weight: 700;
  }

  .sequence-participant.is-external .sequence-symbol {
    background: var(--dpk-amber-soft);
    color: var(--dpk-amber);
  }

  /* The lane is a fixed width: a long name or role elides inside it (the button's title has it whole). */
  .sequence-names {
    min-width: 0;
  }

  .sequence-name {
    display: block;
    font-size: 13px;
    font-weight: 650;
    color: var(--dpk-ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sequence-role {
    display: block;
    margin-top: 2px;
    font-size: 10.5px;
    color: var(--dpk-ink-faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sequence-lifeline {
    stroke: color-mix(in srgb, var(--sequence-hue, var(--dpk-ink-faint)) 35%, transparent);
    stroke-width: 1;
    stroke-dasharray: 4 6;
  }

  .sequence-divider {
    stroke: var(--dpk-rule-strong);
    stroke-dasharray: 4 4;
  }

  .sequence-message-row {
    /* The shared edge paint colours the inline head from this one property; the message path sets it below. */
    --d-edge-line: var(--sequence-hue, var(--dpk-ink-faint));
  }

  .sequence-message-row.is-response {
    --d-edge-line: color-mix(in srgb, var(--sequence-hue, var(--dpk-ink-faint)) 55%, var(--dpk-ink-faint));
  }

  .sequence-message {
    fill: none;
    stroke: var(--d-edge-line);
    stroke-width: 1.5;
    stroke-linejoin: round;
  }

  /* The response keeps its dashed stroke (out of scope for the edge migration). */
  .sequence-message.is-response {
    stroke-dasharray: 5 4;
  }

  .sequence-message-row.is-related .sequence-message {
    stroke-width: 2.4;
  }

  .sequence-message-row.is-selected {
    --d-edge-line: var(--dpk-ink);
  }

  .sequence-message-row.is-selected .sequence-message {
    stroke-width: 2.4;
  }

  .sequence-message-row .d-edge-end {
    stroke-width: 1.3px;
  }

  .sequence-message-row.is-related .d-edge-end {
    stroke-width: 1.6px;
  }

  .sequence-message-row.is-selected .d-edge-end {
    stroke-width: 1.8px;
  }

  .sequence-message-row.is-dimmed,
  .sequence-label.is-dimmed {
    opacity: 0.24;
  }

  .sequence-frame {
    position: absolute;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: var(--dpk-radius-xs);
    background: color-mix(in srgb, var(--dpk-blue-soft) 50%, transparent);
    box-shadow: 0 1px 2px var(--dpk-shade-1);
    pointer-events: none;
  }

  .sequence-frame-chevron {
    display: inline-flex;
    color: var(--dpk-ink-faint);
  }

  .sequence-frame-chevron svg {
    width: 11px;
    height: 11px;
  }

  .sequence-frame-header {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 4px 9px;
    border: 1px solid transparent;
    border-bottom: 0;
    border-radius: var(--dpk-radius-xs) var(--dpk-radius-xs) 0 0;
    background: transparent;
    color: var(--dpk-ink);
    font-size: 14px;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
    transition:
      background 160ms var(--dpk-ease),
      color 160ms var(--dpk-ease);
  }

  .sequence-frame-header:hover {
    background: var(--dpk-paper-sunken);
  }

  .sequence-operator {
    flex: none;
    min-width: 26px;
    font-family: var(--dpk-mono);
    font-size: 12px;
    font-weight: 700;
    color: var(--dpk-blue);
  }

  .sequence-frame-count {
    flex: none;
    margin-left: auto;
    font-family: var(--dpk-mono);
    font-size: 10px;
    font-weight: 400;
    color: var(--dpk-ink-faint);
  }

  /* A branch or fold label is bounded by its frame (an inline max-width) and elides past it. */
  :is(.sequence-branch, .sequence-fold) {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sequence-branch {
    position: absolute;
    font-size: 11px;
    color: var(--dpk-ink-faint);
  }

  .sequence-fold {
    position: absolute;
    font-size: 11px;
    color: var(--dpk-ink-faint);
  }

  .sequence-label {
    position: absolute;
    display: flex;
    align-items: flex-start;
    gap: 6px;
    /* Anchored at its bottom edge, just above the line, so a wrapped title grows upwards. */
    translate: 0 -100%;
    padding: 2px 5px;
    border: 1px solid transparent;
    border-radius: var(--dpk-radius-xs);
    background: color-mix(in srgb, var(--dpk-paper-raised) 88%, transparent);
    color: var(--dpk-ink);
    font-size: 12.5px;
    font-weight: 500;
    line-height: 17px;
    text-align: left;
    cursor: pointer;
    transition:
      border-color 160ms var(--dpk-ease),
      background 160ms var(--dpk-ease),
      color 160ms var(--dpk-ease),
      box-shadow 160ms var(--dpk-ease);
  }

  .sequence-label.is-toned {
    border: 1.5px solid var(--sequence-tone);
    background: color-mix(in srgb, var(--sequence-tone) 14%, var(--dpk-paper-raised));
    font-weight: 650;
  }

  .sequence-message-row.is-toned {
    --d-edge-line: var(--sequence-tone);
  }

  .sequence-message-row.is-toned .sequence-message {
    stroke-width: 2.6;
  }

  .sequence-label.is-quiet:not(.is-selected, .is-related) {
    opacity: 0.55;
  }

  .sequence-message-row.is-quiet:not(.is-selected, .is-related) {
    opacity: 0.45;
  }

  .sequence-label.is-response {
    color: var(--dpk-ink-soft);
    font-weight: 400;
  }

  .sequence-label:hover {
    border-color: color-mix(in srgb, var(--dpk-blue) 40%, transparent);
    color: var(--dpk-blue);
    box-shadow: var(--dpk-shadow-sm);
  }

  .sequence-label.is-selected {
    border-color: color-mix(in srgb, var(--dpk-blue) 55%, transparent);
    background: var(--dpk-blue-soft);
    color: var(--dpk-blue);
    box-shadow:
      var(--dpk-shadow-xs),
      inset 0 0 0 1px color-mix(in srgb, var(--dpk-blue) 20%, transparent);
  }

  .sequence-number {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    width: 22px;
    height: 18px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--sequence-hue, var(--dpk-ink-faint)) 16%, transparent);
    font-family: var(--dpk-mono);
    font-size: 10px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--sequence-hue, var(--dpk-ink-faint));
  }

  .sequence-text {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sequence-label .sequence-text {
    white-space: normal;
    overflow-wrap: anywhere;
  }
`;
