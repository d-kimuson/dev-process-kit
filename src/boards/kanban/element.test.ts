import { render } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DpkDialogPanel } from '../../components/dialog-panel/index';
import type { ContextMenuEntry, ContextMenuRequest } from '../../core/context-menu/types';

import { PANEL_HOST, type DetailReport, type PanelDetail, type PanelHost } from '../../core/panel/dom/host';
import { parseTargetRef } from '../../core/target';
import { DpkInternalKanbanCardDetail } from './components/card-detail';
import { DpkBoardKanban } from './element';
import { defineKanban } from './index';
import { kanbanMessages } from './messages';

const m = kanbanMessages('en');

defineKanban();

const raw = {
  members: [
    { id: 'kimura', name: '木村' },
    { id: 'sato', name: '佐藤', tone: 'green' },
    { id: 'ito', name: '伊藤', tone: 'violet' },
  ],
  columns: [
    {
      id: 'todo',
      label: 'ToDo',
      cards: [
        { id: 'login', title: 'ログイン画面', tags: ['UI'], assignee: 'kimura' },
        {
          id: 'api',
          title: '注文 API',
          description: '冪等キーを受け付ける。',
          tags: ['API'],
          links: [{ url: 'https://example.com/spec', label: 'Spec' }],
        },
      ],
    },
    {
      id: 'doing',
      label: '作業中',
      color: 'blue',
      limit: 1,
      cards: [{ id: 'stock', title: '在庫の仮確保', questions: 'Q1' }],
    },
    { id: 'done', label: '完了', cards: [] },
  ],
};

afterEach(() => {
  document.body.replaceChildren();
});

const settle = async (element: DpkBoardKanban): Promise<void> => {
  for (let index = 0; index < 3; index++) await element.updateComplete;
};

const mount = async (lang?: string, data: unknown = raw): Promise<DpkBoardKanban> => {
  const element = document.createElement('dpk-board-kanban');
  if (!(element instanceof DpkBoardKanban)) throw new Error('did not upgrade');
  element.id = 'board';
  if (lang !== undefined) element.setAttribute('lang', lang);
  element.innerHTML = `<script type="application/json">${JSON.stringify(data)}</script>`;
  document.body.append(element);
  await settle(element);
  return element;
};

const acceptActions = (element: DpkBoardKanban): void => {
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
        createdAt: '2026-09-24T00:00:00.000Z',
      },
    ];
  });
};

const reviewComment = (element: DpkBoardKanban, ref: string): void => {
  const request: ContextMenuRequest = { clientX: 0, clientY: 0, target: parseTargetRef(ref) };
  const groups = element.getContextMenuItems(request) ?? [];
  const entry = groups.flatMap((group) => group.entries).find((candidate) => candidate.id === 'review-comment');
  if (entry?.kind === 'item') entry.run();
};

const menuEntries = (element: DpkBoardKanban, ref: string): readonly ContextMenuEntry[] => {
  const request: ContextMenuRequest = { clientX: 0, clientY: 0, target: parseTargetRef(ref) };
  return (element.getContextMenuItems(request) ?? []).flatMap((group) => [...group.entries]);
};

const runMenuItem = (element: DpkBoardKanban, ref: string, id: string): void => {
  const entry = menuEntries(element, ref).find((candidate) => candidate.id === id);
  if (entry?.kind === 'item') entry.run();
};

const layout = (element: DpkBoardKanban): Record<string, (string | undefined)[]> =>
  Object.fromEntries(
    [...element.renderRoot.querySelectorAll<HTMLElement>('[data-column]')].map(
      (column): [string, (string | undefined)[]] => [
        column.dataset['column'] ?? '',
        [...column.querySelectorAll<HTMLElement>('[data-card]')].map((card) => card.dataset['card']),
      ],
    ),
  );

const drag = (target: Element, type: string, clientY = 0): void => {
  const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
  Object.assign(event, { clientY, dataTransfer: null });
  target.dispatchEvent(event);
};

const cardList = (element: DpkBoardKanban, column: string): HTMLElement => {
  const list = element.renderRoot.querySelector<HTMLElement>(`[data-column="${column}"] .kanban-cards`);
  if (!list) throw new Error(`no column ${column}`);
  return list;
};

const card = (element: DpkBoardKanban, id: string): HTMLElement => {
  const found = element.renderRoot.querySelector<HTMLElement>(`[data-card="${id}"]`);
  if (!found) throw new Error(`no card ${id}`);
  return found;
};

