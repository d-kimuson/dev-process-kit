import { css, html, type TemplateResult } from 'lit';

import type { UsmChromeIntents } from '../intents';
import type { UsmMessages } from '../messages';
import type { UsmFilterView, UsmHighlightView } from '../present';

import { renderHighlightToggle } from './highlight';
import { renderMapFilter, type FilterMenu } from './map-filter';

export const renderMapToolbar = (
  m: UsmMessages,
  vm: { readonly filter: UsmFilterView; readonly highlight: UsmHighlightView },
  intents: UsmChromeIntents,
  filterMenu: FilterMenu,
): TemplateResult => html`<div class="map-toolbar" data-testid="usm-map-toolbar">
  ${renderMapFilter(m, vm.filter, intents, filterMenu)} ${renderHighlightToggle(m, vm.highlight, intents)}
</div>`;

export const mapToolbarStyles = css`
  .map-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 5px 24px;
    border-bottom: 1px solid var(--dpk-rule);
  }
`;
