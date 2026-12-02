/**
 * The page sidebar of `page-nav`: a column of the app's pages beside the page
 * shown, folded to its icons or expanded to one row per page. Both states are
 * the same markup, so every icon stays where it was as the sidebar opens and
 * closes: the icons hold one column at the sidebar's start, and the names,
 * counts and "×" of the expanded rows sit to their right. This module is the
 * pure half — how the sidebar renders for a given state, and which page a key
 * moves to.
 *
 * Above the pages, the toggle and, while expanded, the kit's mark and the document's title;
 * below them, the page's own controls (the notices, the settings, the theme).
 */
import { html, nothing, type TemplateResult } from 'lit';

import type { ContextMenuActions } from '../../context-menu/types';

import { onCommit } from '../../../lib/dom/events';
import { iconClose, iconPanelLeftClose, iconPanelLeftOpen, iconPlus } from '../../render/icons';
import { PAGE_LIST_ID } from '../page-nav';
import { SWITCHER_ID } from './switcher';

/** One page of the sidebar. */
export type RailTab = {
  readonly id: string;
  readonly label: string;
  readonly icon: () => TemplateResult;
  readonly selected: boolean;
  readonly pending: number;
  /** How this row's page is renamed; the row shows an input only while it is the one being renamed. */
  readonly rename: { readonly label: string; readonly commit: (name: string) => void };
  readonly remove?: { readonly label: string; readonly activate: () => void };
};

export type RailMessages = {
  readonly pages: string;
  readonly expandPages: string;
  readonly collapsePages: string;
};

export type RailIntents = {
  /** `focus` comes from a key move, so the focus follows the selection. */
  readonly select: (id: string, options: { readonly focus: boolean }) => void;
  /** Folds or expands the sidebar. */
  readonly toggle: () => void;
  /** Turns the row into the name's input; the sidebar opens first when it was folded. */
  readonly rename: (id: string) => void;
  /** Puts the row back to a link. `focus` when a key ended the rename, so the row takes the focus back. */
  readonly renameEnd: (id: string, options: { readonly focus: boolean }) => void;
  readonly add?: { readonly label: string; readonly open: boolean; readonly toggle: () => void };
};

/**
 * What the row answers to a right-click: its own "Rename". The row is the only
 * element that knows which page it lists, so it is what offers the action.
 */
const rowActions = (tab: RailTab, on: RailIntents): ContextMenuActions => ({
  renamePage: { enabled: true, run: () => on.rename(tab.id) },
});

/** A key that ends the rename hands the row its focus back; a blur (the reader pressed elsewhere) leaves it. */
const endRename = (on: RailIntents, id: string, event: Event): void => {
  const current = event.currentTarget;
  on.renameEnd(id, { focus: current instanceof Element && current.matches(':focus-within') });
};

