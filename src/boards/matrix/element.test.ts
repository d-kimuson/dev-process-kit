// @vitest-environment jsdom
// happy-dom mis-parses a template rooted at <th>/<td> (see table/element.test.ts); jsdom matches real browsers.
import { render } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import type { DpkDialogPanel } from '../../components/dialog-panel/index';
import type { ContextMenuRequest } from '../../core/context-menu/types';

import { PANEL_HOST, type PanelDetail, type PanelHost } from '../../core/panel/dom/host';
import { parseTargetRef } from '../../core/target';
import { DpkInternalMatrixDetail } from './components/detail';
import { DpkBoardMatrix } from './element';
import { defineMatrix } from './index';

defineMatrix();

const access = {
  groups: [{ id: 'records', label: 'Records' }],
  rows: [
    { id: 'read', label: 'Read', group: 'records' },
    { id: 'write', label: 'Write', group: 'records' },
  ],
  columns: [
    { id: 'staff', label: 'Staff' },
    { id: 'vendor', label: 'Vendor' },
  ],
  marks: [
    { id: 'allow', label: 'Allowed', glyph: 'dot', tone: 'green' },
    { id: 'own', label: 'Own only', glyph: 'ring' },
  ],
  cells: [{ row: 'read', column: 'staff', mark: 'allow' }],
};

const risk = {
  rows: [
    { id: 'p5', label: 'Almost certain', value: 5 },
    { id: 'p1', label: 'Rare', value: 1 },
  ],
  columns: [
    { id: 'i1', label: 'Minor', value: 1 },
    { id: 'i5', label: 'Severe', value: 5 },
  ],
  items: [
    { id: 'r1', code: 'R1', label: 'Outage', row: 'p5', column: 'i5' },
    { id: 'r2', code: 'R2', label: 'Typo', row: 'p1', column: 'i1' },
  ],
};

afterEach(() => {
  document.body.replaceChildren();
});

const settle = async (element: DpkBoardMatrix): Promise<void> => {
  for (let index = 0; index < 3; index++) await element.updateComplete;
};

const mount = async (data: unknown = access): Promise<DpkBoardMatrix> => {
  const element = document.createElement('dpk-board-matrix');
  if (!(element instanceof DpkBoardMatrix)) throw new Error('did not upgrade');
  element.id = 'board';
  element.setAttribute('lang', 'en');
  element.innerHTML = `<script type="application/json">${JSON.stringify(data)}</script>`;
  document.body.append(element);
  await settle(element);
  return element;
};

const acceptActions = (element: DpkBoardMatrix): void => {
  element.addEventListener('dpk-element-action', (event) => {
    if (!(event instanceof CustomEvent)) return;
    event.preventDefault();
    const detail: { type: string; target: string; payload: unknown } = event.detail;
    element.elementActions = [
      ...element.elementActions,
      {
        id: `a${element.elementActions.length}`,
        type: detail.type,
        target: { type: 'element', id: detail.target.slice('element:'.length) },
        payload: detail.payload,
        createdAt: '2026-12-25T00:00:00.000Z',
      },
    ];
  });
};

const find = (element: DpkBoardMatrix, selector: string): HTMLElement => {
  const found = element.renderRoot.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`nothing at ${selector}`);
  return found;
};

const key = (target: HTMLElement, name: string, init: KeyboardEventInit = {}): void => {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true, cancelable: true, ...init }),
  );
};

const drag = (target: Element, type: string): void => {
  const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
  Object.assign(event, { clientX: 0, clientY: 0, dataTransfer: null });
  target.dispatchEvent(event);
};

const withPanel = async (element: DpkBoardMatrix): Promise<() => PanelDetail | null> => {
  const reports: (PanelDetail | null)[] = [];
  const host: PanelHost = {
    room: 0,
    provideDetail: () => () => undefined,
    showDetail: (_source, detail) => reports.push(detail),
    addSection: () => ({ name: '', update: () => undefined, withdraw: () => undefined }),
    invalidate: () => undefined,
    open: () => undefined,
    provideReview: () => () => undefined,
    close: () => undefined,
    isOpen: false,
    tabs: [],
    subscribe: () => () => undefined,
    section: 'detail',
  };
  const owner = document.createElement('div');
  Object.defineProperty(owner, PANEL_HOST, { value: host });
  element.before(owner);
  owner.append(element);
  await settle(element);
  return () => reports.at(-1) ?? null;
};

const renderDetail = async (detail: PanelDetail | null): Promise<ShadowRoot> => {
  if (detail === null) throw new Error('no detail');
  const root = document.createElement('div');
  document.body.append(root);
  render(detail.render(), root);
  const view = root.querySelector('dpk-internal-matrix-detail');
  if (!(view instanceof DpkInternalMatrixDetail) || view.shadowRoot === null) throw new Error('no detail');
  await view.updateComplete;
  return view.shadowRoot;
};

