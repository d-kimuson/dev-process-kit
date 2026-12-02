import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { SelectionBarActionDetail } from '../../components/selection-bar/index';
import type { ContextMenuGroup, ContextMenuRequest } from '../../core/context-menu/types';
import type { Locale } from '../../core/i18n';
import type { PanelDetail } from '../../core/panel/dom/host';
import type { ElementActionStep } from '../../core/replay';
import type { BoundSettingsSection } from '../../core/shell/contracts';
import type { ActionTarget, CommentTargetOption, DraftAction } from '../../core/types';
import type { CardDetailActions } from './components/card-detail';

import { cardAtom } from '../../components/atoms/render/card';
import { linkStyles } from '../../components/atoms/render/link';
import { defaultMemberTone } from '../../core/members';
import { createEntityId, targetRef } from '../../core/target';
import { copyText } from '../../lib/dom/clipboard';
import { BoardChromeBase } from '../base/element';
import { elementRefSegments, tagStateMatches, type ElementActionRequest } from '../base/model';
import { chromeStyles } from '../base/styles';
import { bulkMoveActions, bulkTagActions, tagCoverage } from './bulk';
import { kanbanMessages } from './messages';
import {
  ADD_CARD,
  ADD_CARD_BLOCKER,
  ADD_MEMBER,
  allCards,
  cardKey,
  DELETE_MEMBER,
  emptyKanbanData,
  findCard,
  isSamePosition,
  memberRowsOf,
  MOVE_CARD,
  parseKanbanData,
  REMOVE_CARD_BLOCKER,
  REORDER_MEMBER,
  SET_MEMBER_NAME,
  SET_MEMBER_TONE,
  applyKanbanElementAction,
  visibleKanban,
  type KanbanCard,
  type KanbanData,
  type KanbanPosition,
} from './model';
import {
  presentBoard,
  presentBulk,
  presentCardDetail,
  presentCardRange,
  presentSelectionBar,
  presentTogglePick,
  type KanbanBoardView,
  type KanbanSelection,
  type KanbanSource,
} from './present';
import { renderCardDetail, renderMembersSection, renderShell, type KanbanHandlers } from './render/board';
import { kanbanStyles } from './styles';

export type { KanbanSelection };

export class DpkBoardKanban extends BoardChromeBase<KanbanData, KanbanSelection> {
  protected boardName(): string {
    return 'kanban';
  }

  protected override boardAddable(): boolean {
    return true;
  }
  static override styles: CSSResultGroup = [chromeStyles, cardAtom, linkStyles, kanbanStyles];

