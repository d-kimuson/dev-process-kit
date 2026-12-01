import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ContextMenuRequest } from '../../core/context-menu/types';

import { DpkBoardFormalModelDiagram } from './element';
import { defineFormalModelDiagram } from './index';
import { formalModelMessages } from './messages';

defineFormalModelDiagram();

/**
 * A stand-in for the nested `dpk-board-state-diagram` the element composes by
 * tag. The real board is another board, which this one must not import
 * (`conventions/content-isolation`); it is exercised in the real browser
 * instead. This stand-in reads only the public contract the element relies on
 * — the `id`, `chrome`, `heading` attributes and the JSON child — and parses
 * that child the way the real element's schema would, so a malformed child
 * fails here.
 */
class NestedStateDiagram extends HTMLElement {
  readonly #script = () => this.querySelector('script[type="application/json"]');
  dataError: string | null = null;
  states = 0;

  connectedCallback(): void {
    const text = this.#script()?.textContent ?? '';
    try {
      const parsed: unknown = JSON.parse(text);
      if (!isStateInput(parsed)) throw new Error('invalid state diagram data');
      this.states = parsed.states.length;
      this.dataError = null;
      // The real board announces its own comment targets from here.
      this.targets = parsed.states.map((state) => ({
        value: `element:${this.id}/node/${state.id}`,
        label: state.name,
      }));
    } catch (error) {
      this.dataError = error instanceof Error ? error.message : String(error);
    }
  }

  targets: { value: string; label: string }[] = [];
  get commentTargets(): { value: string; label: string }[] {
    return this.targets;
  }

  updateComplete = Promise.resolve();
}

const isStateInput = (value: unknown): value is { states: { id: string; name: string }[] } =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as { states?: unknown }).states) &&
  (value as { states: unknown[] }).states.every(
    (state) =>
      typeof state === 'object' &&
      state !== null &&
      typeof (state as { id?: unknown }).id === 'string' &&
      typeof (state as { name?: unknown }).name === 'string',
  );

if (!customElements.get('dpk-board-state-diagram'))
  customElements.define('dpk-board-state-diagram', NestedStateDiagram);

const m = formalModelMessages('en');

const raw = {
  module: { name: 'lending', source: 'models/lending.qnt' },
  groups: [{ id: 'catalog', label: '蔵書' }],
  variables: [
    {
      id: 'books',
      group: 'catalog',
      label: '蔵書',
      signature: 'BookId -> Book',
      tags: ['catalog'],
      fields: [
        { name: 'id', type: 'BookId', key: true },
        { name: 'status', type: 'LoanStatus', variants: ['available', 'on_loan'], description: '貸出の状態' },
      ],
    },
    {
      id: 'loans',
      label: '貸出',
      signature: 'LoanId -> Loan',
      fields: [{ name: 'bookId', type: 'BookId', ref: 'books.id' }],
    },
  ],
  actions: [
    {
      id: 'lend',
      kind: 'step',
      params: 'bookId: BookId',
      summary: '本を貸し出す',
      guards: [{ key: 'available', target: 'books.status', label: '貸出可能', expr: 'status == available' }],
      effects: [{ key: 'set', target: 'books.status', label: '貸出中にする', expr: "status' = on_loan" }],
    },
  ],
  invariants: [
    {
      id: 'one-status',
      title: '本の状態は 1 つ',
      scope: 'local',
      refs: ['books.status'],
      status: 'verified',
      expr: 'x == x',
    },
    {
      id: 'loan-exists',
      title: '貸出の本は蔵書',
      scope: 'cross',
      refs: ['loans.bookId', 'books.id'],
      status: 'bounded',
      bound: '12 steps',
    },
  ],
  machines: [
    {
      id: 'loan',
      name: '貸出の状態',
      variable: 'books',
      derive: 'statusOf(book)',
      states: [
        { id: 'available', name: '貸出可能', kind: 'initial' },
        { id: 'on_loan', name: '貸出中' },
      ],
      transitions: [{ id: 'lend-t', from: 'available', to: 'on_loan', title: '貸す' }],
    },
  ],
  code: { text: 'module lending {}', filename: 'lending.qnt', language: 'quint' },
};

afterEach(() => {
  document.body.replaceChildren();
});

const settle = async (element: DpkBoardFormalModelDiagram): Promise<void> => {
  for (let index = 0; index < 4; index++) await element.updateComplete;
};

