import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { BoardChrome } from '../../base/element';
import type { FormalModelMessages } from '../messages';
import type { Pane, StatesView, ToolbarView } from '../present';
import type { CommentRef } from './world';

import { searchIcon } from './icons';

export type ShellProps = {
  readonly pane: Pane | 'none';
  readonly showExpr: boolean;
  readonly showParams: boolean;
  readonly drawer: boolean;
  readonly drawerWidth: number;
  readonly chrome: BoardChrome | typeof nothing;
  readonly canvas: boolean;
  readonly frameControls: boolean;
  readonly heading: string;
  readonly toolbar: TemplateResult;
  /** The notice in place of the panes: the data error or the empty message. */
  readonly notice:
    | { readonly kind: 'error'; readonly error: string }
    | { readonly kind: 'empty'; readonly text: string }
    | null;
  readonly panes: readonly (TemplateResult | typeof nothing)[];
  readonly selection: unknown;
};

export type ShellHandlers = {
  readonly maximize: () => void;
  readonly dismiss: (event: Event) => void;
  readonly keydown: (event: KeyboardEvent) => void;
};

export const renderShell = (props: ShellProps, m: FormalModelMessages, handlers: ShellHandlers): TemplateResult => html`
  <div
    class="qc-root"
    data-pane=${props.pane}
    data-show-expr=${props.showExpr ? 'true' : 'false'}
    data-qc-params=${props.showParams ? 'open' : 'closed'}
  >
    <dpk-dialog-panel
      class=${`qc-panel${props.drawer ? ' has-drawer' : ''}`}
      style=${`--qc-drawer-w:${props.drawerWidth}px`}
      chrome=${props.chrome}
      header="none"
      ?canvas=${props.canvas}
      ?maximizable=${props.frameControls}
      ?resizable=${props.frameControls}
      initial="actual"
      align="center"
      heading=${props.heading}
      @dpk-maximize-change=${handlers.maximize}
      @dpk-canvas-dismiss=${handlers.dismiss}
      @keydown=${handlers.keydown}
    >
      ${props.toolbar}
      ${
        props.notice?.kind === 'error'
          ? html`<p class="fm-notice fm-pane" role="alert">${m.dataError}<br />${props.notice.error}</p>`
          : props.notice?.kind === 'empty'
            ? html`<p class="fm-empty fm-pane">${props.notice.text}</p>`
            : props.panes
      }
    </dpk-dialog-panel>
  </div>
  ${props.selection}
`;

export type ToolbarHandlers = {
  readonly selectPane: (pane: Pane) => void;
  readonly paneKeydown: (event: KeyboardEvent) => void;
  readonly tagFilter: (event: CustomEvent<{ active: readonly string[]; match: 'all' | 'any' }>) => void;
  readonly search: (event: Event) => void;
};

/**
 * The one control row. The pane switch is the row's last item, pinned to
 * its right end, so it sits at the same place in every pane; what only the
 * Model pane reads (the filter, the search) comes before it and never pushes it.
 */
export const renderToolbar = (view: ToolbarView, m: FormalModelMessages, handlers: ToolbarHandlers): TemplateResult => {
  const switchUi =
    view.panes.length === 0
      ? nothing
      : html`<div class="dpk-segmented fm-panes" role="tablist" aria-label=${m.panes} @keydown=${handlers.paneKeydown}>
          ${repeat(
            view.panes,
            (pane) => pane,
            (pane) => html`<button
              type="button"
              role="tab"
              id="fm-tab-${pane}"
              aria-selected=${pane === view.current ? 'true' : 'false'}
              aria-controls="fm-pane-${pane}"
              tabindex=${pane === view.current ? 0 : -1}
              @click=${() => handlers.selectPane(pane)}
            >
              ${pane === 'model' ? m.paneModel : pane === 'states' ? m.paneStates : m.paneCode}
            </button>`,
          )}
        </div>`;
  return html`<div slot="toolbar" class="fm-toolbar">
    <div class="fm-toolbar-filter">
      ${
        view.tags.length === 0
          ? nothing
          : html`<dpk-tag-filter
              bare
              .tags=${view.tags}
              .active=${view.tagFilter.active}
              .match=${view.tagFilter.match}
              @dpk-tag-filter-change=${handlers.tagFilter}
            ></dpk-tag-filter>`
      }
    </div>
    ${
      view.search === null
        ? nothing
        : html`<div class="fm-toolbar-actions qc-actions">
            <label class="qc-search">
              ${searchIcon}
              <input
                class="dpk-input"
                type="search"
                autocomplete="off"
                spellcheck="false"
                placeholder=${m.search}
                aria-label=${m.search}
                .value=${view.search}
                @input=${handlers.search}
              />
            </label>
          </div>`
    }
    ${switchUi}
  </div>`;
};

