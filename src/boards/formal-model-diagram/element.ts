import { html, nothing, type CSSResultGroup, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { CommentTargetOption } from '../../core/types';

import { defineCode } from '../../components/code/index';
import { defineTagFilter } from '../../components/tag-filter/index';
import { BoardChromeBase } from '../base/element';
import { tagCounts } from '../base/model';
import { formalModelMessages, type FormalModelMessages } from './messages';
import {
  EMPTY_FORMAL_MODEL,
  parseFormalModel,
  type Action,
  type FormalModelData,
  type FormalModelSelection,
  type Invariant,
  type Machine,
  type Variable,
} from './model';
import {
  accessOf,
  crossInvariants,
  currentPane,
  kindLabel,
  localInvariants,
  machineMeta,
  nextPane,
  panesOf,
  statusLabel,
  statelessVariables,
  tagListsOf,
  targetsOf,
  targetSegments,
  touchedVariables,
  variableGroups,
  visibleModel,
  type AccessKind,
  type Pane,
} from './present';
import { formalModelStyles } from './styles';

const PANE_CONVERTER = {
  fromAttribute: (value: string | null): Pane => (value === 'states' ? 'states' : value === 'code' ? 'code' : 'model'),
  toAttribute: (value: Pane): string => value,
};

/** Drops the keys whose value is `null` (an optional field the nested schema would reject as `null`). */
const omitNull = (value: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== null));

/**
 * `<dpk-board-formal-model-diagram>` — a formal model read three ways.
 *
 * The state variables, the actions that guard and change them, and the
 * invariants that must hold, read as a document (Model); each state machine
 * drawn by `dpk-board-state-diagram` (State diagram); and the formal source
 * itself (Code). A segmented control switches between the panes, all of which
 * stay in the DOM so their comment anchors and the nested board survive a
 * switch.
 *
 * The design follows the reference page it was extracted from: the Quint
 * expressions are hidden until asked for, the model reads as cards with the
 * actions beside it, and a selected action marks the fields it reads and
 * writes. Board, not component: the model is a meaning of its own, and the
 * state-diagram pane is another board, composed by tag.
 */
export class DpkBoardFormalModelDiagram extends BoardChromeBase<FormalModelData, FormalModelSelection> {
  static override styles: CSSResultGroup = formalModelStyles;

  static override properties = {
    ...BoardChromeBase.properties,
    pane: { type: String, converter: PANE_CONVERTER },
  };

  /** The pane the author opens on (`model` by default). The reader's own pick is not recorded. */
  declare pane: Pane;

  /** The reader's chosen pane, or `null` before they choose one. */
  #pane: Pane | null = null;
  /** Whether the Quint expressions are shown in the Model pane (off by default). */
  #showExpr = false;
  /** Whether action parameters are shown in the Model pane (on by default). */
  #showParams = true;
  /** Each machine's JSON child, serialized once per data change so the nested board is not re-parsed on every render. */
  #machineJson = new Map<string, string>();
  #machineSignature = '';

  /**
   * The nested state diagrams' own comment targets, read after each render.
   * They are a second provider, so the board re-publishes its component
   * snapshot with them merged in — the page reads only this board's snapshot,
   * not its shadow root, and would otherwise lose the nested comments.
   */
  #nestedTargets: readonly CommentTargetOption[] = [];
  #nestedSignature = '';

  constructor() {
    super();
    this.pane = 'model';
  }

  override connectedCallback(): void {
    defineCode();
    defineTagFilter();
    super.connectedCallback();
    this.#buildMachineJson();
    this.addEventListener('dpk-comment-submit', this.#onNestedComment);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('dpk-comment-submit', this.#onNestedComment);
  }

  /**
   * A nested state diagram has no draft of its own, so its composer emits a
   * cancelable `dpk-comment-submit` that nothing in its own tree accepts. When
   * this board is a page's content it takes that submission and records it in
   * its own draft (the page's), cancelling the event once saved; embedded in a
   * view, the view handles it as it handles any component's, so this listens
   * only when hosted.
   */
  readonly #onNestedComment = (event: Event): void => {
    if (this.board === null || !(event instanceof CustomEvent) || !event.cancelable) return;
    const detail: unknown = event.detail;
    if (typeof detail !== 'object' || detail === null) return;
    const { target, body } = detail as { target?: unknown; body?: unknown };
    if (typeof target !== 'string' || typeof body !== 'string') return;
    if (!this.commentTargets.some((option) => option.value === target)) return;
    if (this.api.comment(target, body).ok) event.preventDefault();
  };