type PanelReport = { readonly detail: PanelDetail | null; readonly report: DetailReport };

const withPanel = async (
  element: DpkBoardKanban,
): Promise<{ readonly reports: PanelReport[]; readonly providers: Set<Element>; detail(): PanelDetail | null }> => {
  const reports: PanelReport[] = [];
  const providers = new Set<Element>();
  const host: PanelHost = {
    room: 0,
    provideDetail: (source) => {
      providers.add(source);
      return () => providers.delete(source);
    },
    showDetail: (_source, detail, report) => reports.push({ detail, report }),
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
  return { reports, providers, detail: () => reports.at(-1)?.detail ?? null };
};

const detailRoot = document.createElement('div');

const detailElement = (root: ShadowRoot): DpkInternalKanbanCardDetail => {
  const host = root.host;
  if (!(host instanceof DpkInternalKanbanCardDetail)) throw new Error('no card detail');
  return host;
};

const renderDetail = async (detail: PanelDetail | null): Promise<ShadowRoot> => {
  if (detail === null) throw new Error('no detail');
  if (!detailRoot.isConnected) document.body.append(detailRoot);
  render(keyed(detail.key, detail.render()), detailRoot);
  const view = detailRoot.querySelector('dpk-internal-kanban-card-detail');
  if (!(view instanceof DpkInternalKanbanCardDetail) || view.shadowRoot === null) throw new Error('no card detail');
  await view.updateComplete;
  return view.shadowRoot;
};

describe('<dpk-board-kanban>', () => {
  it('passes chrome="none" to its panel, dropping the frame, header and filter', async () => {
    const element = await mount();
    const panel = (): DpkDialogPanel | null => element.renderRoot.querySelector<DpkDialogPanel>('dpk-dialog-panel');
    expect(panel()?.getAttribute('chrome')).not.toBe('none');

    element.chrome = 'none';
    await settle(element);
    await panel()?.updateComplete;

    expect(panel()?.getAttribute('chrome')).toBe('none');
    expect(panel()?.shadowRoot?.querySelector('header')).toBeNull();
    expect(element.renderRoot.querySelector('dpk-tag-filter')).toBeNull();
  });

  it('offers no Reset view: its panel holds columns, not a canvas to reopen', async () => {
    const element = await mount();
    const panel = element.renderRoot.querySelector<DpkDialogPanel>('dpk-dialog-panel');
    expect(panel?.canvas).toBe(false);
    expect(panel?.contextMenuActions.resetView?.enabled).toBe(false);
  });

  it('starts a board with no data from the columns a reader can fill', async () => {
    const element = document.createElement('dpk-board-kanban');
    if (!(element instanceof DpkBoardKanban)) throw new Error('did not upgrade');
    element.id = 'board';
    document.body.append(element);
    await settle(element);

    const labels = [...element.renderRoot.querySelectorAll('.kanban-column-label')].map((label) =>
      label.textContent?.trim(),
    );
    expect(labels).toEqual([m.emptyColumnTodo, m.emptyColumnDoing, m.emptyColumnDone]);
    // One "+ Card" per column, so the board a reader starts from empty is not a dead end.
    expect(element.renderRoot.querySelectorAll('.kanban-add-button')).toHaveLength(3);
    expect(element.renderRoot.querySelector('.kanban-empty')).toBeNull();

    // The card being typed stays open across renders, as it does on an authored board.
    (element.renderRoot.querySelector('.kanban-add-button') as HTMLElement).click();
    await settle(element);
    expect(element.renderRoot.querySelector('.kanban-add input')).not.toBeNull();
  });

  it('shows a card’s links, opening them without opening the card', async () => {
    const element = await mount();
    const panel = await withPanel(element);
    const link = card(element, 'api').querySelector<HTMLAnchorElement>('.kanban-card-links a');
    expect(link?.getAttribute('href')).toBe('https://example.com/spec');
    expect(link?.textContent?.trim()).toBe('Spec');
    link?.addEventListener('click', (event) => event.preventDefault());
    link?.click();
    await settle(element);
    expect(panel.reports.filter((report) => report.report === 'open')).toEqual([]);
  });

  it('opens a card’s detail in the side panel on click, and gives the focus back to the card', async () => {
    const element = await mount();
    const panel = await withPanel(element);
    card(element, 'api').click();
    await settle(element);
    expect(panel.reports.some((report) => report.report === 'open')).toBe(true);
    const detail = panel.detail();
    expect(detail).toMatchObject({ key: 'api', kind: m.cards, title: expect.stringMatching(/^TASK-/) });
    const view = await renderDetail(detail);
    expect(view.querySelector<HTMLElement & { value: string }>('.kanban-detail-title dpk-inline-edit')?.value).toBe(
      '注文 API',
    );
    expect(element.selection).toEqual({ kind: 'card', id: 'api' });
    detail?.focus?.();
    expect((element.renderRoot as ShadowRoot).activeElement).toBe(card(element, 'api'));
  });

  it('withdraws its detail from the panel when it leaves the page', async () => {
    const element = await mount();
    const panel = await withPanel(element);
    expect(panel.providers.has(element)).toBe(true);
    element.remove();
    expect(panel.providers.has(element)).toBe(false);
  });

  it('edits the card from its detail, recording each field as an element action', async () => {
    const element = await mount();
    acceptActions(element);
    const panel = await withPanel(element);
    card(element, 'api').click();
    await settle(element);
    const view = await renderDetail(panel.detail());
    const commit = (editor: Element | null | undefined, value: string): void => {
      if (editor === null || editor === undefined) throw new Error('no editor');
      editor.dispatchEvent(new CustomEvent('dpk-commit', { detail: { value }, bubbles: true, composed: true }));
    };
    commit(view.querySelector('.kanban-detail-title dpk-inline-edit'), '注文 API v2');
    // The assignee is a radio group of member chips now, not a text field.
    (view.querySelector('[data-assignee="sato"]') as HTMLButtonElement | null)?.click();
    // The description is the field's only in-place editor.
    commit(view.querySelector('.kanban-detail-field dpk-inline-edit'), '新しい説明');
    await settle(element);
    expect(element.elementActions.map((action) => action.type)).toEqual([
      'SET_CARD_TITLE',
      'SET_CARD_ASSIGNEE',
      'SET_CARD_DESCRIPTION',
    ]);
    expect(element.elementActions[1]?.payload).toEqual({ memberId: 'sato' });
    expect(panel.reports.at(-1)?.report).toBe('refresh');
    const refreshed = await renderDetail(panel.detail());
    expect(
      refreshed.querySelector<HTMLElement & { value: string }>('.kanban-detail-title dpk-inline-edit')?.value,
    ).toBe('注文 API v2');
  });

  it('says so in the detail when no template recorded an edit', async () => {
    const element = await mount();
    const panel = await withPanel(element);
    card(element, 'api').click();
    await settle(element);
    const view = await renderDetail(panel.detail());
    view
      .querySelector('.kanban-detail-title dpk-inline-edit')
      ?.dispatchEvent(new CustomEvent('dpk-commit', { detail: { value: 'x' }, bubbles: true, composed: true }));
    await detailElement(view).updateComplete;
    expect(view.querySelector('[role="alert"]')?.textContent).toBe(m.notRecorded);
  });

  it('changes a card’s status and edits its tags and links from the detail', async () => {
    const element = await mount();
    acceptActions(element);
    const panel = await withPanel(element);
    card(element, 'api').click();
    await settle(element);
    const view = async (): Promise<ShadowRoot> => renderDetail(panel.detail());
    const status = [...(await view()).querySelectorAll<HTMLButtonElement>('.kanban-status')].find(
      (button) => button.textContent?.trim() === '完了',
    );
    status?.click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({ type: 'MOVE_CARD', payload: { column: 'done' } });

    const tagInput = (await view()).querySelector<HTMLInputElement>('.kanban-tag-add');
    if (tagInput === null) throw new Error('no tag input');
    tagInput.value = '重要';
    tagInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({ type: 'ADD_CARD_TAG', payload: { tag: '重要' } });
    expect(tagInput.value).toBe('');
    const removeTag = [...(await view()).querySelectorAll<HTMLButtonElement>('.kanban-tag-remove')].at(-1);
    removeTag?.click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({ type: 'REMOVE_CARD_TAG', payload: { tag: '重要' } });

    const form = (await view()).querySelector<HTMLFormElement>('.kanban-link-add');
    if (form === null) throw new Error('no link form');
    form.querySelector<HTMLInputElement>('[data-role="link-url"]')!.value = 'https://example.com/pr/1';
    form.querySelector<HTMLInputElement>('[data-role="link-label"]')!.value = 'PR';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({
      type: 'ADD_CARD_LINK',
      payload: { url: 'https://example.com/pr/1', label: 'PR' },
    });
    const removeLink = [...(await view()).querySelectorAll<HTMLButtonElement>('.kanban-link-remove')].at(-1);
    removeLink?.click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({
      type: 'REMOVE_CARD_LINK',
      payload: { url: 'https://example.com/pr/1' },
    });
  });

  it('renders the columns with their cards in order', async () => {
    const element = await mount();
    expect(layout(element)).toEqual({ todo: ['login', 'api'], doing: ['stock'], done: [] });
    // The legacy assignee string matched a member by id, so the card shows that member.
    expect(card(element, 'login').textContent).toContain('木村');
    expect(card(element, 'login').querySelector('.dpk-avatar')?.textContent).toBe('木');
    expect(card(element, 'api').getAttribute('title')).toBe('冪等キーを受け付ける。');
    expect(card(element, 'stock').dataset['grillQuestions']).toBe('Q1');
  });

  it('shows the WIP limit and flags a column over it', async () => {
    const element = await mount();
    const doing = element.renderRoot.querySelector<HTMLElement>('[data-column="doing"]');
    expect(doing?.querySelector('.kanban-count')?.textContent?.trim()).toBe('1 / 1');
    expect(doing?.className).not.toContain('is-over');
    acceptActions(element);
    element.elementActions = [
      {
        id: 'x',
        type: 'MOVE_CARD',
        target: { type: 'element', id: 'board/card/api' },
        payload: { column: 'doing', before: null },
        createdAt: '2026-09-24T00:00:00.000Z',
      },
    ];
    await settle(element);
    const over = element.renderRoot.querySelector<HTMLElement>('[data-column="doing"]');
    expect(over?.className).toContain('is-over');
    expect(over?.querySelector('.kanban-count')?.textContent?.trim()).toBe('2 / 1');
  });

  it('hides cards the tag filter excludes and keeps every column', async () => {
    const element = await mount();
    element.tagFilter = { active: ['API'], match: 'all' };
    await settle(element);
    expect(layout(element)).toEqual({ todo: ['api'], doing: [], done: [] });
  });

  it('offers every column and card as a comment target, filtered or not', async () => {
    const element = await mount();
    element.tagFilter = { active: ['API'], match: 'all' };
    await settle(element);
    expect(element.commentTargets.map((target) => [target.value, target.label])).toEqual([
      ['element:board/column/todo', 'ToDo'],
      ['element:board/column/doing', '作業中'],
      ['element:board/column/done', '完了'],
      ['element:board/card/login', 'ログイン画面'],
      ['element:board/card/api', '注文 API'],
      ['element:board/card/stock', '在庫の仮確保'],
    ]);
  });

  it('colors a column heading only when the column asks for it', async () => {
    const element = await mount();
    const column = (id: string) => element.renderRoot.querySelector<HTMLElement>(`[data-column="${id}"]`);
    expect(column('doing')?.dataset['color']).toBe('blue');
    expect(column('todo')?.hasAttribute('data-color')).toBe(false);
  });

  it('selects a card with the keyboard, without any move controls', async () => {
    const element = await mount();
    card(element, 'login').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle(element);
    expect(element.selection).toEqual({ kind: 'card', id: 'login' });
    expect(card(element, 'login').getAttribute('aria-pressed')).toBe('true');
    expect(element.renderRoot.querySelector('[data-move]')).toBeNull();
  });

  it('records a dropped card through the hosting template, before the card under the pointer', async () => {
    const element = await mount();
    acceptActions(element);
    // happy-dom lays nothing out: every card's box is at 0, so the pointer below it means "after".
    drag(card(element, 'login'), 'dragstart');
    drag(cardList(element, 'doing'), 'dragover', 100);
    await settle(element);
    expect(element.renderRoot.querySelector('[data-column="doing"] .kanban-drop-marker')).not.toBeNull();
    drag(cardList(element, 'doing'), 'drop', 100);
    await settle(element);
    expect(element.elementActions[0]).toMatchObject({
      type: 'MOVE_CARD',
      target: { id: 'board/card/login' },
      payload: { column: 'doing', before: null },
    });
    expect(layout(element)).toEqual({ todo: ['api'], doing: ['stock', 'login'], done: [] });
    expect(element.renderRoot.querySelector('.kanban-drop-marker')).toBeNull();
    expect(card(element, 'login').className).toContain('is-moved');
    expect(element.selection).toEqual({ kind: 'card', id: 'login' });
    expect(element.elementActionResults).toEqual([
      {
        id: 'a0',
        title: m.moveCardTitle,
        summary: m.moveSummaryAcross('ログイン画面', 'ToDo', '作業中'),
        tone: 'move',
      },
    ]);
    drag(card(element, 'api'), 'dragstart');
    drag(cardList(element, 'todo'), 'drop', 100);
    await settle(element);
    expect(element.elementActions).toHaveLength(1);
  });

  it('keeps the board and shows an error when no template records a drop', async () => {
    const element = await mount();
    drag(card(element, 'login'), 'dragstart');
    drag(cardList(element, 'done'), 'drop', 100);
    await settle(element);
    expect(layout(element)).toEqual({ todo: ['login', 'api'], doing: ['stock'], done: [] });
    const slot = card(element, 'login').closest('.kanban-card-slot');
    expect(slot?.querySelector('[role="alert"]')).not.toBeNull();
  });

  const typeCard = async (element: DpkBoardKanban, column: string, title: string): Promise<HTMLInputElement> => {
    element.renderRoot.querySelector<HTMLButtonElement>(`[data-column="${column}"] [data-action="add"]`)?.click();
    await settle(element);
    const input = element.renderRoot.querySelector<HTMLInputElement>(`[data-column="${column}"] .kanban-add input`);
    if (!input) throw new Error('no input');
    input.value = title;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle(element);
    return input;
  };

  it('records a new card through the hosting template and selects it', async () => {
    const element = await mount();
    acceptActions(element);
    await typeCard(element, 'done', '監査ログ');
    const [action] = element.elementActions;
    const id = element.selection?.id ?? '';
    expect(action).toMatchObject({ type: 'ADD_CARD', target: { id: 'board/column/done' } });
    expect(action?.payload).toEqual({ id, title: '監査ログ' });
    expect(layout(element)['done']).toEqual([id]);
    expect(element.renderRoot.querySelector('[data-column="done"] .kanban-add input')).toBeNull();
    expect(card(element, id).className).toContain('is-added');
    expect(element.commentTargets.map((target) => target.value)).toContain(`element:board/card/${id}`);
  });

  it('addresses an id-less board before recording a card', async () => {
    const element = await mount();
    element.id = '';
    acceptActions(element);
    await typeCard(element, 'done', 'Catalog card');
    expect(element.id).toMatch(/^kanban(?:-\d+)?$/);
    expect(layout(element)['done']).toHaveLength(1);
    expect(element.renderRoot.querySelector('[data-column="done"] .kanban-add input')).toBeNull();
  });

  it('keeps the typed title when no template records the card', async () => {
    const element = await mount();
    const input = await typeCard(element, 'done', '保留');
    expect(input.isConnected).toBe(true);
    expect(input.value).toBe('保留');
    expect(element.renderRoot.querySelector('[data-column="done"] .kanban-add [role="alert"]')).not.toBeNull();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle(element);
    expect(element.renderRoot.querySelector('.kanban-add input')).toBeNull();
  });

  it('asks for a comment on a column or a card', async () => {
    const element = await mount();
    reviewComment(element, 'element:board/column/todo');
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-target')?.textContent).toBe('ToDo');
    reviewComment(element, 'element:board/card/login');
    await settle(element);
    expect(element.renderRoot.querySelector('.comment-target')?.textContent).toBe('ログイン画面');
  });

  it('shows each card its key, numbered in board order', async () => {
    const element = await mount();
    const keyOf = (id: string) => card(element, id).querySelector('.dpk-card-key')?.textContent;
    expect([keyOf('login'), keyOf('api'), keyOf('stock')]).toEqual(['TASK-1', 'TASK-2', 'TASK-3']);
    expect(card(element, 'api').querySelector('.dpk-card-head .dpk-card-title')?.textContent).toBe('注文 API');
    acceptActions(element);
    await typeCard(element, 'done', '監査ログ');
    expect(card(element, element.selection?.id ?? '').querySelector('.dpk-card-key')?.textContent).toBe('TASK-4');
  });

  it('copies a card’s key, or its key and title, from its right-click menu', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const element = await mount();
    const entries = menuEntries(element, 'element:board/card/api');
    expect(entries.map((entry) => entry.id)).toEqual(['copy-card-key', 'copy-card-key-title', 'review-comment']);
    expect(entries.map((entry) => entry.label).slice(0, 2)).toEqual([m.copyKey, m.copyKeyTitle]);
    runMenuItem(element, 'element:board/card/api', 'copy-card-key');
    expect(writeText).toHaveBeenCalledWith('TASK-2');
    runMenuItem(element, 'element:board/card/api', 'copy-card-key-title');
    expect(writeText).toHaveBeenCalledWith('TASK-2 注文 API');
  });

  it('offers no copy items off a card', async () => {
    const element = await mount();
    expect(menuEntries(element, 'element:board/column/todo').map((entry) => entry.id)).toEqual(['review-comment']);
    expect(menuEntries(element, 'element:board/card/nope').map((entry) => entry.id)).toEqual([]);
    expect(menuEntries(element, 'element:other/card/api').map((entry) => entry.id)).toEqual([]);
    expect(element.getContextMenuItems({ clientX: 0, clientY: 0, target: null })).toBeNull();
  });

  it('renders its kit text in the element’s language', async () => {
    const ja = kanbanMessages('ja');
    const element = await mount('ja');
    const doing = element.renderRoot.querySelector<HTMLElement>('[data-column="doing"]');
    expect(doing?.querySelector('.kanban-count')?.getAttribute('title')).toBe(ja.wipLimit(1));
    element.renderRoot.querySelector<HTMLButtonElement>('[data-column="done"] [data-action="add"]')?.click();
    await settle(element);
    const input = element.renderRoot.querySelector<HTMLInputElement>('[data-column="done"] .kanban-add input');
    expect(input?.getAttribute('aria-label')).toBe(ja.addCardAriaLabel('完了'));
    expect(input?.getAttribute('placeholder')).toBe(ja.addCardPlaceholder);
    expect(
      menuEntries(element, 'element:board/card/login')
        .map((entry) => entry.label)
        .slice(0, 2),
    ).toEqual([ja.copyKey, ja.copyKeyTitle]);
  });

  it('renders its kit text in English by default', async () => {
    const element = await mount();
    const doing = element.renderRoot.querySelector<HTMLElement>('[data-column="doing"]');
    expect(doing?.querySelector('.kanban-count')?.getAttribute('title')).toBe(m.wipLimit(1));
    expect(element.renderRoot.querySelector('[data-column="todo"] [data-action="add"]')?.textContent?.trim()).toBe(
      m.addCardButton,
    );
  });
});

