import { css, html, nothing, type TemplateResult } from 'lit';
import { Route } from 'lucide';

import type { UsmChromeIntents } from '../intents';
import type { UsmMessages } from '../messages';
import type { UsmHighlightView } from '../present';

import { lucide } from '../../../core/render/icons';

const iconCriticalPath = lucide(Route);

/** Highlighting is navigation, like the filters: what the reader looks at, never a change. */
export const renderHighlightToggle = (
  m: UsmMessages,
  vm: UsmHighlightView,
  intents: UsmChromeIntents,
): TemplateResult => {
  const { on, count } = vm;
  return html`<button
    class="dpk-btn dpk-btn--ghost highlight-toggle"
    type="button"
    data-highlight-toggle="critical-path"
    aria-pressed=${String(on)}
    title=${m.criticalPathHint}
    @click=${intents.toggleHighlight}
  >
    ${iconCriticalPath()}<span>${m.criticalPathButton}</span>
    ${count === null ? nothing : html`<span class="highlight-count">${m.criticalPathCount(count)}</span>`}
  </button>`;
};

export const highlightStyles = css`
  .highlight-toggle {
    gap: 6px;
    margin-left: auto;
  }
  .highlight-toggle svg {
    width: 14px;
    height: 14px;
  }
  .highlight-toggle[aria-pressed='true'] {
    border-color: color-mix(in oklab, var(--dpk-accent) 55%, var(--dpk-rule-strong));
    background: color-mix(in oklab, var(--dpk-accent) 12%, var(--dpk-paper-raised));
    color: var(--dpk-ink);
  }
  .highlight-toggle[aria-pressed='true'] svg {
    color: var(--dpk-accent);
  }
  .highlight-count {
    color: var(--dpk-ink-soft);
    font-family: var(--dpk-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
  }
`;