  protected override parseData(input: unknown): FormalModelData {
    return parseFormalModel(input);
  }

  protected override emptyData(): FormalModelData {
    return EMPTY_FORMAL_MODEL;
  }

  protected override defaultHeading(): string {
    return formalModelMessages(this.locale).paneModel;
  }

  protected override shellClass(): string {
    return 'formal-model';
  }

  protected override isEmpty(): boolean {
    return this.items().variables.length === 0;
  }

  protected override emptyMessage(): string {
    return formalModelMessages(this.locale).empty;
  }

  protected override tagItems(): readonly (readonly string[])[] {
    return tagListsOf(this.items());
  }

  protected override statsText(): string {
    const m = formalModelMessages(this.locale);
    const data = this.items();
    return m.stats(data.variables.length, data.actions.length);
  }

  protected override commentItems(): readonly CommentTargetOption[] {
    const m = formalModelMessages(this.locale);
    return targetsOf(this.items(), m).map((target) => ({
      value: this.commentRef(target.kind, ...targetSegments(target)),
      label: target.label,
    }));
  }

  /**
   * The nested state diagrams' states and transitions are their own comment
   * targets. Sitting in a view, that view's shadow-root scan finds the nested
   * board directly; but as a page's content the page reads only this board's
   * `componentSnapshot`, not its shadow root — so there the nested targets are
   * folded into this board's own, and the snapshot is re-published after each
   * render (see `updated`) so a nested comment actually reaches the page's draft.
   */
  override get commentTargets(): readonly CommentTargetOption[] {
    const own = super.commentTargets;
    if (this.board === null) return own;
    return [...own, ...this.#nestedTargets];
  }

  protected override updated(): void {
    super.updated();
    if (this.board === null) return;
    const nested = [...this.renderRoot.querySelectorAll<Element>('dpk-board-state-diagram')].flatMap((board) => {
      const targets: unknown = Reflect.get(board, 'commentTargets');
      return Array.isArray(targets) ? (targets as readonly CommentTargetOption[]) : [];
    });
    const signature = JSON.stringify(nested);
    if (signature === this.#nestedSignature) return;
    this.#nestedSignature = signature;
    this.#nestedTargets = nested;
    const provider = this.id !== '' ? this.id : (this.board ?? this.tagName.toLowerCase());
    this.controller.setComponentSnapshot({
      targets: [...this.commentTargets],
      providers: [{ id: provider, results: this.elementActionResults }],
    });
  }

  /**
   * The nested boards read a JSON child, so each machine's turns into one
   * string, rebuilt only when the data actually changed. Running from
   * `refreshContent` (not from a `data` property change) covers the JSON
   * child path, which applies its data without touching the reactive property.
   */
  protected override refreshContent(): void {
    const machines = this.items().machines;
    const signature = JSON.stringify(machines);
    if (signature === this.#machineSignature) return;
    this.#machineSignature = signature;
    this.#buildMachineJson();
  }

  /** The JSON child each nested state diagram reads: the shape `dpk-board-state-diagram` parses. */
  #buildMachineJson(): void {
    const next = new Map<string, string>();
    for (const machine of this.items().machines) {
      // The nested board's schema takes these as optional strings, not `null`: leave an absent one out.
      next.set(
        machine.id,
        JSON.stringify({
          states: machine.states.map((state) => omitNull({ ...state })),
          transitions: machine.transitions.map((transition) => omitNull({ ...transition })),
        }),
      );
    }
    this.#machineJson = next;
  }

  #currentPane(): Pane {
    return currentPane(panesOf(this.items()), this.#pane ?? this.pane);
  }

  async #selectPane(pane: Pane): Promise<void> {
    if (pane === this.#currentPane()) return;
    this.#pane = pane;
    this.requestUpdate();
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(`#fm-tab-${pane}`)?.focus();
  }

  readonly #onPaneKeydown = (event: KeyboardEvent): void => {
    const next = nextPane(event.key, this.#currentPane(), panesOf(this.items()));
    if (next === null) return;
    event.preventDefault();
    void this.#selectPane(next);
  };

  readonly #onTagFilter = (event: CustomEvent<{ active: readonly string[]; match: 'all' | 'any' }>): void => {
    event.stopPropagation();
    this.tagFilter = { active: event.detail.active, match: event.detail.match };
  };

  // -------------------------------------------------------------------- view

  protected override render(): TemplateResult {
    this.prepareRender();
    const m = formalModelMessages(this.locale);
    const data = this.items();
    const current = this.#currentPane();
    return html`
      <dpk-dialog-panel
        class=${this.shellClass()}
        chrome=${this.panelChrome()}
        ?maximizable=${this.frameControls}
        ?resizable=${this.frameControls}
        heading=${this.heading ?? this.defaultHeading()}
        subject=${this.subject ?? nothing}
        @dpk-maximize-change=${() => this.closeComposer()}
      >
        ${this.#renderToolbar(data, current, m)}
        ${
          this.dataError !== null
            ? html`<p class="fm-notice" role="alert">${m.dataError}<br />${this.dataError}</p>`
            : this.isEmpty()
              ? html`<p class="fm-empty">${this.emptyMessage()}</p>`
              : html`${this.#renderModel(data, m, current)} ${this.#renderStates(data, m, current)}
                ${this.#renderCode(data, current)}`
        }
      </dpk-dialog-panel>
      ${this.renderSelection()}
    `;
  }

  /**
   * The one row above the panes: the pane switch, the tag filter and the
   * reader's toggles. `chrome="none"` drops the frame's controls (the tag
   * filter, the stats) but keeps the pane switch — without it a figure has no
   * way to reach its panes.
   */
  #renderToolbar(data: FormalModelData, current: Pane, m: FormalModelMessages): TemplateResult | typeof nothing {
    const panes = panesOf(data);
    const tags = this.chromeless ? [] : tagCounts(this.tagItems());
    const switchUi =
      panes.length < 2
        ? nothing
        : html`<div class="dpk-segmented fm-panes" role="tablist" aria-label=${m.panes} @keydown=${this.#onPaneKeydown}>
            ${repeat(
              panes,
              (pane) => pane,
              (pane) => html`<button
                type="button"
                role="tab"
                id="fm-tab-${pane}"
                aria-selected=${pane === current ? 'true' : 'false'}
                aria-controls="fm-pane-${pane}"
                tabindex=${pane === current ? 0 : -1}
                @click=${() => void this.#selectPane(pane)}
              >
                ${this.#paneLabel(pane, m)}
              </button>`,
            )}
          </div>`;
    if (this.chromeless) {
      return switchUi === nothing ? nothing : html`<div slot="toolbar" class="diagram-toolbar-rows">${switchUi}</div>`;
    }
    return html`<div slot="toolbar" class="diagram-toolbar-rows">
      <div class="diagram-toolbar">
        ${
          tags.length === 0
            ? nothing
            : html`<dpk-tag-filter
                bare
                .tags=${tags}
                .active=${this.tagFilter.active}
                .match=${this.tagFilter.match}
                @dpk-tag-filter-change=${this.#onTagFilter}
              ></dpk-tag-filter>`
        }
        ${switchUi}
        <div class="diagram-toolbar-actions">
          ${this.#renderModelToggles(current, m)}
          <span class="diagram-stats">${this.statsText()}</span>
        </div>
      </div>
    </div>`;
  }

  #paneLabel(pane: Pane, m: FormalModelMessages): string {
    return pane === 'model' ? m.paneModel : pane === 'states' ? m.paneStates : m.paneCode;
  }

  /** The expression / parameter toggles read only in the Model pane. */
  #renderModelToggles(current: Pane, m: FormalModelMessages): TemplateResult | typeof nothing {
    if (current !== 'model') return nothing;
    return html`<button
        type="button"
        class="dpk-btn"
        aria-pressed=${this.#showExpr ? 'true' : 'false'}
        @click=${() => {
          this.#showExpr = !this.#showExpr;
          this.requestUpdate();
        }}
      >
        ${m.showExpr}
      </button>
      <button
        type="button"
        class="dpk-btn"
        aria-pressed=${this.#showParams ? 'true' : 'false'}
        @click=${() => {
          this.#showParams = !this.#showParams;
          this.requestUpdate();
        }}
      >
        ${m.showParams}
      </button>`;
  }

  /**
   * The read/write key. Always drawn (advice 1.2): a legend that appears only
   * while an action is selected would shift the actions under the reader's
   * pointer the moment they pick one.
   */
  #renderLegend(m: FormalModelMessages): TemplateResult {
    return html`<div class="fm-legend">
      ${(['R', 'W', 'RW'] as const).map(
        (kind) => html`<span class="fm-legend-item"
          ><span class="fm-access-badge" data-access=${kind}>${kind}</span
          >${kind === 'R' ? m.read : kind === 'W' ? m.write : m.both}</span
        >`,
      )}
    </div>`;
  }

  #renderModel(data: FormalModelData, m: FormalModelMessages, current: Pane): TemplateResult {
    const visible = visibleModel(data, this.tagFilter);
    const groups = variableGroups({ ...data, variables: visible.variables });
    const cross = crossInvariants({ ...data, invariants: visible.invariants });
    const selection = this.selection?.kind === 'action' ? this.selection.id : null;
    const access = selection === null ? null : accessOf(data, selection);
    const touched = selection === null ? null : touchedVariables(data, selection);
    const localById = new Map(data.variables.map((variable) => [variable.id, localInvariants(data, variable.id)]));
    return html`<section
      id="fm-pane-model"
      role="tabpanel"
      aria-labelledby="fm-tab-model"
      class=${`fm-pane fm-model${this.#showExpr ? '' : ' fm-hide-expr'}`}
      ?hidden=${current !== 'model'}
    >
      ${this.#renderLegend(m)}
      <div class="fm-body">
        <div class="fm-groups">
          ${groups.map((entry) =>
            entry.group === null
              ? html`<div class="fm-cards">
                  ${entry.variables.map((variable) =>
                    this.#renderCard(variable, localById.get(variable.id) ?? [], access, touched),
                  )}
                </div>`
              : html`<section class="fm-group">
                  <span class="fm-group-label" data-dpk-target=${this.commentRef('group', entry.group.id)}
                    >${entry.group.label}</span
                  >
                  <div class="fm-cards">
                    ${entry.variables.map((variable) =>
                      this.#renderCard(variable, localById.get(variable.id) ?? [], access, touched),
                    )}
                  </div>
                </section>`,
          )}
          ${
            cross.length === 0
              ? nothing
              : html`<section class="fm-cross">
                  <p class="fm-cross-label">${m.crossInvariants}</p>
                  <div class="fm-cross-grid">${cross.map((invariant) => this.#renderCross(invariant, m))}</div>
                </section>`
          }
        </div>
        <aside class="fm-actions" aria-label=${m.actions}>
          <div class="fm-actions-head">
            <span>${m.actions}</span>
            <span class="fm-actions-count">${visible.actions.length}</span>
          </div>
          <ul class="fm-action-list">
            ${repeat(
              visible.actions,
              (action) => action.id,
              (action) => this.#renderAction(action, m),
            )}
          </ul>
        </aside>
      </div>
    </section>`;
  }

  #renderCard(
    variable: Variable,
    invariants: readonly Invariant[],
    access: ReadonlyMap<string, AccessKind> | null,
    touched: ReadonlySet<string> | null,
  ): TemplateResult {
    const m = formalModelMessages(this.locale);
    return html`<article
      class="fm-card"
      data-variable=${variable.id}
      data-dpk-target=${this.commentRef('var', variable.id)}
      data-dim=${touched !== null && !touched.has(variable.id) ? 'true' : nothing}
    >
      <header class="fm-card-head">
        <span class="fm-card-name" title=${variable.id}>${variable.id}</span>
        <span class="fm-card-label">${variable.label}</span>
        <span class="fm-signature" title=${variable.signature}>${variable.signature}</span>
      </header>
      <ul class="fm-fields">
        ${variable.fields.map((field) => {
          const key = `${variable.id}.${field.name}`;
          const kind = access?.get(key) ?? access?.get(variable.id);
          return html`<li
            class="fm-field"
            data-dpk-target=${this.commentRef('field', variable.id, field.name)}
            title=${[field.description, field.ref === null ? '' : `→ ${field.ref}`].filter(Boolean).join('\n')}
          >
            <span class="fm-field-main">
              <span class="fm-field-name">${field.name}</span>
              ${field.key ? html`<span class="fm-tag" data-tag="key">${m.key}</span>` : nothing}
              ${
                field.ref === null
                  ? nothing
                  : html`<span class="fm-tag" data-tag="ref" title=${m.ref(field.ref)}>${m.refTag}</span>`
              }
            </span>
            <span class="fm-field-type">${field.type}</span>
            <span class="fm-access" data-access=${kind ?? nothing} aria-hidden="true">${kind ?? ''}</span>
          </li>`;
        })}
      </ul>
      ${
        invariants.length === 0
          ? nothing
          : html`<div class="fm-invs">
              <p class="fm-invs-label">${m.invariants}</p>
              ${invariants.map((invariant) => this.#renderInvariant(invariant, m))}
            </div>`
      }
    </article>`;
  }

  #renderInvariant(invariant: Invariant, m: FormalModelMessages): TemplateResult {
    return html`<div class="fm-inv" data-dpk-target=${this.commentRef('invariant', invariant.id)}>
      <div class="fm-inv-head">
        <span class="fm-inv-title">${invariant.title}</span>
        <span class="fm-status" data-status=${invariant.status}>${statusLabel(m, invariant.status)}</span>
      </div>
      ${invariant.bound === null ? nothing : html`<p class="fm-bound">${m.bound}: ${invariant.bound}</p>`}
      ${invariant.expr === null ? nothing : html`<pre class="fm-expr"><code>${invariant.expr}</code></pre>`}
    </div>`;
  }

  #renderCross(invariant: Invariant, m: FormalModelMessages): TemplateResult {
    const refs = [...new Set(invariant.refs.map((ref) => ref.split('.')[0] ?? ref))];
    return html`<div class="fm-cross-card" data-dpk-target=${this.commentRef('invariant', invariant.id)}>
      <div class="fm-inv-head">
        <span class="fm-inv-title">${invariant.title}</span>
        <span class="fm-status" data-status=${invariant.status}>${statusLabel(m, invariant.status)}</span>
      </div>
      ${invariant.expr === null ? nothing : html`<pre class="fm-expr"><code>${invariant.expr}</code></pre>`}
      <div class="fm-cross-refs">${refs.map((ref) => html`<span class="fm-cross-ref">${ref}</span>`)}</div>
    </div>`;
  }

  #renderAction(action: Action, m: FormalModelMessages): TemplateResult {
    const selected = this.selection?.kind === 'action' && this.selection.id === action.id;
    return html`<li class="fm-action" data-action=${action.id} data-selected=${selected ? 'true' : 'false'}>
      <div class="fm-action-head">
        <button
          type="button"
          class="fm-action-name"
          aria-pressed=${selected ? 'true' : 'false'}
          data-dpk-target=${this.commentRef('action', action.id)}
          @click=${() => this.select(selected ? null : { kind: 'action', id: action.id })}
        >
          ${this.#actionSignature(action)}
        </button>
        <span class="fm-action-kind">${kindLabel(m, action.kind)}</span>
      </div>
      ${action.summary === null ? nothing : html`<p class="fm-action-summary">${action.summary}</p>`}
      ${
        action.guards.length === 0
          ? nothing
          : html`<ul class="fm-access-list">
              ${action.guards.map((guard) =>
                this.#renderAccess(action, 'R', guard.key, guard.target, guard.label, guard.expr, m, 'guard'),
              )}
            </ul>`
      }
      ${
        action.effects.length === 0
          ? nothing
          : html`<ul class="fm-access-list">
              ${action.effects.map((effect) =>
                this.#renderAccess(action, 'W', effect.key, effect.target, effect.label, effect.expr, m, 'effect'),
              )}
            </ul>`
      }
    </li>`;
  }

  #actionSignature(action: Action): string {
    return this.#showParams && action.params !== '' ? `${action.id}(${action.params})` : `${action.id}()`;
  }

  #renderAccess(
    action: Action,
    kind: 'R' | 'W',
    key: string,
    target: string,
    label: string,
    expr: string | null,
    m: FormalModelMessages,
    what: 'guard' | 'effect',
  ): TemplateResult {
    const ref = what === 'guard' ? this.commentRef('guard', action.id, key) : this.commentRef('effect', action.id, key);
    return html`<li class="fm-access-row" data-dpk-target=${ref}>
      <span class="fm-access-badge" data-access=${kind} title=${kind === 'R' ? m.read : m.write}>${kind}</span>
      <span class="fm-access-body">
        <span class="fm-access-label">${label}</span>
        <span class="fm-access-target">${target}</span>
        ${expr === null ? nothing : html`<code class="fm-expr">${expr}</code>`}
      </span>
    </li>`;
  }

  #renderStates(data: FormalModelData, m: FormalModelMessages, current: Pane): TemplateResult | typeof nothing {
    if (data.machines.length === 0) return nothing;
    const stateless = statelessVariables(data);
    return html`<section
      id="fm-pane-states"
      role="tabpanel"
      aria-labelledby="fm-tab-states"
      class="fm-pane fm-states"
      ?hidden=${current !== 'states'}
    >
      ${
        data.module.source === null
          ? nothing
          : html`<p class="fm-source">${m.source}: <code>${data.module.source}</code></p>`
      }
      <div class="fm-machines">${data.machines.map((machine) => this.#renderMachine(machine, m))}</div>
      ${
        stateless.length === 0
          ? nothing
          : html`<section class="fm-stateless">
              <p class="fm-stateless-label">${m.stateless}</p>
              <ul>
                ${stateless.map(
                  (variable) => html`<li data-dpk-target=${this.commentRef('var', variable.id)}>
                    <span>${variable.label}</span>
                    <code>${variable.signature}</code>
                  </li>`,
                )}
              </ul>
            </section>`
      }
    </section>`;
  }

  #renderMachine(machine: Machine, m: FormalModelMessages): TemplateResult {
    const meta = machineMeta(machine);
    return html`<section
      class="fm-machine"
      data-machine=${machine.id}
      data-dpk-target=${this.commentRef('machine', machine.id)}
    >
      <h3 class="fm-machine-name">${machine.name}</h3>
      ${machine.derive === null ? nothing : html`<p class="fm-machine-derive">${machine.derive}</p>`}
      <dpk-board-state-diagram
        id=${this.#nestedId(machine.id)}
        chrome="none"
        heading=${machine.name}
        subject=${machine.name}
        ><script type="application/json" .textContent=${this.#machineJson.get(machine.id) ?? ''}></script
      ></dpk-board-state-diagram>
      <dl class="fm-machine-meta">
        <dt>${m.machineVariable}</dt>
        <dd><code>${meta.variables.join(', ')}</code></dd>
        <dt>${m.machineInitial}</dt>
        <dd>
          ${meta.initial.length === 0 ? html`<span>${m.none}</span>` : meta.initial.map((name) => html`<span>${name}</span>`)}
        </dd>
        <dt>${m.machineTerminal}</dt>
        <dd>
          ${
            meta.terminal.length === 0
              ? html`<span>${m.none}</span>`
              : meta.terminal.map((name) => html`<span>${name}</span>`)
          }
        </dd>
      </dl>
    </section>`;
  }

  /** The nested board's own id: the outer provider plus the machine, so the two never collide. */
  #nestedId(machine: string): string | undefined {
    const provider = this.id !== '' ? this.id : this.board;
    return provider === null ? undefined : `${provider}__${machine}`;
  }

  #renderCode(data: FormalModelData, current: Pane): TemplateResult | typeof nothing {
    if (data.code === null) return nothing;
    const filename = data.code.filename ?? `${data.module.name}.qnt`;
    return html`<section
      id="fm-pane-code"
      role="tabpanel"
      aria-labelledby="fm-tab-code"
      class="fm-pane fm-code"
      ?hidden=${current !== 'code'}
    >
      <dpk-code
        language=${data.code.language}
        filename=${filename}
        data-dpk-target=${this.commentRef('code')}
        .code=${data.code.text}
      ></dpk-code>
    </section>`;
  }
}