describe('<dpk-board-matrix>', () => {
  it('renders a semantic grid: scoped heads, a group row and named cells', async () => {
    const element = await mount();
    const table = find(element, 'table');
    expect(table.getAttribute('role')).toBe('grid');
    expect([...table.querySelectorAll('th[scope="col"]')].map((th) => th.textContent?.trim())).toEqual([
      'Staff',
      'Vendor',
    ]);
    expect(find(element, 'th[scope="rowgroup"]').textContent?.trim()).toBe('Records');
    expect(find(element, '[data-cell="read:staff"]').getAttribute('aria-label')).toBe('Read, Staff: Allowed');
    expect(find(element, '[data-cell="write:vendor"]').getAttribute('aria-label')).toBe('Write, Vendor: None');
    expect(find(element, '[data-cell="read:staff"]').dataset['dpkTarget']).toBe('element:board/cell/read%3Astaff');
  });

  it('keeps one tab stop that the arrow keys move', async () => {
    const element = await mount();
    const stops = (): string[] =>
      [...element.renderRoot.querySelectorAll<HTMLElement>('[data-nav][tabindex="0"]')].map(
        (node) => node.dataset['nav'] ?? '',
      );
    expect(stops()).toEqual(['cell:read:staff']);
    key(find(element, '[data-nav="cell:read:staff"]'), 'ArrowDown');
    await settle(element);
    expect(stops()).toEqual(['cell:write:staff']);
    key(find(element, '[data-nav="cell:write:staff"]'), 'ArrowLeft');
    await settle(element);
    expect(stops()).toEqual(['row:write']);
  });

  it('records a mark picked from the cell menu, and replays it', async () => {
    const element = await mount();
    acceptActions(element);
    const cell = find(element, '[data-cell="write:vendor"]');
    key(cell, 'Enter');
    await settle(element);
    const menu = find(element, '[data-cell="write:vendor"] .matrix-menu');
    key(menu, 'ArrowUp');
    await settle(element);
    key(menu, 'Enter');
    await settle(element);
    expect(element.elementActions.map((action) => [action.type, action.target.id, action.payload])).toEqual([
      ['SET_MARK', 'board/cell/write%3Avendor', { mark: 'own' }],
    ]);
    expect(find(element, '[data-cell="write:vendor"]').getAttribute('aria-label')).toBe('Write, Vendor: Own only');
    expect(find(element, '[data-cell="write:vendor"]').classList.contains('is-changed')).toBe(true);
    expect(element.renderRoot.querySelector('.matrix-menu')).toBeNull();
  });

  it('moves a dragged item to the cell it is dropped on', async () => {
    const element = await mount(risk);
    acceptActions(element);
    drag(find(element, '[data-item="r2"]'), 'dragstart');
    const target = find(element, '[data-cell="p5:i1"]');
    drag(target, 'dragover');
    drag(target, 'drop');
    await settle(element);
    expect(element.elementActions.map((action) => [action.type, action.payload])).toEqual([
      ['MOVE_ITEM', { row: 'p5', column: 'i1' }],
    ]);
    expect(find(element, '[data-cell="p5:i1"] [data-item="r2"]').classList.contains('is-moved')).toBe(true);
  });

  it('shows a cell detail with a mark picker that records SET_MARK', async () => {
    const element = await mount();
    acceptActions(element);
    const detail = await withPanel(element);
    find(element, '[data-cell="write:staff"]').click();
    await settle(element);
    const root = await renderDetail(detail());
    const allow = [...root.querySelectorAll<HTMLButtonElement>('.mark-option')].find((button) =>
      button.textContent?.includes('Allowed'),
    );
    allow?.click();
    expect(element.elementActions.map((action) => action.payload)).toEqual([{ mark: 'allow' }]);
  });

  it('moves an item from its detail panel', async () => {
    const element = await mount(risk);
    acceptActions(element);
    const detail = await withPanel(element);
    find(element, '[data-item="r1"]').click();
    await settle(element);
    const root = await renderDetail(detail());
    const [rowSelect] = root.querySelectorAll<HTMLSelectElement>('select');
    if (rowSelect === undefined) throw new Error('no select');
    rowSelect.value = 'p1';
    rowSelect.dispatchEvent(new Event('change'));
    const view = root.host;
    if (view instanceof DpkInternalMatrixDetail) await view.updateComplete;
    root.querySelector<HTMLButtonElement>('.dpk-btn')?.click();
    expect(element.elementActions.map((action) => action.payload)).toEqual([{ row: 'p1', column: 'i5' }]);
  });

  it('opens a review comment on a cell from the context menu', async () => {
    const element = await mount();
    const ref = 'element:board/cell/read%3Astaff';
    const request: ContextMenuRequest = { clientX: 0, clientY: 0, target: parseTargetRef(ref) };
    const entries = (element.getContextMenuItems(request) ?? []).flatMap((group) => group.entries);
    expect(entries.some((entry) => entry.id === 'review-comment')).toBe(true);
  });

  it('lists rows, columns, cells and items as comment targets', async () => {
    const element = await mount(risk);
    const options = element.commentTargets.map((option) => option.value);
    expect(options).toContain('element:board/row/p5');
    expect(options).toContain('element:board/column/i5');
    expect(options).toContain('element:board/cell/p5%3Ai5');
    expect(options).toContain('element:board/item/r1');
  });

  it('passes chrome="none" to its panel', async () => {
    const element = await mount();
    element.chrome = 'none';
    await settle(element);
    expect(element.renderRoot.querySelector<DpkDialogPanel>('dpk-dialog-panel')?.getAttribute('chrome')).toBe('none');
  });

  it('shows a data error naming the path', async () => {
    const element = await mount({ rows: [{ id: 'a:b', label: 'A' }], columns: [] });
    expect(find(element, '.matrix-notice').textContent).toContain('rows.0.id');
  });
});
