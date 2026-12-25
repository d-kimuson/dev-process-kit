import { css } from 'lit';

import { COLUMN } from './layout';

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

export const gitGraphStyles = [
  toneScale,
  css`
    .git-world {
      position: relative;
    }

    .git-rail {
      stroke: color-mix(in srgb, var(--tone) 16%, transparent);
      stroke-width: 6;
      stroke-linecap: round;
    }

    .git-link {
      fill: none;
      stroke: var(--tone);
      stroke-width: 2.4;
      stroke-linecap: round;
      transition: opacity 160ms var(--dpk-ease);
    }

    .git-link.is-merge,
    .git-link.is-fork {
      stroke-width: 2;
    }

    .git-link.is-related {
      stroke-width: 3.2;
    }

    .git-link.is-dimmed {
      opacity: 0.18;
    }

    .git-lane {
      position: absolute;
      left: 12px;
      height: 30px;
      transform: translateY(-50%);
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 10px;
      border: 1px solid color-mix(in srgb, var(--tone) 34%, var(--dpk-rule));
      border-radius: 999px;
      background: color-mix(in srgb, var(--tone) 8%, var(--dpk-paper-raised));
      color: var(--dpk-ink);
      font: 600 12.5px/1 var(--dpk-font-mono);
      text-align: left;
      cursor: pointer;
      transition:
        border-color 160ms var(--dpk-ease),
        opacity 160ms var(--dpk-ease);
    }

    .git-lane:focus-visible {
      outline: none;
      box-shadow: var(--dpk-focus);
    }

    .git-lane:hover {
      border-color: color-mix(in srgb, var(--tone) 70%, var(--dpk-rule));
    }

    .git-lane.is-selected {
      border-color: var(--tone);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--tone) 22%, transparent);
    }

    .git-lane.is-quiet {
      opacity: 0.62;
    }

    .git-lane-swatch {
      flex: none;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--tone);
    }

    .git-lane-label {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* The button's origin is the commit's dot: the message hangs below it, the tags above. */
    .git-commit {
      position: absolute;
      width: 22px;
      height: 22px;
      margin: -11px 0 0 -11px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--dpk-ink-soft);
      cursor: pointer;
      transition: opacity 160ms var(--dpk-ease);
    }

    .git-dot {
      position: absolute;
      inset: 4px;
      border: 2.6px solid var(--tone);
      border-radius: 50%;
      background: var(--dpk-paper-raised);
      transition:
        transform 160ms var(--dpk-ease),
        box-shadow 160ms var(--dpk-ease);
    }

    .git-commit.is-merge .git-dot {
      background: color-mix(in srgb, var(--tone) 40%, var(--dpk-paper-raised));
    }

    .git-commit:hover .git-dot {
      transform: scale(1.18);
    }

    .git-commit.is-emphasis .git-dot {
      background: var(--tone);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--tone) 24%, transparent);
    }

    .git-commit.is-related .git-dot {
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--tone) 22%, transparent);
    }

    .git-commit.is-selected .git-dot {
      background: var(--tone);
      box-shadow:
        0 0 0 3px var(--dpk-paper-raised),
        0 0 0 5.5px var(--tone);
    }

    .git-commit.is-dimmed {
      opacity: 0.28;
    }

    .git-commit:focus-visible {
      outline: none;
    }

    .git-commit:focus-visible .git-dot {
      box-shadow: var(--dpk-focus);
    }

    .git-message {
      position: absolute;
      top: calc(100% + 3px);
      left: 50%;
      max-width: ${COLUMN - 12}px;
      transform: translateX(-50%);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 1px 4px;
      border-radius: var(--dpk-radius-xs);
      background: color-mix(in srgb, var(--dpk-paper) 88%, transparent);
      font-size: 12px;
      line-height: 1.3;
    }

    .git-commit.is-emphasis .git-message,
    .git-commit.is-selected .git-message {
      color: var(--dpk-ink);
      font-weight: 600;
    }

    .git-tags {
      position: absolute;
      bottom: calc(100% + 3px);
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 3px;
    }

    .git-tag {
      padding: 2px 7px;
      border: 1px solid color-mix(in srgb, var(--tone) 40%, var(--dpk-rule));
      border-radius: 999px;
      background: color-mix(in srgb, var(--tone) 10%, var(--dpk-paper-raised));
      color: var(--dpk-ink);
      font: 600 11px/1.2 var(--dpk-font-mono);
      white-space: nowrap;
    }

    .git-legend-line line {
      stroke: var(--tone);
      stroke-width: 2;
      stroke-linecap: round;
    }
  `,
];
