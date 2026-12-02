import { css } from 'lit';

import { tokens } from '../../core/theme-styles';
import { cardAtom } from '../atoms/render/card';

export const alternativesStyles = [
  tokens,
  cardAtom,
  css`
    :host {
      display: block;
      margin-block: 20px;
      color: var(--dpk-ink);
      font-family: var(--dpk-body);
    }

    .alternatives {
      display: grid;
      gap: 10px;
    }

    .alternatives-label {
      margin: 0;
      padding: 0 2px;
    }

    .options {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .option {
      display: grid;
      min-width: 0;
    }

    .option[data-status='adopted'] .dpk-card {
      --dpk-card-tone: var(--dpk-green);
      box-shadow:
        0 0 0 2px color-mix(in oklab, var(--dpk-green) 26%, transparent),
        var(--dpk-bevel),
        0 10px 22px -14px color-mix(in oklab, var(--dpk-green) 60%, var(--dpk-shade-3));
    }

    [data-tone='adopted'] {
      --tone: var(--dpk-green);
      --tone-soft: var(--dpk-green-soft);
    }

    [data-tone='rejected'] {
      --tone: var(--dpk-amber);
      --tone-soft: var(--dpk-amber-soft);
    }

    [data-tone='considered'] {
      --tone: var(--dpk-blue);
      --tone-soft: var(--dpk-blue-soft);
    }

    .status {
      background: var(--tone-soft);
      color: var(--tone);
      font-weight: 650;
    }

    .option-summary {
      margin: 0;
      color: var(--dpk-ink);
      font-size: var(--dpk-text-md);
      line-height: 1.6;
      overflow-wrap: anywhere;
    }

    .option-facts {
      display: grid;
      gap: 12px;
      margin: 0;
      color: var(--dpk-ink);
    }

    .option-fact {
      display: grid;
      gap: 4px;
    }

    /* The label over each fact, readable at a glance rather than a whisper. */
    .option-fact > dt {
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-body);
      font-size: 12px;
      font-weight: 650;
      letter-spacing: 0.02em;
    }

    .option-fact > dd {
      margin: 0;
      font-size: var(--dpk-text-md);
      line-height: 1.6;
      overflow-wrap: anywhere;
    }

    .option-tradeoffs {
      display: grid;
      gap: 4px;
      margin: 0;
      padding-left: 18px;
    }

    .option-tradeoffs > li::marker {
      color: var(--dpk-ink-soft);
    }

    .alternatives-notice,
    .alternatives-empty {
      margin: 0;
      padding: 12px 14px;
      border-radius: var(--dpk-radius);
      font-size: 12.5px;
      line-height: 1.6;
    }

    .alternatives-notice {
      background: var(--dpk-danger-soft);
      color: var(--dpk-danger);
    }

    .alternatives-empty {
      color: var(--dpk-ink-faint);
      text-align: center;
    }
  `,
];