const mount = async (data: unknown = raw, lang?: string): Promise<DpkBoardFormalModelDiagram> => {
  const element = document.createElement('dpk-board-formal-model-diagram');
  if (!(element instanceof DpkBoardFormalModelDiagram)) throw new Error('did not upgrade');
  element.id = 'model';
  if (lang !== undefined) element.setAttribute('lang', lang);
  element.innerHTML = `<script type="application/json">${JSON.stringify(data)}</script>`;
  document.body.append(element);
  await settle(element);
  return element;
};

/** The board as a page's content (its parent is a `<dpk-page name="…">`), where `board` is set. */
const mountAsPageContent = async (data: unknown = raw): Promise<DpkBoardFormalModelDiagram> => {
  const page = document.createElement('dpk-page');
  page.setAttribute('name', 'formal-model-diagram');
  const element = document.createElement('dpk-board-formal-model-diagram');
  if (!(element instanceof DpkBoardFormalModelDiagram)) throw new Error('did not upgrade');
  element.id = 'page-model';
  element.innerHTML = `<script type="application/json">${JSON.stringify(data)}</script>`;
  page.append(element);
  document.body.append(page);
  await settle(element);
  return element;
};

const query = (element: DpkBoardFormalModelDiagram, selector: string): HTMLElement => {
  const found = element.renderRoot.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`no ${selector}`);
  return found;
};

const text = (element: DpkBoardFormalModelDiagram, selector: string): string =>
  query(element, selector).textContent?.replace(/\s+/g, ' ').trim() ?? '';

const paneHidden = (element: DpkBoardFormalModelDiagram, pane: string): boolean =>
  query(element, `#fm-pane-${pane}`).hasAttribute('hidden');

const reviewComment = (element: DpkBoardFormalModelDiagram, ref: string): void => {
  const request: ContextMenuRequest = {
    clientX: 0,
    clientY: 0,
    target: { type: 'element', id: ref.slice('element:'.length) },
  };
  const groups = element.getContextMenuItems(request) ?? [];
  const entry = groups.flatMap((group) => group.entries).find((candidate) => candidate.id === 'review-comment');
  if (entry?.kind === 'item') entry.run();
};

