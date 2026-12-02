/**
 * `AppElement` owns when it is open, the close delay (so moving the pointer from
 * the trigger into the popover does not close it) and which view is showing;
 * this module is the pure half.
 */
import { html, nothing, type TemplateResult } from 'lit';

import { onCommit } from '../../lib/dom/events';
import { iconCheck, iconClose } from '../icons';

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
  readonly switcherCount: (count: number) => string;
};

export type SwitcherTriggerIntents = {
  readonly open: () => void;
  /** A moment out, so crossing the gap to the menu does not cancel it. */
  readonly scheduleClose: () => void;
};

export type SwitcherMenuIntents = {
  readonly cancelClose: () => void;
  readonly scheduleClose: () => void;
};

export const renderSwitcherTrigger = (
  icon: () => TemplateResult,
  open: boolean,
  boardCount: number,
  m: SwitcherMessages,
  on: SwitcherTriggerIntents,
  /** The trigger's own label names the page shown, so no second label stands beside the icon. */
  active: { readonly active: string | null } = { active: null },
): TemplateResult => {
  const label =
    active.active === null ? m.switcherCount(boardCount) : `${active.active} · ${m.switcherCount(boardCount)}`;
  return html`<button
    class="dpk-chrome-action dpk-page-switcher-trigger"
    type="button"
    aria-haspopup="menu"
    aria-controls=${SWITCHER_ID}
    aria-expanded=${open ? 'true' : 'false'}
    aria-label=${label}
    data-tooltip=${label}
    @pointerenter=${on.open}
    @pointerleave=${on.scheduleClose}
    @focus=${on.open}
    @click=${on.open}
  >
    ${icon()}
    ${
      // A single page is nothing to choose between; from two on the count shows as quiet inline
      // text, never the corner badge used elsewhere for something unread.
      boardCount > 1 ? html`<span class="dpk-page-switcher-count" aria-hidden="true">${boardCount}</span>` : nothing
    }
  </button>`;
};

export const renderSwitcherMenu = (
  rows: readonly SwitcherRow[],
  m: SwitcherMessages,
  on: SwitcherMenuIntents,
): TemplateResult => html`<div
  id=${SWITCHER_ID}
  class="dpk-settings dpk-page-switcher-menu"
  popover="manual"
  role="menu"
  aria-label=${m.switcher}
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
