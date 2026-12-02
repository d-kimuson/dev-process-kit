/**
 * The popover the page sidebar's "+" opens: a kit-styled menu of the views
 * and boards a page can be added from (`PageContent`). `AppElement` owns when
 * it is open and the close delay (so moving the pointer from the "+" into the
 * popover does not close it); this module is the pure half — how the list
 * renders for a given state, and what each row does when it is picked.
 */
import { html, nothing, type TemplateResult } from 'lit';

import { onCommit } from '../../../lib/dom/events';
import { iconCheck, iconClose } from '../../render/icons';

export const SWITCHER_ID = 'dpk-page-switcher-menu';

export type SwitcherRow = {
  readonly key: string;
  readonly label: string;
  readonly icon: () => TemplateResult;
  readonly current: boolean;
  /**
   * `'action'` for a row that does something once — the trailing "+", and every
   * row of the add view it opens — rendered `menuitem`. A page row is the
   * default, `menuitemradio`, since the list as a whole picks one.
   */
  readonly kind?: 'action';
  readonly activate: () => void;
  /** A page row only. */
  readonly remove?: { readonly label: string; readonly activate: () => void };
  /**
   * The page shown now is renamed in place, so its row is that name instead of a
   * button that would only re-open the page it is already on.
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
    // A row that swaps the whole row set can resize the popover around a pointer that never
    // moved: the cursor ends up past the new edge, and the browser reads that as the pointer
    // leaving. Focus still inside is the same "still engaged with this menu" signal.
    const current = event.currentTarget;
    if (current instanceof Element && current.matches(':focus-within')) return;
    on.scheduleClose();
  }}
  @focusin=${on.cancelClose}
  @focusout=${(event: FocusEvent) => {
    // Tab moving among this menu's own rows fires `focusout` too, so only a focus that actually
    // leaves the menu schedules the close. A row that swaps the whole row set removes the focused
    // element before anything else claims focus, which fires this with no `relatedTarget`, not
    // distinguishable from a real outside press: `cancelClose` on `@focusin` is what saves that
    // case, once the host moves focus into the new row set.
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
