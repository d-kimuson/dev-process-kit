import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { PanelDetail } from '../../core/panel/dom/host';
import type { ElementActionStep } from '../../core/replay';
import type { CommentTargetOption, DraftAction } from '../../core/types';
import type { MatrixDetailActions } from './components/detail';

import { createEntityId } from '../../core/target';
import { BoardChromeBase } from '../base/element';
import { tagStateMatches } from '../base/model';
import { chromeStyles } from '../base/styles';
import { matrixMessages } from './messages';
import {
  ADD_ITEM,
  applyMatrixElementAction,
  cellKey,
  emptyMatrixData,
  findColumn,
  findItem,
  findRow,
  itemsIn,
  MOVE_ITEM,
  parseMatrixData,
  SET_MARK,
  splitCellKey,
  type MatrixData,
} from './model';
import {
  markOptions,
  moveNav,
  navKey,
  presentDetail,
  presentMatrix,
  type MatrixSelection,
  type NavMove,
} from './present';
import { renderMatrixDetail } from './render/detail';
import { renderShell, type MatrixHandlers } from './render/matrix';
import { matrixStyles } from './styles';

export type { MatrixSelection };

const NAV_KEYS: Readonly<Record<string, NavMove>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Home: 'home',
  End: 'end',
};

const round = (value: number): number => Math.round(Math.min(Math.max(value, 0), 1) * 100) / 100;

export class DpkBoardMatrix extends BoardChromeBase<MatrixData, MatrixSelection> {
  static override styles: CSSResultGroup = [chromeStyles, matrixStyles];

  protected boardName(): string {
    return 'matrix';
  }

  /** The grid position holding the tab stop. */
  #focus: string | null = null;
  #markMenu: { readonly cell: string; readonly active: number } | null = null;
  #dragging: string | null = null;
  #dropCell: string | null = null;

  protected override parseData(input: unknown): MatrixData {
    return parseMatrixData(input);
  }

  protected override emptyData(): MatrixData {
    return emptyMatrixData();
  }

  protected override reduceElementAction(data: MatrixData, action: DraftAction): ElementActionStep<MatrixData> | null {
    return applyMatrixElementAction(matrixMessages(this.locale), data, action);
  }

  protected override defaultHeading(): string {
    return matrixMessages(this.locale).heading;
  }

  protected override shellClass(): string {
    return 'matrix';
  }

  protected override emptyMessage(): string {
    return matrixMessages(this.locale).empty;
  }

  protected override commentItems(): readonly CommentTargetOption[] {
    const data = this.items();
    return [
      ...data.rows.map((row) => ({ value: this.commentRef('row', row.id), label: row.label })),
      ...data.columns.map((column) => ({ value: this.commentRef('column', column.id), label: column.label })),
      ...data.rows.flatMap((row) =>
        data.columns.map((column) => ({
          value: this.commentRef('cell', cellKey(row.id, column.id)),
          label: `${row.label} × ${column.label}`,
        })),
      ),
      ...data.items.map((item) => ({
        value: this.commentRef('item', item.id),
        label: [item.code, item.label].filter((part) => part !== null).join(' '),
      })),
    ];
  }

  protected override hasSelection(selection: MatrixSelection): boolean {
    return presentDetail(this.items(), matrixMessages(this.locale), selection) !== null;
  }

  protected override tagItems(): readonly (readonly string[])[] {
    const data = this.items();
    return [...data.rows.map((row) => row.tags), ...data.items.map((item) => item.tags)];
  }

