import { css, html, nothing, type TemplateResult } from 'lit';

import type { UsmChromeIntents } from '../intents';
import type { MapFilterKey } from '../map-filter';
import type { UsmMessages } from '../messages';
import type { UsmFilterFieldView, UsmFilterMark, UsmFilterView } from '../present';

import { iconCheck } from '../../../core/render/icons';
import { statusIcon, statusToneStyle } from './tone';

export type FilterMenu = {
  readonly openFor: MapFilterKey | null;
  readonly toggle: (key: MapFilterKey) => void;
  readonly close: () => void;
};

const markOf = (mark: UsmFilterMark): TemplateResult | typeof nothing => {
  switch (mark.kind) {
    case 'status':
      return statusIcon({ icon: mark.icon, progress: mark.progress });
    case 'dot':
      return html`<span class="filter-dot"></span>`;
    case 'points':
      return html`<span class="filter-points">${mark.points}pt</span>`;
    case 'none':
      return nothing;
  }
};

export const renderMapFilter = (
  m: UsmMessages,
  vm: UsmFilterView,
  intents: UsmChromeIntents,
  menu: FilterMenu,
): TemplateResult | typeof nothing => {
  if (vm.fields.length === 0) return nothing;
  return html`<div class="map-filter" role="group" aria-label=${m.filterLabel} data-testid="usm-map-filter">
    ${vm.fields.map((field) => renderFilterSelect(m, field, intents, menu))} ${renderShowFinished(vm, intents)}
    ${vm.filtered ? html`<a class="filter-clear" href=${intents.clearFilterHref()}>${m.clearFilter}</a>` : nothing}
  </div>`;
};

const renderShowFinished = (vm: UsmFilterView, intents: UsmChromeIntents): TemplateResult | typeof nothing => {
  const finished = vm.showFinished;
  if (finished === null) return nothing;
  return html`<label class="show-finished">
    <input
      type="checkbox"
      data-show-finished
      .checked=${finished.shown}
      @change=${(event: Event) => {
        const on = event.currentTarget instanceof HTMLInputElement && event.currentTarget.checked;
        intents.showFinished(on);
      }}
    />
    <span>${finished.label}</span>
    <span class="show-finished-count">${finished.count}</span>
  </label>`;
};

const renderFilterSelect = (
  m: UsmMessages,
  field: UsmFilterFieldView,
  intents: UsmChromeIntents,
  menu: FilterMenu,
): TemplateResult => {
  const open = menu.openFor === field.key;
  const active = field.options.filter((option) => field.selected.has(option.id)).length > 0;
  return html`<span class="filter-field">
    <button
      class="dpk-filter"
      type="button"
      data-filter-trigger=${field.key}
      data-active=${String(active)}
      aria-haspopup="menu"
      aria-expanded=${String(open)}
      @click=${() => menu.toggle(field.key)}
    >
      <span class="filter-key">${m.filterKeyLabel(field.key)}</span>
      <span class="filter-value">${field.summary}</span>
    </button>
    ${open ? renderFilterMenu(m, field, intents, menu) : nothing}
  </span>`;
};

const renderFilterMenu = (
  m: UsmMessages,
  field: UsmFilterFieldView,
  intents: UsmChromeIntents,
  menu: FilterMenu,
): TemplateResult => html`<div
  id="filter-menu"
  class="comment-pop filter-menu"
  popover="manual"
  role="menu"
  aria-label=${m.filterKeyLabel(field.key)}
  data-filter=${field.key}
  @keydown=${(event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    menu.close();
  }}
>
  <a
    class="filter-option"
    role="menuitemcheckbox"
    data-option=""
    aria-checked=${String(field.selected.size === 0)}
    href=${intents.filterHref(field.key, null)}
  >
    <span class="filter-check">${field.selected.size === 0 ? iconCheck() : nothing}</span>
    <span class="filter-name">${m.filterAll}</span>
  </a>
  ${field.options.map((option) => {
    const on = field.selected.has(option.id);
    return html`<a
      class="filter-option"
      role="menuitemcheckbox"
      data-option=${option.id}
      data-none=${option.none ? 'true' : nothing}
      aria-checked=${String(on)}
      style=${statusToneStyle(option.tone)}
      href=${intents.filterHref(field.key, option.param)}
    >
      <span class="filter-check">${on ? iconCheck() : nothing}</span>
      ${markOf(option.mark)}
      <span class="filter-name" title=${option.name}>${option.name}</span>
      <span class="filter-count">${option.count}</span>
    </a>`;
  })}
</div>`;

export const mapFilterStyles = css`
  .show-finished {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 4px;
    color: var(--dpk-ink-soft);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    user-select: none;
  }
  .show-finished input {
    margin: 0;
    accent-color: var(--dpk-blue);
  }
  .show-finished-count {
    color: var(--dpk-ink-faint);
    font-family: var(--dpk-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
  }
  .map-filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .filter-field {
    min-width: 0;
  }
  .filter-clear {
    margin-left: 2px;
    color: var(--dpk-blue);
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
  }
  .filter-clear:hover {
    text-decoration: underline;
  }
  .comment-pop.filter-menu {
    gap: 1px;
    padding: 6px;
  }
  .filter-option {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 30px;
    padding: 4px 8px;
    border-radius: var(--dpk-radius-sm);
    color: var(--dpk-ink);
    font-size: 12.5px;
    font-weight: 550;
    text-decoration: none;
  }
  .filter-option[data-none] .filter-name {
    color: var(--dpk-ink-soft);
    font-style: italic;
  }
  .filter-option:hover,
  .filter-option:focus-visible {
    outline: none;
    background: var(--dpk-paper-sunken);
  }
  .filter-option:focus-visible {
    box-shadow: var(--dpk-focus);
  }
  .filter-check {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 16px;
    height: 16px;
    color: var(--dpk-blue);
  }
  .filter-check svg {
    width: 14px;
    height: 14px;
  }
  .filter-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .filter-dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--usm-tone, var(--dpk-ink-faint));
  }
  .filter-points,
  .filter-count {
    color: var(--dpk-ink-faint);
    font-family: var(--dpk-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
  }
`;
