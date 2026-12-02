/**
 * The popover the page sidebar's "+" opens: a kit-styled menu of the views
 * and boards a page can be added from (`PageContent`). `AppElement` owns when
 * it is open and the close delay (so moving the pointer from the "+" into the
 * popover does not close it); this module is the pure half — how the list
 * renders for a given state, and what each row does when it is picked.
 */
import { html, nothing, type TemplateResult } from 'lit';

import { onCommit } from '../../lib/dom/events';
import { iconCheck, iconClose } from '../icons';

/** The popover `aria-controls` points at. */
export const SWITCHER_ID = 'dpk-page-switcher-menu';

/** One row of the open switcher: a board to jump to, or (last) a template to add. */
export type SwitcherRow = {
  readonly key: string;
  readonly label: string;
  readonly icon: () => TemplateResult;
  /** Whether this is the board shown now; always `false` for an action row. */
  readonly current: boolean;
  /**
   * `'action'` for a row that does something once — the trailing "+", and
   * every row of the template view it opens — rendered `menuitem`. A board
   * row is the default, `menuitemradio`, since the list as a whole picks one.
   */
  readonly kind?: 'action';
  readonly activate: () => void;
  /** A board row only: lets the popover remove that board, mirroring the page's old remove button. */
  readonly remove?: { readonly label: string; readonly activate: () => void };
  /**
   * The page shown now: its name is renamed where it is listed, in place, so
   * the row is that name instead of a button that would only re-open the page
   * it is already on.
   */
  readonly rename?: { readonly label: string; readonly commit: (name: string) => void };
};

export type SwitcherMessages = {
  readonly switcher: string;
};

export type SwitcherMenuIntents = {
  readonly cancelClose: () => void;
  readonly scheduleClose: () => void;
  /** Keys pressed inside the popover: the arrows move between its rows. */
  readonly keydown: (event: KeyboardEvent) => void;
};

/**
 * The row an arrow key moves to, as an index among `count` rows: one step from
 * `current`, wrapping at either end — the rule the right-click menu and the
 * panel's own menu follow. `current` is `-1` when the focus is not on a row, so
 * `ArrowDown` starts at the first and `ArrowUp` at the last. `null` for a key
 * the popover leaves to the browser.
 */
export const switcherRowAfterArrow = (key: string, current: number, count: number): number | null => {
  if (count === 0) return null;
  if (key === 'ArrowDown') return current < 0 ? 0 : (current + 1) % count;
  if (key === 'ArrowUp') return current < 0 ? count - 1 : (current - 1 + count) % count;
  return null;
};

export const renderSwitcherMenu = (
  rows: readonly SwitcherRow[],
  m: SwitcherMessages,
  on: SwitcherMenuIntents,
): TemplateResult => html`<div
  id=${SWITCHER_ID}
  class="dpk-settings dpk-page-switcher-menu"
  data-dpk-pick="chrome"
  popover="manual"
  role="menu"
  aria-label=${m.switcher}
  @keydown=${on.keydown}
  @pointerenter=${on.cancelClose}
  @pointerleave=${(event: PointerEvent) => {
    // Picking a row that swaps the whole row set (board list <-> add view, #86) can resize the
    // popover around a pointer that never moved: the row the click landed on sat lower than the
    // shorter set that replaces it, so the now-stationary cursor ends up past the new popover's
    // edge, and the browser reads that as the pointer leaving. `#focusFirstSwitcherRowAfterUpdate`
    // moves focus into that new set as it renders for exactly this swap, so treat focus still
    // inside as the same "still engaged with this menu" signal pointer presence would otherwise be.
    const current = event.currentTarget;
    if (current instanceof Element && current.matches(':focus-within')) return;
    on.scheduleClose();
  }}
  @focusin=${on.cancelClose}
  @focusout=${(event: FocusEvent) => {
    // Tab moving among this menu's own rows fires `focusout` too; only a focus that actually
    // leaves the menu (nothing it contains) should schedule the close. Picking a row that swaps
    // the whole row set (board list <-> add view, #86) removes the focused row's element before
    // anything else claims focus, so the browser fires this with no `relatedTarget` at all -- not
    // distinguishable here from a real outside press. `cancelClose` on `@focusin` is what actually
    // saves that case: the host moves focus into the new row set once it renders, and that cancels
    // this schedule before its delay elapses.
    const current = event.currentTarget;
    const next = event.relatedTarget;
    if (current instanceof Node && next instanceof Node && current.contains(next)) return;
    on.scheduleClose();
  }}
>
  ${rows.map(
    (row) =>
      html`<div class="dpk-page-switcher-row" role="presentation">
        ${
          row.rename === undefined
            ? html`<button
                class="dpk-settings-option dpk-page-switcher-option"
                type="button"
                data-key=${row.key}
                role=${row.kind === 'action' ? 'menuitem' : 'menuitemradio'}
                aria-checked=${row.kind === 'action' ? nothing : row.current ? 'true' : 'false'}
                @click=${row.activate}
              >
                <span class="dpk-settings-check" aria-hidden="true">${row.current ? iconCheck() : row.icon()}</span>
                <span class="dpk-settings-text"><span class="dpk-settings-name">${row.label}</span></span>
              </button>`
            : html`<div
                class="dpk-settings-option dpk-page-switcher-option"
                data-key=${row.key}
                data-current
                role="menuitemradio"
                aria-checked="true"
              >
                <span class="dpk-settings-check" aria-hidden="true">${iconCheck()}</span>
                <span class="dpk-settings-text">
                  <span class="dpk-settings-name dpk-page-switcher-name"
                    ><dpk-inline-edit
                      .value=${row.label}
                      .label=${row.rename.label}
                      @dpk-commit=${onCommit(row.rename.commit)}
                    ></dpk-inline-edit
                  ></span>
                </span>
              </div>`
        }
        ${
          row.remove === undefined
            ? nothing
            : html`<button
                class="dpk-page-switcher-remove"
                type="button"
                aria-label=${row.remove.label}
                title=${row.remove.label}
                @click=${row.remove.activate}
              >
                ${iconClose()}
              </button>`
        }
      </div>`,
  )}
</div>`;