/** The State-diagram pane: each machine drawn by the nested state-diagram board, then the models no machine draws. */
export const renderStates = (
  view: StatesView,
  hidden: boolean,
  m: FormalModelMessages,
  ref: CommentRef,
): TemplateResult => html`<section
  id="fm-pane-states"
  role="tabpanel"
  aria-labelledby="fm-tab-states"
  class="fm-pane fm-states"
  ?hidden=${hidden}
>
  ${view.source === null ? nothing : html`<p class="fm-source"><code>${view.source}</code></p>`}
  <div class="fm-machines">
    ${view.machines.map(
      (machine) => html`<section
        class=${machine.diff === 'same' ? 'fm-machine' : `fm-machine is-${machine.diff}`}
        data-machine=${machine.id}
        data-status=${machine.diff}
        data-dpk-target=${ref('machine', machine.id)}
      >
        <h3 class="fm-machine-name">
          <span>${machine.name}</span>${
            machine.diff === 'same'
              ? nothing
              : html`<span class="qc-diff-badge is-${machine.diff}"
                  ><span aria-hidden="true">${machine.symbol}</span>${m.diffLabel(machine.diff)}</span
                >`
          }
        </h3>
        ${machine.derive === null ? nothing : html`<p class="fm-machine-derive">${machine.derive}</p>`}
        <dpk-board-state-diagram id=${machine.nestedId ?? nothing} chrome="none" heading=${machine.name}
          ><script type="application/json" .textContent=${machine.json}></script
        ></dpk-board-state-diagram>
        <dl class="fm-machine-meta">
          <dt>${m.machineModel}</dt>
          <dd><code>${machine.model}</code></dd>
          <dt>${m.machineInitial}</dt>
          <dd>
            ${machine.initial.length === 0 ? html`<span>${m.none}</span>` : machine.initial.map((name) => html`<span>${name}</span>`)}
          </dd>
          <dt>${m.machineTerminal}</dt>
          <dd>
            ${machine.terminal.length === 0 ? html`<span>${m.none}</span>` : machine.terminal.map((name) => html`<span>${name}</span>`)}
          </dd>
        </dl>
      </section>`,
    )}
  </div>
  ${
    view.stateless.length === 0
      ? nothing
      : html`<section class="fm-stateless">
          <p class="fm-stateless-label">${m.stateless}</p>
          <ul>
            ${view.stateless.map(
              (model) => html`<li>
                <span>${model.label}</span>
                <code>${model.signature}</code>
              </li>`,
            )}
          </ul>
        </section>`
  }
</section>`;

export type CodeHandlers = {
  readonly ref: CommentRef;
  /** The slot's assigned elements changed, so whether the pane exists may have too. */
  readonly slotChange: () => void;
};

/**
 * The Code pane is the author's: whatever is slotted into it, in the view's own
 * light DOM. The whole pane stays one comment target.
 */
export const renderCode = (hidden: boolean, handlers: CodeHandlers): TemplateResult => html`<section
  id="fm-pane-code"
  role="tabpanel"
  aria-labelledby="fm-tab-code"
  class="fm-pane fm-code"
  ?hidden=${hidden}
>
  <div class="fm-code-body" data-dpk-target=${handlers.ref('code')}>
    <slot name="code" @slotchange=${handlers.slotChange}></slot>
  </div>
</section>`;