  #seededFrom: KanbanData | null = null;
  /** The card being typed into a column; `failed` when no template recorded it. */
  #adding: {
    readonly column: string;
    readonly title: string;
    readonly failed: boolean;
  } | null = null;
  /** The card whose last move no template recorded. */
  #moveFailed: string | null = null;
  #dragging: string | null = null;
  /**
   * The cards picked with Cmd/Ctrl or Shift, in the order picked; the bulk
   * actions apply to those of them on show. `#anchor` is where a Shift range
   * starts.
   */
  #picked: readonly string[] = [];
  #anchor: string | null = null;
  #drop: KanbanPosition | null = null;
  /** The columns a board with no data of its own shows, kept stable so a render does not drop the card being typed. */
  #empty: { readonly locale: Locale; readonly data: KanbanData } | null = null;

  protected override parseData(input: unknown): KanbanData {
    return parseKanbanData(input);
  }

  protected override emptyData(): KanbanData {
    const locale = this.locale;
    if (this.#empty?.locale !== locale) {
      this.#empty = { locale, data: emptyKanbanData(kanbanMessages(locale)) };
    }
    return this.#empty.data;
  }

  protected override reduceElementAction(data: KanbanData, action: DraftAction): ElementActionStep<KanbanData> | null {
    return applyKanbanElementAction(kanbanMessages(this.locale), data, action);
  }

  protected override defaultHeading(): string {
    return kanbanMessages(this.locale).heading;
  }

  protected override shellClass(): string {
    return 'kanban';
  }

  protected override emptyMessage(): string {
    return kanbanMessages(this.locale).empty;
  }

  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    return [
      ...items.columns.map((column) => ({
        value: this.commentRef('column', column.id),
        label: column.label,
      })),
      ...allCards(items).map((card) => ({
        value: this.commentRef('card', card.id),
        label: card.title,
      })),
    ];
  }

  override getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null {
    const inherited = super.getContextMenuItems(request);
    const card = this.#cardOfTarget(request.target);
    if (card === undefined) return inherited;
    const m = kanbanMessages(this.locale);
    const key = cardKey(card);
    return [
      {
        id: 'kanban-card',
        entries: [
          {
            kind: 'item',
            id: 'copy-card-key',
            label: m.copyKey,
            run: () => void copyText(key),
          },
          {
            kind: 'item',
            id: 'copy-card-key-title',
            label: m.copyKeyTitle,
            run: () => void copyText(`${key} ${card.title}`),
          },
        ],
      },
      ...(inherited ?? []),
    ];
  }

  #cardOfTarget(target: ActionTarget | null): KanbanCard | undefined {
    if (target === null || target.type !== 'element') return undefined;
    const segments = elementRefSegments(target.id);
    if (segments === null || segments.length !== 3 || segments[1] !== 'card') return undefined;
    const id = segments[2];
    const card = id === undefined ? undefined : findCard(this.items(), id);
    // A nested sibling board may carry a card with the same id: only this board's own ref counts.
    return card !== undefined && this.commentRef('card', card.id) === targetRef(target) ? card : undefined;
  }

  protected override hasSelection(selection: KanbanSelection): boolean {
    const items = this.items();
    return selection.kind === 'column'
      ? items.columns.some((column) => column.id === selection.id)
      : findCard(items, selection.id) !== undefined;
  }

  protected override tagItems(): readonly (readonly string[])[] {
    return allCards(this.items()).map((card) => card.tags);
  }

  protected override isEmpty(): boolean {
    return this.items().columns.length === 0;
  }

  protected override refreshContent(): void {
    const authored = this.authoredItems();
    if (authored !== this.#seededFrom) {
      this.#seededFrom = authored;
      this.#adding = null;
      this.#moveFailed = null;
    }
  }

  protected override render(): TemplateResult {
    this.prepareRender();
    const m = this.chromeMessages;
    const empty = this.isEmpty() && this.dataError === null;
    return renderShell(
      {
        shellClass: this.shellClass(),
        chrome: this.panelChrome(),
        frameControls: this.frameControls,
        heading: this.panelHeading(),
        toolbar: this.renderToolbar(),
        dataError: this.dataError,
        empty: empty ? this.emptyMessage() : null,
        board: this.dataError !== null || empty ? null : this.#boardView(),
        selectionBar: presentSelectionBar(this.items(), this.#bulk(), kanbanMessages(this.locale)),
        selection: this.renderSelection(),
        m,
      },
      this.#handlers,
    );
  }

  #boardView(): KanbanBoardView {
    return presentBoard(this.#boardSource());
  }

  #boardSource(): KanbanSource {
    return {
      data: this.items(),
      visible: this.#visible(),
      m: kanbanMessages(this.locale),
      selection: this.selection,
      picked: this.#picked,
      dragging: this.#dragging,
      drop: this.#drop,
      adding: this.#adding,
      moveFailed: this.#moveFailed,
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
    };
  }

  readonly #handlers: KanbanHandlers = {
    selectColumn: (id) => this.select({ kind: 'column', id }),
    pickCard: (event, id) => this.#pick(event, id),
    cardKey: (event, id) => this.#onCardKey(event, id),
    dragStart: (event, id) => this.#onDragStart(event, id),
    dragEnd: () => this.#endDrag(),
    dragOver: (event, column) => this.#onDragOver(event, column),
    dragLeave: (event) => this.#onDragLeave(event),
    drop: (event, column) => this.#onDrop(event, column),
    startAdding: (column) => this.#startAdding(column),
    changeAdding: (column, value) => {
      if (this.#adding?.column === column) this.#adding = { ...this.#adding, title: value, failed: false };
    },
    addKey: (event, column) => this.#onAddKey(event, column),
    bulkAction: (detail) => this.#onBulkAction(detail),
    clearPicked: () => this.#clearPicked(),
    closeComposer: () => this.closeComposer(),
  };

  #visible(): KanbanData {
    const tags = this.tagFilter;
    return visibleKanban(
      this.items(),
      tags.active.length === 0 ? null : (card: KanbanCard) => tagStateMatches(card.tags, tags),
    );
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  /**
   * The members live in the page's settings, like the map's: a card names one
   * and the field's link opens the section that keeps them.
   */
  protected override renderSettingsSections(): readonly BoundSettingsSection[] {
    const m = kanbanMessages(this.locale);
    return [
      {
        id: 'members',
        label: m.membersSection,
        render: () =>
          renderMembersSection({
            rows: memberRowsOf(this.items()),
            messages: {
              nameLabel: m.memberNameLabel,
              newButton: m.newMemberButton,
              emptyTitle: m.noMembersTitle,
              emptyBody: m.noMembersBody,
              share: m.memberShare,
              toneLabel: m.toneLabel,
              toneName: m.toneName,
              moveUpAria: m.moveUpAria,
              moveDownAria: m.moveDownAria,
              deleteAria: m.deleteMemberAria,
            },
            actions: {
              add: () => this.#addMember(),
              rename: (id: string, name: string) => this.#memberEdit(SET_MEMBER_NAME, id, { name }),
              setTone: (id: string, tone: string) => this.#memberEdit(SET_MEMBER_TONE, id, { tone }),
              reorder: (id: string, after: string | null) => this.#memberEdit(REORDER_MEMBER, id, { after }),
              remove: (id: string) => this.#memberEdit(DELETE_MEMBER, id, {}),
            },
          }),
      },
    ];
  }

  /** A new member at the end, with the next color of the palette. */
  #addMember(): void {
    const data = this.items();
    const taken = [
      ...data.columns.map((column) => column.id),
      ...allCards(data).map((card) => card.id),
      ...data.members.map((member) => member.id),
    ];
    const id = createEntityId('new-member', taken);
    const m = kanbanMessages(this.locale);
    this.dispatchElementAction(ADD_MEMBER, ['members'], {
      id,
      name: m.newMemberName,
      tone: defaultMemberTone(data.members.length),
    });
    this.requestUpdate();
  }

  /** A member edit from the settings, recorded as the board's element action. */
  #memberEdit(type: string, id: string, payload: Readonly<Record<string, unknown>>): boolean {
    const accepted = this.dispatchElementAction(type, ['member', id], payload);
    this.requestUpdate();
    return accepted;
  }

  protected override panelDetail(selection: KanbanSelection): PanelDetail | null {
    if (selection.kind !== 'card') return null;
    const card = findCard(this.items(), selection.id);
    if (card === undefined) return null;
    const m = kanbanMessages(this.locale);
    const view = presentCardDetail(card, this.items(), m);
    const actions: CardDetailActions = {
      edit: (type, payload) => this.#edit(type, card.id, payload),
      move: (column) => this.#move(card.id, { column, before: null }),
      openMembers: () => this.openSettings('members'),
      open: (id) => this.openSelection({ kind: 'card', id }),
      // The same edge seen from either end: a dependent is recorded on the card that waits.
      edge: (side, otherId, on) => {
        const type = on ? ADD_CARD_BLOCKER : REMOVE_CARD_BLOCKER;
        return side === 'blocker'
          ? this.#edit(type, card.id, { blockerId: otherId })
          : this.#edit(type, otherId, { blockerId: card.id });
      },
    };
    return {
      key: view.key,
      kind: view.kind,
      title: view.title,
      render: () =>
        renderCardDetail({
          card: view.card,
          data: view.data,
          messages: m,
          actions,
        }),
      focus: () =>
        this.renderRoot
          .querySelector<HTMLElement>(`[data-card="${CSS.escape(card.id)}"]`)
          ?.focus({ preventScroll: true }),
      comment: () => this.openComment(this.commentRef('card', card.id)),
    };
  }

  #edit(type: string, id: string, payload: Readonly<Record<string, unknown>>): boolean {
    const accepted = this.dispatchElementAction(type, ['card', id], payload);
    this.requestUpdate();
    return accepted;
  }

  #onCardKey(event: KeyboardEvent, id: string): void {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Escape' && this.#bulk().length > 0) {
      event.preventDefault();
      this.#clearPicked();
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.#pick(event, id);
  }

  #bulk(): readonly string[] {
    return presentBulk({ visible: this.#visible(), picked: this.#picked });
  }

  #pick(event: MouseEvent | KeyboardEvent, id: string): void {
    if (event.metaKey || event.ctrlKey) {
      const { picked, anchor } = presentTogglePick(this.#picked, id, this.selection);
      this.#picked = picked;
      if (anchor !== null) this.#anchor = anchor;
      const [only] = picked;
      if (picked.includes(id)) this.select({ kind: 'card', id });
      else if (picked.length === 1 && only !== undefined) this.select({ kind: 'card', id: only });
    } else if (event.shiftKey) {
      const anchor = this.#anchor ?? (this.selection?.kind === 'card' ? this.selection.id : id);
      this.#picked = presentCardRange(this.#visible(), anchor, id);
      this.#anchor = anchor;
    } else {
      this.#picked = [];
      this.#anchor = id;
      this.openSelection({ kind: 'card', id });
      return;
    }
    this.requestUpdate();
  }

  #clearPicked(): void {
    this.#picked = [];
    this.requestUpdate();
  }

  #bulkRecord(actions: readonly ElementActionRequest[]): boolean {
    if (actions.length === 0) return true;
    const accepted = this.dispatchElementActions(actions);
    this.requestUpdate();
    return accepted;
  }

  #onBulkAction({ action, value, entered }: SelectionBarActionDetail): void {
    if (value === null) return;
    const data = this.items();
    const picked = this.#bulk();
    if (action === 'move') this.#bulkRecord(bulkMoveActions(data, picked, value));
    else if (action === 'tag')
      this.#bulkRecord(bulkTagActions(data, picked, value, entered || tagCoverage(data, picked, value) !== 'all'));
  }

  #move(id: string, position: KanbanPosition): boolean {
    const accepted = this.dispatchElementAction(MOVE_CARD, ['card', id], {
      column: position.column,
      before: position.before,
    });
    this.#moveFailed = accepted ? null : id;
    this.select({ kind: 'card', id });
    this.requestUpdate();
    return accepted;
  }

  #onDragStart(event: DragEvent, id: string): void {
    this.#dragging = id;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
    }
    this.requestUpdate();
  }

  #onDragOver(event: DragEvent, column: string): void {
    if (this.#dragging === null) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const position = this.#dropPosition(event, column);
    if (this.#drop?.column === position.column && this.#drop.before === position.before) return;
    this.#drop = position;
    this.requestUpdate();
  }

  #onDragLeave(event: DragEvent): void {
    const list = event.currentTarget;
    if (!(list instanceof HTMLElement) || (event.relatedTarget instanceof Node && list.contains(event.relatedTarget))) {
      return;
    }
    this.#drop = null;
    this.requestUpdate();
  }

  #onDrop(event: DragEvent, column: string): void {
    const id = this.#dragging;
    if (id === null) return;
    event.preventDefault();
    const position = this.#dropPosition(event, column);
    this.#endDrag();
    if (!isSamePosition(this.items(), id, position.column, position.before)) this.#move(id, position);
  }

  #endDrag(): void {
    if (this.#dragging === null && this.#drop === null) return;
    this.#dragging = null;
    this.#drop = null;
    this.requestUpdate();
  }

  #dropPosition(event: DragEvent, column: string): KanbanPosition {
    const list = event.currentTarget;
    const cards = list instanceof HTMLElement ? [...list.querySelectorAll<HTMLElement>('[data-card]')] : [];
    const below = cards.find((card) => {
      if (card.dataset['card'] === this.#dragging) return false;
      const box = card.getBoundingClientRect();
      return box.top + box.height / 2 > event.clientY;
    });
    return { column, before: below?.dataset['card'] ?? null };
  }

  #startAdding(column: string): void {
    this.#adding = { column, title: '', failed: false };
    this.requestUpdate();
    void this.updateComplete.then(() =>
      this.renderRoot
        .querySelector<HTMLInputElement>(`[data-column="${CSS.escape(column)}"] .kanban-add input`)
        ?.focus({ preventScroll: true }),
    );
  }

  #onAddKey(event: KeyboardEvent, column: string): void {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.#adding = null;
      this.requestUpdate();
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const title = this.#adding?.title.trim() ?? '';
    if (title.length === 0) return;
    // A catalog-hosted board may not have authored an id; give its action a provider address.
    if (!this.id) {
      const taken = [...document.querySelectorAll<HTMLElement>('[id]')].map((element) => element.id);
      this.id = createEntityId('kanban', taken);
    }
    // Titles are often not ASCII; the prefix keeps such ids readable (`card-2`).
    const taken = [...this.items().columns.map((item) => item.id), ...allCards(this.items()).map((card) => card.id)];
    const id = createEntityId(`card ${title}`, taken);
    if (!this.dispatchElementAction(ADD_CARD, ['column', column], { id, title })) {
      this.#adding = { column, title, failed: true };
      this.requestUpdate();
      return;
    }
    // The template replayed the action synchronously: the card exists now.
    this.#adding = null;
    this.select({ kind: 'card', id });
    this.requestUpdate();
  }
}
