import { css, html, nothing, type TemplateResult } from 'lit';
import { Ellipsis } from 'lucide';

import type { UsmTab } from '../board-tabs';
import type { UsmBoardIntents, UsmChromeIntents } from '../intents';
import type { UsmMessages } from '../messages';
import type { UsmPageTabView, UsmMapView } from '../present';

import { lucide } from '../../../core/render/icons';
import { renderViewTabs } from './board';

export const renderBoardHead = (bar: TemplateResult, toolbar: TemplateResult | typeof nothing): TemplateResult =>
  html`<div class="board-head" data-testid="usm-board-head">${bar}${toolbar}</div>`;

const iconMore = lucide(Ellipsis);

export type TabsMenu = {
  readonly folded: ReadonlySet<string>;
  /** The least width the tabs' row needs: the current tab and the more button. */
  readonly minimum: number;
  readonly open: boolean;
  readonly toggle: () => void;
  readonly close: () => void;
};

export const renderBoardBar = (
  m: UsmMessages,
  vm: { readonly map: UsmMapView; readonly tabs: readonly UsmPageTabView[]; readonly tab: UsmTab },
  intents: { readonly chrome: UsmChromeIntents; readonly board: UsmBoardIntents },
  tabsMenu: TabsMenu,
): TemplateResult => {
  const current = vm.tab;
  const tabs = vm.tabs;
  const folded = tabs.filter((entry) => tabsMenu.folded.has(entry.tab));
  return html`
    <div class="board-bar">
      <div class="page-nav" style=${`min-width: ${tabsMenu.minimum}px`}>
        <div class="page-tabs dpk-tabstrip" role="tablist" aria-label=${m.pageTabsLabel}>
          ${tabs.map((entry) =>
            renderPageTab(
              intents.chrome,
              entry.tab,
              current,
              tabLabel(m, entry.tab),
              entry.count,
              tabsMenu.folded.has(entry.tab),
            ),
          )}
        </div>
        <button
          class="dpk-btn dpk-btn--ghost tabs-more"
          type="button"
          data-tabs-more-trigger
          data-unused=${String(folded.length === 0)}
          aria-label=${m.moreTabsLabel}
          aria-haspopup="menu"
          aria-expanded=${String(tabsMenu.open)}
          @click=${tabsMenu.toggle}
        >
          ${iconMore()}
        </button>
        ${
          tabsMenu.open && folded.length > 0
            ? html`<div
                id="tabs-menu"
                class="comment-pop tabs-menu"
                popover="manual"
                role="menu"
                aria-label=${m.moreTabsLabel}
                @keydown=${(event: KeyboardEvent) => {
                  if (event.key !== 'Escape') return;
                  event.preventDefault();
                  tabsMenu.close();
                }}
              >
                ${folded.map(
                  (entry) =>
                    html`<a
                      class="tabs-menu-item"
                      role="menuitem"
                      data-tab=${entry.tab}
                      href=${intents.chrome.tabHref(entry.tab)}
                      @click=${tabsMenu.close}
                      >${tabLabel(m, entry.tab)}<span class="dpk-count">${entry.count}</span></a
                    >`,
                )}
              </div>`
            : nothing
        }
      </div>
      ${current === 'map' && vm.map.hasSteps ? renderViewTabs(m, vm.map, intents.board) : nothing}
    </div>
  `;
};

const tabLabel = (m: UsmMessages, tab: UsmTab): string => {
  switch (tab) {
    case 'map':
      return m.mapTab;
    case 'list':
      return m.listTab;
    case 'dependencies':
      return m.dependenciesTab;
    case 'tasks':
      return m.tasksTab;
    case 'milestones':
      return m.milestonesTab;
    case 'burndown':
      return m.burndownTab;
  }
};

const renderPageTab = (
  intents: UsmChromeIntents,
  tab: UsmTab,
  current: UsmTab,
  label: string,
  count: number,
  folded: boolean,
): TemplateResult => {
  const selected = tab === current;
  return html`<a
    role="tab"
    data-tab=${tab}
    data-overflow=${folded ? '' : nothing}
    aria-hidden=${folded ? 'true' : nothing}
    tabindex=${folded ? '-1' : nothing}
    aria-selected=${selected ? 'true' : 'false'}
    href=${intents.tabHref(tab)}
    >${label}<span class="dpk-count">${count}</span></a
  >`;
};

export const TABS_MENU_ITEM_HEIGHT = 36;
export const TABS_MENU_PADDING = 12;
export const TABS_MENU_WIDTH = 220;

export const pageTabsStyles = css`
  /* The tabs and their more button share what the bar's line leaves; the line
     wraps only when even the current tab and the button do not fit. */
  .page-nav {
    display: flex;
    flex: 1 1 0;
    align-items: center;
    gap: 4px;
    max-width: 100%;
  }
  /* A folded tab stays laid out, out of sight, so it can still be measured. */
  .page-tabs [role='tab'][data-overflow] {
    position: absolute;
    top: 0;
    left: 0;
    visibility: hidden;
    pointer-events: none;
  }
  .tabs-more {
    flex: none;
    padding: 6px 8px;
  }
  .tabs-more svg {
    width: 16px;
    height: 16px;
  }
  .tabs-more[aria-expanded='true'] {
    background: var(--dpk-paper-inset);
    color: var(--dpk-ink);
  }
  .tabs-more[data-unused='true'] {
    position: absolute;
    visibility: hidden;
    pointer-events: none;
  }
  .comment-pop.tabs-menu {
    gap: 2px;
    padding: 6px;
  }
  .tabs-menu-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    border-radius: var(--dpk-radius-sm);
    color: var(--dpk-ink);
    font-size: 13px;
    font-weight: 600;
    text-decoration: none;
  }
  .tabs-menu-item:hover,
  .tabs-menu-item:focus-visible {
    outline: none;
    background: var(--dpk-paper-sunken);
  }
`;
