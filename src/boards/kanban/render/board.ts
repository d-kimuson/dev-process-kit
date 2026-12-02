import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { SelectionBarActionDetail } from '../../../components/selection-bar/index';
import type { BoardChrome } from '../../base/element';
import type { DiagramMessages } from '../../base/messages';
import type {
  KanbanAddView,
  KanbanBoardView,
  KanbanCardView,
  KanbanColumnView,
  KanbanSelectionBarView,
} from '../present';

import { linkIcon } from '../../../components/atoms/render/link';

export type KanbanHandlers = {
  readonly selectColumn: (id: string) => void;
  readonly pickCard: (event: MouseEvent | KeyboardEvent, id: string) => void;
  readonly cardKey: (event: KeyboardEvent, id: string) => void;
  readonly dragStart: (event: DragEvent, id: string) => void;
  readonly dragEnd: () => void;
  readonly dragOver: (event: DragEvent, column: string) => void;
  readonly dragLeave: (event: DragEvent) => void;
  readonly drop: (event: DragEvent, column: string) => void;
  readonly startAdding: (column: string) => void;
  readonly changeAdding: (column: string, value: string) => void;
  readonly addKey: (event: KeyboardEvent, column: string) => void;
  readonly bulkAction: (detail: SelectionBarActionDetail) => void;
  readonly clearPicked: () => void;
  readonly closeComposer: () => void;
};

export type KanbanShellProps = {
  readonly shellClass: string;
  readonly chrome: BoardChrome | typeof nothing;
  readonly frameControls: boolean;
  readonly heading: string | typeof nothing;
  readonly toolbar: TemplateResult | typeof nothing;
  readonly dataError: string | null;
  readonly empty: string | null;
  readonly board: KanbanBoardView | null;
  readonly selectionBar: KanbanSelectionBarView | null;
  readonly selection: TemplateResult | typeof nothing;
  readonly m: DiagramMessages;
};

export const renderShell = (props: KanbanShellProps, handlers: KanbanHandlers): TemplateResult => html`
  <dpk-dialog-panel
    class=${props.shellClass}
    chrome=${props.chrome}
    header="none"
    ?maximizable=${props.frameControls}
    ?resizable=${props.frameControls}
    heading=${props.heading}
    @dpk-maximize-change=${() => handlers.closeComposer()}
  >
    ${props.toolbar}
    ${
      props.dataError !== null
        ? html`<p class="kanban-notice" role="alert">${props.m.dataError}<br />${props.dataError}</p>`
        : props.empty !== null
          ? html`<p class="kanban-empty">${props.empty}</p>`
          : props.board === null
            ? nothing
            : renderBoard(props.board, handlers)
    }
  </dpk-dialog-panel>
  ${props.selection} ${props.selectionBar === null ? nothing : renderSelectionBar(props.selectionBar, handlers)}
`;

export const renderBoard = (view: KanbanBoardView, handlers: KanbanHandlers): TemplateResult =>
  html`<div class="kanban-board">
    ${repeat(
      view.columns,
      (column) => column.id,
      (column) => renderColumn(column, handlers),
    )}
  </div>`;

const renderColumn = (column: KanbanColumnView, handlers: KanbanHandlers): TemplateResult => html`
  <section
    class=${column.className}
    data-column=${column.id}
    data-color=${column.color ?? nothing}
    aria-label=${column.label}
  >
    <div class="kanban-column-head">
      <button
        type="button"
        class="kanban-column-title"
        aria-pressed=${column.selected ? 'true' : 'false'}
        data-dpk-target=${column.target}
        title=${column.titleText}
        @click=${() => handlers.selectColumn(column.id)}
      >
        <span class="kanban-column-label">${column.label}</span>
        <span class="kanban-count" title=${column.countTitle ?? nothing}> ${column.countText} </span>
      </button>
    </div>
    ${column.description === null ? nothing : html`<p class="kanban-column-description">${column.description}</p>`}
    <div
      class="kanban-cards"
      @dragover=${(event: DragEvent) => handlers.dragOver(event, column.id)}
      @dragleave=${(event: DragEvent) => handlers.dragLeave(event)}
      @drop=${(event: DragEvent) => handlers.drop(event, column.id)}
    >
      ${repeat(
        column.cards,
        (card) => card.id,
        (card) => html`${column.dropBefore === card.id ? renderDropMarker() : nothing}${renderCard(card, handlers)}`,
      )}
      ${column.dropAtEnd ? renderDropMarker() : nothing}
    </div>
    ${renderAdd(column.add, column.id, handlers)}
  </section>
`;

const renderDropMarker = (): TemplateResult => html`<div class="kanban-drop-marker" aria-hidden="true"></div>`;