  protected override isEmpty(): boolean {
    const data = this.items();
    return data.rows.length === 0 || data.columns.length === 0;
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override render(): TemplateResult {
    this.prepareRender();
    const empty = this.isEmpty() && this.dataError === null;
    const mm = matrixMessages(this.locale);
    const tags = this.tagFilter;
    return renderShell(
      {
        shellClass: this.shellClass(),
        chrome: this.panelChrome(),
        frameControls: this.frameControls,
        heading: this.panelHeading(),
        toolbar: this.renderToolbar(),
        dataError: this.dataError,
        empty: empty ? this.emptyMessage() : null,
        matrix:
          this.dataError !== null || empty
            ? null
            : presentMatrix({
                data: this.items(),
                m: mm,
                selection: this.selection,
                tagMatch: tags.active.length === 0 ? null : (itemTags) => tagStateMatches(itemTags, tags),
                focus: this.#focus,
                dragging: this.#dragging,
                dropCell: this.#dropCell,
                markMenu: this.#markMenu,
                commentRef: (kind, id) => this.commentRef(kind, id),
                questionsOf: (item) => {
                  const questions = this.questionsOf(item);
                  return questions === nothing ? null : questions;
                },
              }),
        selection: this.renderSelection(),
        m: this.chromeMessages,
        mm,
      },
      this.#handlers,
    );
  }

  readonly #handlers: MatrixHandlers = {
    selectHead: (kind, id) => {
      this.#focus = navKey(kind, id);
      this.openSelection({ kind, id });
    },
    clickCell: (event, key) => this.#onCellClick(event, key),
    gridKey: (event, nav) => this.#onGridKey(event, nav),
    gridFocus: (nav) => {
      if (this.#focus === nav) return;
      this.#focus = nav;
      this.requestUpdate();
    },
    clickItem: (event, id) => {
      event.stopPropagation();
      this.#openItem(id);
    },
    itemKey: (event, id) => this.#onItemKey(event, id),
    pickMark: (cell, mark) => this.#pickMark(cell, mark),
    menuKey: (event, cell) => this.#onMenuKey(event, cell),
    dragStart: (event, id) => this.#onDragStart(event, id),
    dragEnd: () => this.#endDrag(),
    dragOver: (event, cell) => this.#onDragOver(event, cell),
    dragLeave: (event) => this.#onDragLeave(event),
    drop: (event, cell) => this.#onDrop(event, cell),
    selectItem: (id) => this.#openItem(id),
    closeComposer: () => this.closeComposer(),
  };

  protected override panelDetail(selection: MatrixSelection): PanelDetail | null {
    const m = matrixMessages(this.locale);
    const view = presentDetail(this.items(), m, selection);
    if (view === null) return null;
    const actions: MatrixDetailActions = {
      setMark: (cell, mark) => this.#setMark(cell, mark),
      move: (item, row, column) => this.#move(item, { row, column }),
      add: (cell, label) => this.#add(cell, label),
      openItem: (id) => this.#openItem(id),
    };
    const ref = this.#refOf(selection);
    return {
      key: view.key,
      kind: view.kind,
      title: view.title,
      render: () => renderMatrixDetail({ detail: view, messages: m, actions }),
      focus: () => this.#focusSelector(this.#selectorOf(selection)),
      comment: () => this.openComment(ref),
    };
  }

  #refOf(selection: MatrixSelection): string {
    return this.commentRef(selection.kind, selection.id);
  }