describe('dpk-board-formal-model-diagram', () => {
  it('opens on the model, with the state diagram and the code waiting in the DOM', async () => {
    const element = await mount();
    expect(paneHidden(element, 'model')).toBe(false);
    expect(paneHidden(element, 'states')).toBe(true);
    expect(paneHidden(element, 'code')).toBe(true);
    // Every pane is drawn, so their comment anchors survive a switch.
    expect(element.renderRoot.querySelector('#fm-pane-states')).not.toBeNull();
    expect(element.renderRoot.querySelector('#fm-pane-code')).not.toBeNull();
  });

  it('groups the state variables under their group and cards the fields', async () => {
    const element = await mount();
    expect(text(element, '[data-variable="books"] .fm-card-name')).toBe('books');
    expect(text(element, '[data-variable="books"] .fm-card-label')).toBe('蔵書');
    expect(text(element, '.fm-group-label')).toBe('蔵書');
    expect(element.renderRoot.querySelector('[data-variable="books"] [data-tag="key"]')).not.toBeNull();
    expect(element.renderRoot.querySelector('[data-variable="loans"] .fm-card')).toBeNull();
  });

  it('hides the Quint expressions until the reader asks for them', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelector('.fm-model')?.classList.contains('fm-hide-expr')).toBe(true);
    const toggle = [...element.renderRoot.querySelectorAll<HTMLElement>('.dpk-btn')].find((button) =>
      button.textContent?.includes(m.showExpr),
    );
    toggle?.click();
    await settle(element);
    expect(element.renderRoot.querySelector('.fm-model')?.classList.contains('fm-hide-expr')).toBe(false);
  });

  it('lists each action with its guards and effects, in words, with the expression hidden or shown', async () => {
    const element = await mount();
    expect(text(element, '.fm-action-name')).toBe('lend(bookId: BookId)');
    expect(text(element, '.fm-action-summary')).toBe('本を貸し出す');
    expect(text(element, '.fm-access-list')).toContain('貸出可能');
    // The badge carries the letter, with its word in the tooltip; the expressions stay in the DOM (so they keep their place and target) but are hidden by the pane's own class.
    expect(query(element, '.fm-access-row .fm-access-badge').textContent).toBe('R');
    expect(query(element, '.fm-access-row .fm-access-badge').getAttribute('title')).toBe(m.read);
    // The legend names the same letters, and is always there so selecting never shifts the actions.
    expect(query(element, '.fm-legend').textContent).toContain(m.read);
    expect(element.renderRoot.querySelector('.fm-model')?.classList.contains('fm-hide-expr')).toBe(true);
    expect(text(element, '.fm-access-row .fm-expr')).toBe('status == available');
  });

  it('switches panes from the segmented control and keeps the chosen one', async () => {
    const element = await mount();
    query(element, '#fm-tab-states').click();
    await settle(element);
    expect(paneHidden(element, 'states')).toBe(false);
    expect(paneHidden(element, 'model')).toBe(true);
    expect(query(element, '#fm-tab-states').getAttribute('aria-selected')).toBe('true');
    expect(query(element, '#fm-tab-model').getAttribute('tabindex')).toBe('-1');
  });

  it('cycles the panes with the arrow keys and Home / End', async () => {
    const element = await mount();
    const tablist = query(element, '.fm-panes');
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle(element);
    expect(query(element, '#fm-tab-states').getAttribute('aria-selected')).toBe('true');
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await settle(element);
    expect(query(element, '#fm-tab-code').getAttribute('aria-selected')).toBe('true');
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await settle(element);
    expect(query(element, '#fm-tab-model').getAttribute('aria-selected')).toBe('true');
  });

  it('keeps the pane switch even without chrome, where it is the only way to the panes', async () => {
    const element = document.createElement('dpk-board-formal-model-diagram');
    if (!(element instanceof DpkBoardFormalModelDiagram)) throw new Error('did not upgrade');
    element.id = 'model';
    element.setAttribute('chrome', 'none');
    element.innerHTML = `<script type="application/json">${JSON.stringify(raw)}</script>`;
    document.body.append(element);
    await settle(element);
    expect(element.renderRoot.querySelector('.fm-panes')).not.toBeNull();
    // The tag filter and stats are chrome: gone in a figure.
    expect(element.renderRoot.querySelector('dpk-tag-filter')).toBeNull();
    expect(element.renderRoot.querySelector('.diagram-stats')).toBeNull();
    query(element, '#fm-tab-states').click();
    await settle(element);
    expect(paneHidden(element, 'states')).toBe(false);
  });

  it('draws the state machine with the nested state-diagram board', async () => {
    const element = await mount();
    query(element, '#fm-tab-states').click();
    await settle(element);
    const nested = element.renderRoot.querySelector('dpk-board-state-diagram') as NestedStateDiagram | null;
    expect(nested).not.toBeNull();
    expect(nested!.dataError).toBeNull();
    expect(nested!.states).toBe(2);
    expect(nested!.id).toBe('model__loan');
    expect(nested!.getAttribute('chrome')).toBe('none');
    expect(nested!.getAttribute('heading')).toBe('貸出の状態');
    expect(text(element, '.fm-machine-name')).toBe('貸出の状態');
    expect(text(element, '.fm-machine-meta')).toContain('貸出可能');
  });

  it('renders the source in the Code pane with quint highlighting', async () => {
    const element = await mount();
    query(element, '#fm-tab-code').click();
    await settle(element);
    const code = element.renderRoot.querySelector('dpk-code') as HTMLElement | null;
    expect(code).not.toBeNull();
    expect(code?.getAttribute('language')).toBe('quint');
    expect(code?.getAttribute('filename')).toBe('lending.qnt');
  });

  it('offers only the panes that have something to show', async () => {
    const element = await mount({ ...raw, machines: [], code: undefined });
    expect(element.renderRoot.querySelector('.fm-panes')).toBeNull();
    expect(element.renderRoot.querySelector('#fm-pane-states')).toBeNull();
  });

  it('registers every part as a comment target, and a nested state only when it is the page content', async () => {
    const element = await mount();
    const values = element.commentTargets.map((target) => target.value);
    expect(values).toContain('element:model/var/books');
    expect(values).toContain('element:model/field/books/status');
    expect(values).toContain('element:model/guard/lend/available');
    expect(values).toContain('element:model/invariant/one-status');
    expect(values).toContain('element:model/machine/loan');
    expect(values).toContain('element:model/code');
    // Embedded in a view, the view's own shadow-root scan finds the nested board; the outer board leaves those refs to it.
    expect(values.some((value) => value.startsWith('element:model__loan/'))).toBe(false);
    expect(new Set(values).size).toBe(values.length);

    // As a page's content the page reads only this board's snapshot, so the nested states are folded in.
    const hosted = await mountAsPageContent();
    const hostedValues = hosted.commentTargets.map((target) => target.value);
    expect(hostedValues).toContain('element:page-model__loan/node/available');
    expect(hostedValues).toContain('element:page-model/var/books');
    expect(new Set(hostedValues).size).toBe(hostedValues.length);
  });

  it('maps every target to an anchor in the board, hidden panes included', async () => {
    const element = await mount();
    const anchors = [...element.renderRoot.querySelectorAll('[data-dpk-target]')].map(
      (node) => node.getAttribute('data-dpk-target') ?? '',
    );
    const values = element.commentTargets.map((target) => target.value);
    // Each target has at least one anchor (a variable's rides in both the model and the states list).
    for (const value of values) expect(anchors, `${value} has no anchor`).toContain(value);
  });

  it('opens a composer for a field, anchored at that row', async () => {
    const element = await mount();
    reviewComment(element, 'element:model/field/books/status');
    await settle(element);
    expect(text(element, '.comment-target')).toBe('books.status');
  });

  it('submits a comment to the enclosing template', async () => {
    const element = await mount();
    const submitted = vi.fn((event: Event) => event.preventDefault());
    element.addEventListener('dpk-comment-submit', submitted);
    reviewComment(element, 'element:model/var/books');
    await settle(element);
    const textarea = element.renderRoot.querySelector<HTMLTextAreaElement>('.comment-pop textarea');
    if (!textarea) throw new Error('no composer');
    textarea.value = 'この変数の寿命は?';
    textarea.dispatchEvent(new Event('input'));
    await settle(element);
    query(element, '.comment-pop .dpk-btn--accent').click();
    await settle(element);
    expect(submitted).toHaveBeenCalledOnce();
    const event = submitted.mock.calls[0]?.[0];
    expect(event instanceof CustomEvent ? event.detail : null).toEqual({
      target: 'element:model/var/books',
      body: 'この変数の寿命は?',
    });
  });

  it('takes a nested state comment into its own draft when it is the page content', async () => {
    const element = await mountAsPageContent();
    const ref = 'element:page-model__loan/node/available';
    // The nested board's own composer emits this; nothing else in the tree accepts it.
    const accepted = !element.dispatchEvent(
      new CustomEvent('dpk-comment-submit', {
        detail: { target: ref, body: '戻れる?' },
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    expect(accepted).toBe(true);
    expect(element.api.comments).toHaveLength(1);
    expect(element.api.comments[0]?.target.id).toContain('page-model__loan/node/available');
    expect(element.api.comments[0]?.payload).toEqual({ body: '戻れる?' });
  });

  it('shows a notice and no targets for invalid data', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const element = await mount({ ...raw, variables: [{ id: 'v', group: 'ghost', signature: 'X' }] });
    expect(element.dataError).toContain('unknown group');
    expect(text(element, '.fm-notice')).toContain(m.dataError);
    expect(element.commentTargets).toEqual([]);
    expect(console.error).toHaveBeenCalledOnce();
  });

  it('dims the variables an unselected action does not touch', async () => {
    const element = await mount();
    const card = () => element.renderRoot.querySelector<HTMLElement>('[data-variable="books"]');
    expect(card()?.getAttribute('data-dim')).toBeNull();
    query(element, '.fm-action-name').click();
    await settle(element);
    expect(element.selection).toEqual({ kind: 'action', id: 'lend' });
    expect(card()?.getAttribute('data-dim')).toBeNull();
    query(element, '.fm-action-name').click();
    await settle(element);
    expect(element.selection).toBeNull();
  });

  it('opens on the pane the author named', async () => {
    const element = document.createElement('dpk-board-formal-model-diagram');
    if (!(element instanceof DpkBoardFormalModelDiagram)) throw new Error('did not upgrade');
    element.id = 'model';
    element.setAttribute('pane', 'states');
    element.innerHTML = `<script type="application/json">${JSON.stringify(raw)}</script>`;
    document.body.append(element);
    await settle(element);
    expect(paneHidden(element, 'states')).toBe(false);
  });

  it('renders its own text in the page language', async () => {
    const ja = await mount(raw, 'ja');
    expect(paneHidden(ja, 'model')).toBe(false);
    expect(text(ja, '#fm-tab-states')).toBe(formalModelMessages('ja').paneStates);
  });
});