const renderCard = (card: KanbanCardView, handlers: KanbanHandlers): TemplateResult => html`
  <div class="kanban-card-slot">
    <div
      role="button"
      tabindex="0"
      draggable="true"
      class=${card.className}
      data-state=${card.dragging ? 'dragging' : nothing}
      data-card=${card.id}
      data-grill-questions=${card.grillQuestions ?? nothing}
      data-dpk-target=${card.target}
      title=${card.titleText}
      aria-pressed=${card.selected ? 'true' : 'false'}
      @click=${(event: MouseEvent) => handlers.pickCard(event, card.id)}
      @keydown=${(event: KeyboardEvent) => handlers.cardKey(event, card.id)}
      @dragstart=${(event: DragEvent) => handlers.dragStart(event, card.id)}
      @dragend=${() => handlers.dragEnd()}
    >
      <div class="dpk-card-head">
        <div class="dpk-card-title">${card.title}</div>
        <span class="dpk-card-key">${card.key}</span>
      </div>
      ${card.description === null ? nothing : html`<div class="dpk-card-text">${card.description}</div>`}
      ${
        card.tags.length === 0 && card.assignee === null && card.blocked === null
          ? nothing
          : html`<div class="dpk-card-row kanban-card-meta">
              ${card.tags.map((tag) => html`<span class="dpk-pill">${tag}</span>`)}
              ${
                card.blocked === null
                  ? nothing
                  : html`<span class="kanban-blocked" title=${card.blocked.title}>${card.blocked.text}</span>`
              }
              ${
                card.assignee === null
                  ? nothing
                  : html`<span class="kanban-assignee" style=${card.assignee.style}
                      ><span class="dpk-avatar" aria-hidden="true">${card.assignee.initial}</span
                      >${card.assignee.name}</span
                    >`
              }
            </div>`
      }
      ${card.links.length === 0 ? nothing : renderCardLinks(card)}
    </div>
    ${card.moveFailed ? html`<p class="kanban-error" role="alert">${card.moveError}</p>` : nothing}
  </div>
`;

const renderCardLinks = (card: KanbanCardView): TemplateResult =>
  html`<div class="dpk-card-row kanban-card-links">
    ${card.links.map(
      (link) =>
        html`<a
          class="link-chip"
          data-kind=${link.kind}
          href=${link.url}
          target="_blank"
          rel="noopener noreferrer"
          title=${link.title}
          draggable="false"
          tabindex="-1"
          @click=${(event: Event) => event.stopPropagation()}
          >${linkIcon(link.kind)}<span>${link.label}</span></a
        >`,
    )}
    ${card.moreLinks > 0 ? html`<span class="link-chip">+${card.moreLinks}</span>` : nothing}
  </div>`;

const renderAdd = (add: KanbanAddView, column: string, handlers: KanbanHandlers): TemplateResult =>
  html`<div class="kanban-add">
    ${
      add.kind === 'button'
        ? html`<button
            type="button"
            class="kanban-add-button"
            data-action="add"
            @click=${() => handlers.startAdding(column)}
          >
            ${add.label}
          </button>`
        : html`
            <input
              class="dpk-input"
              aria-label="${add.ariaLabel}"
              placeholder="${add.placeholder}"
              .value=${add.value}
              @input=${(event: Event) => {
                const input = event.currentTarget;
                if (input instanceof HTMLInputElement) handlers.changeAdding(column, input.value);
              }}
              @keydown=${(event: KeyboardEvent) => handlers.addKey(event, column)}
            />
            ${add.failed ? html`<span class="kanban-error" role="alert">${add.error}</span>` : nothing}
          `
    }
  </div>`;

export const renderSelectionBar = (view: KanbanSelectionBarView, handlers: KanbanHandlers): TemplateResult =>
  html`<dpk-selection-bar
    .count=${view.count}
    .actions=${view.actions}
    @dpk-selection-action=${(event: CustomEvent<SelectionBarActionDetail>) => handlers.bulkAction(event.detail)}
    @dpk-selection-clear=${() => handlers.clearPicked()}
  ></dpk-selection-bar>`;

export const renderCardDetail = (props: {
  readonly card: unknown;
  readonly data: unknown;
  readonly messages: unknown;
  readonly actions: unknown;
}): TemplateResult =>
  html`<dpk-internal-kanban-card-detail
    .card=${props.card}
    .data=${props.data}
    .messages=${props.messages}
    .actions=${props.actions}
  ></dpk-internal-kanban-card-detail>`;

export const renderMembersSection = (props: {
  readonly rows: unknown;
  readonly messages: unknown;
  readonly actions: unknown;
}): TemplateResult =>
  html`<dpk-internal-kanban-settings-section
    .rows=${props.rows}
    .messages=${props.messages}
    .actions=${props.actions}
  ></dpk-internal-kanban-settings-section>`;