  #selectorOf(selection: MatrixSelection): string {
    return selection.kind === 'item'
      ? `[data-item="${CSS.escape(selection.id)}"]`
      : `[data-nav="${CSS.escape(navKey(selection.kind, selection.id))}"]`;
  }

  #focusSelector(selector: string): void {
    this.renderRoot.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }

  #focusNav(nav: string): void {
    this.#focus = nav;
    this.requestUpdate();
    void this.updateComplete.then(() => this.#focusSelector(`[data-nav="${CSS.escape(nav)}"]`));
  }

  #openItem(id: string): void {
    const item = findItem(this.items(), id);
    if (item === undefined) return;
    this.#focus = navKey('cell', cellKey(item.row, item.column));
    this.#markMenu = null;
    this.openSelection({ kind: 'item', id });
  }

  #onCellClick(event: MouseEvent, key: string): void {
    if (event.defaultPrevented) return;
    const wasSelected = this.selection?.kind === 'cell' && this.selection.id === key;
    this.#focus = navKey('cell', key);
    this.openSelection({ kind: 'cell', id: key });
    // A second press on a marks board's cell opens its menu, as Enter does.
    if (wasSelected && this.items().marks.length > 0) this.#openMenu(key);
    else if (this.#markMenu !== null) {
      this.#markMenu = null;
      this.requestUpdate();
    }
  }

  #onGridKey(event: KeyboardEvent, nav: string): void {
    if (event.target !== event.currentTarget) return;
    const data = this.items();
    const move =
      event.ctrlKey && event.key === 'Home'
        ? 'first'
        : event.ctrlKey && event.key === 'End'
          ? 'last'
          : NAV_KEYS[event.key];
    if (move !== undefined) {
      event.preventDefault();
      this.#markMenu = null;
      this.#focusNav(moveNav(data, nav, move));
      return;
    }
    if (event.key === 'Escape' && this.#markMenu !== null) {
      event.preventDefault();
      this.#markMenu = null;
      this.requestUpdate();
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    const [kind, ...rest] = nav.split(':');
    const id = rest.join(':');
    if (kind === 'row' || kind === 'column') {
      this.openSelection({ kind, id });
      return;
    }
    const cell = splitCellKey(id);
    if (cell === null) return;
    this.openSelection({ kind: 'cell', id });
    const [first] = itemsIn(data, cell.row, cell.column);
    if (first !== undefined) this.#focusSelector(`[data-item="${CSS.escape(first.id)}"]`);
    else if (data.marks.length > 0) this.#openMenu(id);
  }

  #openMenu(cell: string): void {
    const data = this.items();
    const position = splitCellKey(cell);
    const current =
      position === null
        ? null
        : (data.cells.find((c) => c.row === position.row && c.column === position.column)?.mark ?? null);
    const active = Math.max(
      markOptions(data, matrixMessages(this.locale)).findIndex((option) => option.id === current),
      0,
    );
    this.#markMenu = { cell, active };
    this.requestUpdate();
    void this.updateComplete.then(() =>
      this.renderRoot
        .querySelector<HTMLElement>(`[data-cell="${CSS.escape(cell)}"] .matrix-menu`)
        ?.focus({ preventScroll: true }),
    );
  }

  #onMenuKey(event: KeyboardEvent, cell: string): void {
    const menu = this.#markMenu;
    if (menu === null) return;
    event.stopPropagation();
    const options = markOptions(this.items(), matrixMessages(this.locale));
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.#markMenu = { cell, active: (menu.active + step + options.length) % options.length };
      this.requestUpdate();
      return;
    }
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      this.#markMenu = null;
      this.#focusNav(navKey('cell', cell));
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    const option = options[menu.active];
    if (option !== undefined) this.#pickMark(cell, option.id);
  }

  #pickMark(cell: string, mark: string | null): void {
    this.#markMenu = null;
    const current = (() => {
      const position = splitCellKey(cell);
      return position === null
        ? null
        : (this.items().cells.find((c) => c.row === position.row && c.column === position.column)?.mark ?? null);
    })();
    if (current !== mark) this.#setMark(cell, mark);
    this.#focusNav(navKey('cell', cell));
  }

  #setMark(cell: string, mark: string | null): boolean {
    const accepted = this.dispatchElementAction(SET_MARK, ['cell', cell], { mark });
    this.requestUpdate();
    return accepted;
  }

  #move(
    id: string,
    to: { readonly row: string; readonly column: string; readonly at?: { x: number; y: number } },
  ): boolean {
    const accepted = this.dispatchElementAction(MOVE_ITEM, ['item', id], { ...to });
    this.select({ kind: 'item', id });
    this.requestUpdate();
    return accepted;
  }

  #add(cell: string, label: string): boolean {
    const data = this.items();
    if (!this.id) {
      const taken = [...document.querySelectorAll<HTMLElement>('[id]')].map((element) => element.id);
      this.id = createEntityId('matrix', taken);
    }
    const id = createEntityId(
      `item ${label}`,
      data.items.map((item) => item.id),
    );
    const accepted = this.dispatchElementAction(ADD_ITEM, ['cell', cell], { id, label });
    if (accepted) this.select({ kind: 'item', id });
    this.requestUpdate();
    return accepted;
  }

  #onItemKey(event: KeyboardEvent, id: string): void {
    const data = this.items();
    const item = findItem(data, id);
    if (item === undefined) return;
    const siblings = itemsIn(data, item.row, item.column);
    const index = siblings.findIndex((sibling) => sibling.id === id);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.#focusNav(navKey('cell', cellKey(item.row, item.column)));
      return;
    }
    if (
      event.key === 'ArrowRight' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowUp'
    ) {
      event.preventDefault();
      event.stopPropagation();
      const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
      const next = siblings[(index + step + siblings.length) % siblings.length];
      if (next !== undefined) this.#focusSelector(`[data-item="${CSS.escape(next.id)}"]`);
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    this.#openItem(id);
  }

  #onDragStart(event: DragEvent, id: string): void {
    this.#dragging = id;
    this.#markMenu = null;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
    }
    this.requestUpdate();
  }

  #onDragOver(event: DragEvent, cell: string): void {
    if (this.#dragging === null) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (this.#dropCell === cell) return;
    this.#dropCell = cell;
    this.requestUpdate();
  }

  #onDragLeave(event: DragEvent): void {
    const target = event.currentTarget;
    if (
      !(target instanceof HTMLElement) ||
      (event.relatedTarget instanceof Node && target.contains(event.relatedTarget))
    ) {
      return;
    }
    this.#dropCell = null;
    this.requestUpdate();
  }

  #onDrop(event: DragEvent, cell: string): void {
    const id = this.#dragging;
    if (id === null) return;
    event.preventDefault();
    const target = event.currentTarget;
    this.#endDrag();
    const data = this.items();
    const item = findItem(data, id);
    const position = splitCellKey(cell);
    if (item === undefined || position === null) return;
    if (findRow(data, position.row) === undefined || findColumn(data, position.column) === undefined) return;
    if (data.itemMode === 'placed') {
      const plane = target instanceof HTMLElement ? target.querySelector<HTMLElement>('.matrix-plane') : null;
      const box = plane?.getBoundingClientRect();
      const at =
        box === undefined || box.width === 0 || box.height === 0
          ? (item.at ?? { x: 0.5, y: 0.5 })
          : { x: round((event.clientX - box.left) / box.width), y: round((event.clientY - box.top) / box.height) };
      this.#move(id, { ...position, at });
      return;
    }
    if (item.row === position.row && item.column === position.column) return;
    this.#move(id, position);
  }

  #endDrag(): void {
    if (this.#dragging === null && this.#dropCell === null) return;
    this.#dragging = null;
    this.#dropCell = null;
    this.requestUpdate();
  }
}
