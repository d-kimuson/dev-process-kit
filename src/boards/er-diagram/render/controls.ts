import { html, type TemplateResult } from 'lit';

import type { ErDiagramMessages } from '../messages';
import type { ErControlsView, RelationScope } from '../present';

export type ErToolbarHandlers = {
  readonly query: string;
  readonly onQuery: (value: string) => void;
};

export type ErControlsHandlers = {
  readonly onScope: (scope: RelationScope) => void;
  readonly onGrouping: (grouping: 'bounded-context' | 'aggregate') => void;
};

export const renderSearch = (m: ErDiagramMessages, handlers: ErToolbarHandlers): TemplateResult => html`
  <label class="er-search">
    <span class="dpk-label">${m.search}</span>
    <input
      class="dpk-input"
      type="search"
      placeholder="table / field"
      .value=${handlers.query}
      @input=${(event: Event) => {
        const input = event.currentTarget;
        if (!(input instanceof HTMLInputElement)) return;
        handlers.onQuery(input.value);
      }}
    />
  </label>
`;

export const renderLegend = (m: ErDiagramMessages): TemplateResult => html`<div class="diagram-legend">
  <span><i class="er-swatch-added"></i>${m.legendAdded}</span>
  <span><i class="er-swatch-removed"></i>${m.legendRemoved}</span>
  <span><i class="er-swatch-changed"></i>${m.legendChanged}</span>
</div>`;

export const renderControls = (view: ErControlsView, handlers: ErControlsHandlers): TemplateResult => html`<div
  class="er-controls-row"
>
  <div class="dpk-segmented er-relation-scope" role="group" aria-label=${view.scopeLabel}>
    ${view.scopes.map(
      (option) => html`<button
        type="button"
        aria-pressed=${option.pressed ? 'true' : 'false'}
        @click=${() => handlers.onScope(option.value)}
      >
        ${option.label}
      </button>`,
    )}
  </div>
  <div class="dpk-segmented er-grouping-filter" role="group" aria-label=${view.groupingLabel}>
    ${view.groupings.map(
      (option, index) => html`<button
        type="button"
        aria-pressed=${option.pressed ? 'true' : 'false'}
        @click=${() => handlers.onGrouping(index === 0 ? 'bounded-context' : 'aggregate')}
      >
        ${option.label}
      </button>`,
    )}
  </div>
</div>`;