describe('<dpk-board-kanban> members and dependencies', () => {
  const withDependencies = {
    ...raw,
    columns: [
      {
        ...raw.columns[0]!,
        cards: [...(raw.columns[0]!.cards ?? []), { id: 'later', title: 'あとで', blockedBy: ['login'] }],
      },
      {
        ...raw.columns[1]!,
        cards: [...(raw.columns[1]!.cards ?? []), { id: 'waits', title: '待つ', blockedBy: ['later'] }],
      },
      { ...raw.columns[2]!, done: true },
    ],
  };

  it('shows the assignee as a member avatar and a quiet chip while a blocker is unfinished', async () => {
    const element = await mount(undefined, withDependencies);
    const face = card(element, 'login');
    expect(face.querySelector('.kanban-assignee')?.textContent?.trim()).toContain('木村');
    expect(face.querySelector('.kanban-assignee .dpk-avatar')?.textContent).toBe('木');
    const waiting = card(element, 'later');
    expect(waiting.querySelector('.kanban-blocked')?.textContent?.trim()).toBe('waits on 1');
    expect(waiting.querySelector('.kanban-blocked')?.getAttribute('title')).toBe('Waiting on TASK-1');
    // A finished blocker leaves nothing to wait for.
    expect(card(element, 'api').querySelector('.kanban-blocked')).toBeNull();
  });

  it('picks an assignee from the member chips and opens the settings from the field', async () => {
    const element = await mount();
    acceptActions(element);
    const opened = vi.spyOn(element, 'openSettings');
    const panel = await withPanel(element);
    card(element, 'api').click();
    await settle(element);
    const view = await renderDetail(panel.detail());
    const chips = [...view.querySelectorAll<HTMLButtonElement>('[data-assignee]')];
    expect(chips.map((chip) => [chip.dataset['assignee'], chip.getAttribute('aria-checked')])).toEqual([
      ['', 'true'],
      ['kimura', 'false'],
      ['sato', 'false'],
      ['ito', 'false'],
    ]);
    chips.find((chip) => chip.dataset['assignee'] === 'ito')?.click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({ type: 'SET_CARD_ASSIGNEE', payload: { memberId: 'ito' } });
    (view.querySelector('.member-manage') as HTMLButtonElement).click();
    expect(opened).toHaveBeenCalledWith('members');
  });

  it('adds and removes dependencies from the card detail', async () => {
    const element = await mount(undefined, withDependencies);
    acceptActions(element);
    const panel = await withPanel(element);
    card(element, 'later').click();
    await settle(element);
    const view = await renderDetail(panel.detail());
    // It waits on login already; the dependents list holds the card that waits on it.
    expect([...view.querySelectorAll('[data-blocker]')].map((row) => row.getAttribute('data-blocker'))).toEqual([
      'login',
    ]);
    expect([...view.querySelectorAll('[data-dependent]')].map((row) => row.getAttribute('data-dependent'))).toEqual([
      'waits',
    ]);
    const input = view.querySelector<HTMLInputElement>('input[data-role="add-blocker"]');
    if (input === null) throw new Error('no blocker picker');
    input.focus();
    // The picker searches the card's key, title and column, like the panel's.
    input.value = '在庫';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    const detail = detailElement(view);
    for (let index = 0; index < 3; index++) await detail.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    await detail.updateComplete;
    const option = view.querySelector('[role="option"][data-item="stock"]');
    expect(option).not.toBeNull();
    (option as HTMLElement).click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({
      type: 'ADD_CARD_BLOCKER',
      payload: { blockerId: 'stock' },
    });
    (view.querySelector('[data-blocker="login"] [data-role="remove"]') as HTMLButtonElement).click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({
      type: 'REMOVE_CARD_BLOCKER',
      payload: { blockerId: 'login' },
    });
    // A dependent is the same edge recorded on the card that waits.
    (view.querySelector('[data-dependent="waits"] .kanban-dep-name') as HTMLButtonElement).click();
    await settle(element);
    expect(element.selection).toEqual({ kind: 'card', id: 'waits' });
  });

  it('keeps the members in its settings section, recorded as element actions', async () => {
    const element = await mount();
    acceptActions(element);
    expect(element.settingsSections.map((section) => section.id)).toEqual(['members']);
    expect(element.settingsSections[0]?.label).toBe(m.membersSection);
    const root = document.createElement('div');
    document.body.append(root);
    const draw = async (): Promise<ShadowRoot> => {
      render(element.settingsSections[0]!.render(), root);
      const section = root.querySelector('dpk-internal-kanban-settings-section');
      if (section === null) throw new Error('no section');
      await (section as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete;
      return (section as HTMLElement & { shadowRoot: ShadowRoot }).shadowRoot;
    };
    const section = await draw();
    expect([...section.querySelectorAll('[data-member]')].map((row) => row.getAttribute('data-member'))).toEqual([
      'kimura',
      'sato',
      'ito',
    ]);
    expect(section.querySelector('[data-member="sato"] .member-settings-share-text')?.textContent?.trim()).toBe(
      '0 cards · 0%',
    );
    (section.querySelector('[data-member="sato"] [data-tone="amber"]') as HTMLButtonElement).click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({
      type: 'SET_MEMBER_TONE',
      target: { id: 'board/member/sato' },
      payload: { tone: 'amber' },
    });
    (section.querySelector('[data-member="sato"] [aria-label="Move up"]') as HTMLButtonElement).click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({ type: 'REORDER_MEMBER' });
    [...section.querySelectorAll('button')].find((button) => button.textContent?.trim() === m.newMemberButton)?.click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({ type: 'ADD_MEMBER' });
    expect(element.settingsSections.length).toBe(1);
    const redrawn = await draw();
    (redrawn.querySelector('[data-member="kimura"] [data-role="delete"]') as HTMLButtonElement).click();
    await settle(element);
    expect(element.elementActions.at(-1)).toMatchObject({ type: 'DELETE_MEMBER' });
  });
});