/** The index a key moves to in a vertical tab list of `count` tabs, or `null` for a key the sidebar leaves alone. */
export const railKeyTarget = (key: string, current: number, count: number): number | null => {
  const last = count - 1;
  if (key === 'ArrowDown') return Math.min(last, current + 1);
  if (key === 'ArrowUp') return Math.max(0, current - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  return null;
};

const renderTab = (tab: RailTab, on: RailIntents, expanded: boolean, renaming: boolean): TemplateResult => {
  const editing = expanded && renaming;
  return html`<div
    class="dpk-page-tab-item"
    role="presentation"
    data-page=${tab.id}
    ?data-selected=${tab.selected}
    .contextMenuActions=${rowActions(tab, on)}
    style=${tab.pending > 0 ? `--dpk-page-tab-count-digits: ${String(tab.pending).length}` : nothing}
  >
    <button
      class="dpk-page-tab"
      type="button"
      role="tab"
      data-page=${tab.id}
      aria-label=${tab.label}
      aria-selected=${tab.selected ? 'true' : 'false'}
      tabindex=${tab.selected ? 0 : -1}
      title=${tab.label}
      @click=${() => on.select(tab.id, { focus: false })}
    >
      <span class="dpk-page-tab-icon" aria-hidden="true">${tab.icon()}</span>
      ${editing ? nothing : html`<span class="dpk-page-tab-label">${tab.label}</span>`}
      ${tab.pending > 0 ? html`<span class="dpk-page-tab-count">${tab.pending}</span>` : nothing}
    </button>
    ${
      editing
        ? html`<dpk-inline-edit
            class="dpk-page-tab-label"
            data-page=${tab.id}
            truncate
            seamless
            title=${tab.label}
            .value=${tab.label}
            .label=${tab.rename.label}
            @dpk-commit=${(event: Event) => {
              onCommit(tab.rename.commit)(event);
              endRename(on, tab.id, event);
            }}
            @keydown=${(event: KeyboardEvent) => {
              if (event.key !== 'Escape' || event.isComposing) return;
              on.renameEnd(tab.id, { focus: true });
            }}
          ></dpk-inline-edit>`
        : nothing
    }
    ${
      tab.remove === undefined
        ? nothing
        : html`<button
            class="dpk-page-tab-remove"
            type="button"
            data-page=${tab.id}
            aria-label=${tab.remove.label}
            title=${tab.remove.label}
            @click=${tab.remove.activate}
          >
            ${iconClose()}
          </button>`
    }
  </div>`;
};

/** What the sidebar holds besides the pages: the document's title and the page's own controls. */
export type RailFrame = {
  readonly title: string;
  readonly controls: TemplateResult | typeof nothing;
};

export const renderRail = (
  tabs: readonly RailTab[],
  m: RailMessages,
  on: RailIntents,
  view: { readonly expanded: boolean; readonly renaming: string | null },
  frame: RailFrame,
): TemplateResult => {
  const { expanded } = view;
  const toggleLabel = expanded ? m.collapsePages : m.expandPages;
  return html`<nav class="dpk-page-nav" id=${PAGE_LIST_ID} ?data-expanded=${expanded} aria-label=${m.pages}>
    <div class="dpk-page-nav-head">
      <span class="dpk-page-nav-mark" aria-hidden="true">dpk</span>
      <h1 class="dpk-page-nav-title" title=${frame.title}>${frame.title}</h1>
      <button
        class="dpk-page-nav-toggle"
        type="button"
        aria-label=${toggleLabel}
        title=${toggleLabel}
        aria-controls=${PAGE_LIST_ID}
        aria-expanded=${expanded ? 'true' : 'false'}
        @click=${on.toggle}
      >
        <span class="dpk-page-tab-icon" aria-hidden="true"
          >${expanded ? iconPanelLeftClose() : iconPanelLeftOpen()}</span
        >
      </button>
    </div>
    <div
      class="dpk-page-tabs"
      role="tablist"
      aria-orientation="vertical"
      @keydown=${(event: KeyboardEvent) => {
        // A key typed into the name being edited is that field's own.
        if (!(event.target instanceof Element) || !event.target.matches('[role="tab"]')) return;
        const next = railKeyTarget(
          event.key,
          tabs.findIndex((tab) => tab.selected),
          tabs.length,
        );
        const tab = next === null ? undefined : tabs[next];
        if (tab === undefined) return;
        event.preventDefault();
        on.select(tab.id, { focus: true });
      }}
    >
      ${tabs.map((tab) => renderTab(tab, on, expanded, tab.id === view.renaming))}
    </div>
    ${
      on.add === undefined
        ? nothing
        : html`<button
            class="dpk-page-add"
            type="button"
            aria-label=${on.add.label}
            title=${on.add.label}
            aria-haspopup="menu"
            aria-controls=${SWITCHER_ID}
            aria-expanded=${on.add.open ? 'true' : 'false'}
            @click=${on.add.toggle}
          >
            <span class="dpk-page-tab-icon" aria-hidden="true">${iconPlus()}</span>
            <span class="dpk-page-tab-label">${on.add.label}</span>
          </button>`
    }
    ${frame.controls === nothing ? nothing : html`<div class="dpk-page-nav-controls">${frame.controls}</div>`}
  </nav>`;
};
