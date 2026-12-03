import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ContextMenuRequest } from '../../core/context-menu/types';

import { askToShow, findTarget } from '../../core/shell/reveal';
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
  module: 'lending',
  source: 'models/lending.qnt',
  bcs: [
    { id: 'collection', label: '蔵書' },
    { id: 'circulation', label: '貸出' },
  ],
  types: [{ name: 'BookStatus', variants: ['Available', 'OnLoan'] }],
  models: [
    {
      id: 'books',
      bc: 'collection',
      label: '本',
      signature: 'BookId -> Book',
      tags: ['蔵書'],
      fields: [
        { name: 'id', type: 'BookId', key: true },
        { name: 'status', type: 'BookStatus', desc: '貸出の状態' },
      ],
    },
    {
      id: 'loans',
      bc: 'circulation',
      label: '貸出記録',
      signature: 'LoanId -> Loan',
      tags: ['貸出'],
      fields: [{ name: 'bookId', type: 'BookId', ref: 'books.id' }],
    },
  ],
  actions: [
    {
      id: 'lend',
      params: 'bookId: BookId',
      summary: '本を貸し出す',
      tags: ['貸出'],
      guards: [
        { key: 'available', field: 'books', at: 'books.status', label: '貸出可能', expr: 'status == Available' },
      ],
      writes: [{ key: 'add', field: 'loans', label: '貸出を作る', expr: 'loans.put(id, loan)' }],
    },
    {
      id: 'shelve',
      params: 'bookId: BookId',
      summary: '本を棚に戻す',
      tags: ['蔵書'],
      writes: [{ key: 'status', field: 'books', at: 'books.status', label: '貸出可能にする' }],
    },
  ],
  invariants: [
    {
      id: 'one-status',
      scope: 'local',
      model: 'books',
      title: '本の状態は 1 つ',
      refs: ['books.status'],
      expr: 'x == x',
    },
    {
      id: 'loan-exists',
      scope: 'cross',
      title: '貸出の本は蔵書',
      refs: ['loans.bookId', 'books.id'],
      status: 'bounded',
      bound: '12 steps',
    },
  ],
  machines: [
    {
      id: 'bookStatus',
      name: '本の状態',
      model: 'books',
      derive: 'books.get(id).status',
      states: [
        { id: 'available', name: '貸出可能', kind: 'initial' },
        { id: 'onLoan', name: '貸出中' },
      ],
      transitions: [{ id: 'lend-t', from: 'available', to: 'onLoan', title: '貸す' }],
    },
  ],
};

/** What an author slots into the Code pane: the board knows nothing about it. */
const CODE_SLOT = '<pre slot="code" class="slotted-source">module lending {}</pre>';

afterEach(() => {
  document.body.replaceChildren();
});

const settle = async (element: DpkBoardFormalModelDiagram): Promise<void> => {
  for (let index = 0; index < 4; index++) await element.updateComplete;
};

const mount = async (data: unknown = raw, lang?: string, slot = ''): Promise<DpkBoardFormalModelDiagram> => {
  const element = document.createElement('dpk-board-formal-model-diagram');
  if (!(element instanceof DpkBoardFormalModelDiagram)) throw new Error('did not upgrade');
  element.id = 'model';
  if (lang !== undefined) element.setAttribute('lang', lang);
  element.innerHTML = `<script type="application/json">${JSON.stringify(data)}</script>${slot}`;
  document.body.append(element);
  await settle(element);
  return element;
};

/** The board as a page's content (its parent is a `<dpk-page name='…'>`), where `board` is set. */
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

const button = (element: DpkBoardFormalModelDiagram, label: string): HTMLElement => {
  const found = [...element.renderRoot.querySelectorAll<HTMLElement>('button')].find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no button ${label}`);
  return found;
};

const opacity = (element: DpkBoardFormalModelDiagram, model: string): string =>
  query(element, `.qc-card[data-model="${model}"]`).style.opacity;

const RECTS = (): DOMRectList => [new DOMRect(0, 0, 40, 20)] as unknown as DOMRectList;
const NO_RECTS = (): DOMRectList => [] as unknown as DOMRectList;

/**
 * A target in one pane, drawn only while that pane is open, then the reveal a
 * comment in the review runs: ask the board to show it, as `reveal` does, and
 * let the answer land. A pane that already marks the target is used as it is;
 * a state node (drawn by the nested board) is stood in for by a marked span.
 */
const revealIn = async (element: DpkBoardFormalModelDiagram, pane: string, ref: string): Promise<HTMLElement> => {
  const holder = query(element, `#fm-pane-${pane}`);
  if (holder.querySelector(`[data-dpk-target="${ref}"]`) === null) {
    holder.insertAdjacentHTML('beforeend', `<span data-dpk-target="${ref}"></span>`);
  }
  const target = holder.querySelector<HTMLElement>(`[data-dpk-target="${ref}"]`);
  if (target === null) throw new Error(`no target ${ref}`);
  vi.spyOn(target, 'getClientRects').mockImplementation(() => (paneHidden(element, pane) ? NO_RECTS() : RECTS()));
  expect(findTarget(element, ref)).toBe(target);
  await expect(askToShow(target, ref)).resolves.toBe(true);
  await settle(element);
  return target;
};

describe('dpk-board-formal-model-diagram', () => {
  it('opens on the model, with the state diagram hidden and the Code pane empty until something is slotted in', async () => {
    const element = await mount(raw, undefined, CODE_SLOT);
    expect(paneHidden(element, 'model')).toBe(false);
    expect(paneHidden(element, 'states')).toBe(true);
    expect(paneHidden(element, 'code')).toBe(true);
    expect(query(element, 'dpk-dialog-panel').hasAttribute('canvas')).toBe(true);
  });

  it('frames each BC and cards its models with their fields', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelectorAll('.qc-bc')).toHaveLength(2);
    expect(text(element, '.qc-card[data-model="books"] .qc-model-name')).toBe('Book');
    expect(text(element, '.qc-card[data-model="books"] .qc-model-jp')).toBe('本');
    expect(element.renderRoot.querySelector('.qc-card[data-model="books"] .qc-tag--key')).not.toBeNull();
    expect(element.renderRoot.querySelectorAll('.qc-card[data-model="books"] .qc-field')).toHaveLength(2);
    expect(text(element, '.qc-cross-band')).toContain('貸出の本は蔵書');
  });

  it('shows no count summary on the panel or in the toolbar', async () => {
    const element = await mount();
    expect(query(element, 'dpk-dialog-panel').hasAttribute('label')).toBe(false);
    expect(element.renderRoot.querySelector('.diagram-stats')).toBeNull();
  });

  it('lists the actions in the drawer with their R / W chips', async () => {
    const element = await mount();
    expect(text(element, '[data-action="lend"] .qc-action-name')).toContain('lend(');
    const chips = [...element.renderRoot.querySelectorAll('[data-action="lend"] .qc-mchip')].map((chip) =>
      chip.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(chips).toEqual(['R Book', 'W Loan']);
  });

  it('locks an action on click: marks what it touches and dims the rest', async () => {
    const element = await mount();
    query(element, '[data-action="shelve"]').click();
    await settle(element);
    expect(element.selection).toEqual({ kind: 'action', id: 'shelve' });
    expect(opacity(element, 'books')).toBe('1');
    expect(Number(opacity(element, 'loans'))).toBeLessThan(1);
    expect(button(element, m.clearSelection).hidden).toBe(false);
    button(element, m.clearSelection).click();
    await settle(element);
    expect(element.selection).toBeNull();
    expect(opacity(element, 'loans')).toBe('1');
  });

  it('marks the fields a locked action reads and writes, and the invariants its writes can break', async () => {
    const element = await mount();
    query(element, '[data-action="lend"]').click();
    await settle(element);
    const status = query(element, '.qc-field[data-field-row="books.status"]');
    expect(status.classList.contains('is-r')).toBe(true);
    expect(status.getAttribute('title')).toBe('R: status == Available');
    expect(text(element, '[data-gw="books.status"]')).toBe('R');
    expect(text(element, '[data-gw="loans"]')).toBe('W');
    expect(query(element, '[data-gw="loans"]').classList.contains('is-w')).toBe(true);
    expect(query(element, '.qc-card[data-model="loans"]').classList.contains('is-related')).toBe(true);
    expect(query(element, '[data-unchanged="books"]').classList.contains('is-on')).toBe(false);
    expect(query(element, '[data-action="lend"]').classList.contains('is-locked')).toBe(true);
    expect(query(element, '.qc-cross-card[data-inv="loan-exists"]').classList.contains('is-inv-hit')).toBe(true);
  });

  it('marks a picked field, the invariants that read it, and the actions that touch its model', async () => {
    const element = await mount();
    query(element, '.qc-inv[data-inv="one-status"]').click();
    await settle(element);
    const invariant = query(element, '.qc-inv[data-inv="one-status"]');
    expect(invariant.classList.contains('is-active')).toBe(true);
    expect(invariant.getAttribute('aria-pressed')).toBe('true');
    expect(query(element, '.qc-field[data-field-row="books.status"]').classList.contains('is-inv-ref')).toBe(true);
    expect(query(element, '[data-action="shelve"]').classList.contains('is-erd-hit')).toBe(true);

    query(element, '.qc-field[data-field-row="books.status"]').click();
    await settle(element);
    const field = query(element, '.qc-field[data-field-row="books.status"]');
    expect(field.classList.contains('is-field-active')).toBe(true);
    expect(field.getAttribute('aria-pressed')).toBe('true');
    expect(invariant.hasAttribute('aria-pressed')).toBe(false);
    expect(field.getAttribute('title')).toBe('貸出の状態');
  });

  it('marks what the search finds and fades the rest', async () => {
    const element = await mount();
    const input = query(element, '.qc-search input') as HTMLInputElement;
    input.value = 'bookid';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 150));
    await settle(element);
    expect(query(element, '.qc-card[data-model="loans"]').classList.contains('is-search-hit')).toBe(true);
    expect(query(element, '.qc-field[data-field-row="loans.bookId"]').classList.contains('is-search-hit')).toBe(true);
    expect(query(element, '[data-action="lend"]').classList.contains('is-search')).toBe(true);
    expect(query(element, '.qc-cross-card[data-inv="loan-exists"]').style.opacity).toBe('0.3');
  });

  it('spells out a sum-typed field under its row', async () => {
    const element = await mount();
    const tags = [...element.renderRoot.querySelectorAll('.qc-card[data-model="books"] .qc-field-sum .qc-enum-tag')];
    expect(tags.map((tag) => tag.textContent)).toEqual(['Available', 'OnLoan']);
  });

  it('opens the action detail with its reads and writes', async () => {
    const element = await mount();
    query(element, '[data-action-detail="lend"]').click();
    await settle(element);
    expect(text(element, '.qc-tooltip-summary')).toBe('本を貸し出す');
    expect(text(element, '.qc-tooltip')).toContain('貸出可能');
    expect(text(element, '.qc-tooltip')).toContain('貸出を作る');
  });

  it('shows the Quint expressions only when the reader asks', async () => {
    const element = await mount();
    expect(query(element, '.qc-root').getAttribute('data-show-expr')).toBe('false');
    button(element, m.showExpr).click();
    await settle(element);
    expect(query(element, '.qc-root').getAttribute('data-show-expr')).toBe('true');
  });

  it('hides and shows the BC frames', async () => {
    const element = await mount();
    button(element, m.bcFrames).click();
    await settle(element);
    expect(query(element, '.qc-bc-layer').hidden).toBe(true);
  });

  it('hides and shows the drawer from the floating controls', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelector('.fm-toolbar .qc-drawer-toggle')).toBeNull();
    const toggle = query(element, '.qc-controls .qc-drawer-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    await settle(element);
    expect(query(element, '.qc-controls .qc-drawer-toggle').getAttribute('aria-expanded')).toBe('false');
    expect(query(element, 'dpk-dialog-panel').classList.contains('has-drawer')).toBe(false);
    query(element, '.qc-controls .qc-drawer-toggle').click();
    await settle(element);
    expect(query(element, 'dpk-dialog-panel').classList.contains('has-drawer')).toBe(true);
  });

  it('closes the drawer from the close button in its head', async () => {
    const element = await mount();
    const close = query(element, '.qc-drawer-head .qc-drawer-close');
    expect(close.tagName).toBe('BUTTON');
    expect(close.getAttribute('aria-label')).toBe(m.closeDrawer);
    close.click();
    await settle(element);
    expect(query(element, 'dpk-dialog-panel').classList.contains('has-drawer')).toBe(false);
    expect(query(element, '.qc-controls .qc-drawer-toggle').getAttribute('aria-expanded')).toBe('false');
  });

  it('filters by a label chip and hides the actions without it', async () => {
    const element = await mount();
    element.tagFilter = { active: ['貸出'], match: 'all' };
    await settle(element);
    expect(query(element, '.qc-action-row[data-row="shelve"]').hidden).toBe(true);
    expect(query(element, '.qc-action-row[data-row="lend"]').hidden).toBe(false);
    expect(Number(opacity(element, 'books'))).toBeLessThan(1);
  });

  it('puts the pane switch last in the one control row', async () => {
    const element = await mount(raw, undefined, CODE_SLOT);
    const toolbar = query(element, '.fm-toolbar');
    expect(toolbar.lastElementChild?.classList.contains('fm-panes')).toBe(true);
    query(element, '#fm-tab-code').click();
    await settle(element);
    expect(query(element, '.fm-toolbar').lastElementChild?.classList.contains('fm-panes')).toBe(true);
    expect(element.renderRoot.querySelector('.fm-toolbar-actions')).toBeNull();
    expect(query(element, 'dpk-dialog-panel').hasAttribute('canvas')).toBe(false);
  });

  it('switches panes from the segmented control', async () => {
    const element = await mount();
    query(element, '#fm-tab-states').click();
    await settle(element);
    expect(paneHidden(element, 'states')).toBe(false);
    expect(paneHidden(element, 'model')).toBe(true);
    expect(query(element, '#fm-tab-states').getAttribute('aria-selected')).toBe('true');
    expect(query(element, '#fm-tab-model').getAttribute('tabindex')).toBe('-1');
  });

  it('opens the pane a revealed target lives in', async () => {
    const element = await mount(raw, undefined, CODE_SLOT);
    expect(paneHidden(element, 'states')).toBe(true);

    await revealIn(element, 'states', 'element:model__bookStatus/node/available');
    expect(paneHidden(element, 'states')).toBe(false);
    expect(paneHidden(element, 'model')).toBe(true);
    expect(paneHidden(element, 'code')).toBe(true);
    expect(query(element, '#fm-tab-states').getAttribute('aria-selected')).toBe('true');

    await revealIn(element, 'code', 'element:model/code');
    expect(paneHidden(element, 'code')).toBe(false);
    expect(paneHidden(element, 'states')).toBe(true);

    await revealIn(element, 'model', 'element:model/model/books');
    expect(paneHidden(element, 'model')).toBe(false);
    expect(paneHidden(element, 'code')).toBe(true);
  });

  it('leaves focus in the review when it opens a pane for a target', async () => {
    const element = await mount();
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);
    elsewhere.focus();

    await revealIn(element, 'states', 'element:model__bookStatus/node/available');
    expect(document.activeElement).toBe(elsewhere);
  });

  it('ignores a reveal for a pane it does not offer', async () => {
    const element = await mount({ ...raw, machines: [] });
    const model = query(element, '#fm-pane-model');
    model.insertAdjacentHTML('beforeend', '<span data-dpk-target="element:model/model/books"></span>');
    const target = query(element, '[data-dpk-target="element:model/model/books"]');

    const event = new CustomEvent('dpk-reveal-target', { bubbles: true, composed: true, cancelable: true });
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('cycles the panes with the arrow keys and Home / End', async () => {
    const element = await mount(raw, undefined, CODE_SLOT);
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

  it('keeps the pane switch without chrome, and drops the filter and search', async () => {
    const element = document.createElement('dpk-board-formal-model-diagram');
    if (!(element instanceof DpkBoardFormalModelDiagram)) throw new Error('did not upgrade');
    element.id = 'model';
    element.setAttribute('chrome', 'none');
    element.innerHTML = `<script type="application/json">${JSON.stringify(raw)}</script>`;
    document.body.append(element);
    await settle(element);
    expect(element.renderRoot.querySelector('.fm-panes')).not.toBeNull();
    expect(element.renderRoot.querySelector('dpk-tag-filter')).toBeNull();
    expect(element.renderRoot.querySelector('.qc-search')).toBeNull();
  });

  it('draws the state machine with the nested state-diagram board', async () => {
    const element = await mount();
    query(element, '#fm-tab-states').click();
    await settle(element);
    const nested = element.renderRoot.querySelector('dpk-board-state-diagram') as NestedStateDiagram | null;
    expect(nested).not.toBeNull();
    expect(nested!.dataError).toBeNull();
    expect(nested!.states).toBe(2);
    expect(nested!.id).toBe('model__bookStatus');
    expect(nested!.getAttribute('chrome')).toBe('none');
    expect(nested!.getAttribute('heading')).toBe('本の状態');
    expect(text(element, '.fm-machine-meta')).toContain('貸出可能');
    expect(text(element, '.fm-stateless')).toContain('貸出記録');
  });

  it('shows what the author slotted into the Code pane, and nothing the board assumed', async () => {
    const element = await mount(raw, undefined, CODE_SLOT);
    query(element, '#fm-tab-code').click();
    await settle(element);
    const slot = element.renderRoot.querySelector<HTMLSlotElement>('slot[name="code"]');
    expect(slot?.assignedElements().map((child) => child.className)).toEqual(['slotted-source']);
    expect(element.renderRoot.querySelector('dpk-code')).toBeNull();
    expect(paneHidden(element, 'code')).toBe(false);
  });

  it('offers the Code pane while something is slotted in, and follows it coming and going', async () => {
    const element = await mount();
    expect(element.renderRoot.querySelector('#fm-tab-code')).toBeNull();
    expect(paneHidden(element, 'code')).toBe(true);

    const source = document.createElement('pre');
    source.setAttribute('slot', 'code');
    element.append(source);
    await settle(element);
    expect(query(element, '#fm-tab-code')).not.toBeNull();
    expect(element.commentTargets.map((target) => target.value)).toContain('element:model/code');

    source.remove();
    await settle(element);
    expect(element.renderRoot.querySelector('#fm-tab-code')).toBeNull();
    expect(element.commentTargets.map((target) => target.value)).not.toContain('element:model/code');
  });

  it('offers only the panes that have something to show', async () => {
    const element = await mount({ ...raw, machines: [] });
    expect(element.renderRoot.querySelector('.fm-panes')).toBeNull();
    expect(element.renderRoot.querySelector('#fm-pane-states')).toBeNull();
  });

  it('registers every part as a comment target, and a nested state only when it is the page content', async () => {
    const element = await mount(raw, undefined, CODE_SLOT);
    const values = element.commentTargets.map((target) => target.value);
    expect(values).toContain('element:model/bc/collection');
    expect(values).toContain('element:model/model/books');
    expect(values).toContain('element:model/field/books/status');
    expect(values).toContain('element:model/guard/lend/available');
    expect(values).toContain('element:model/invariant/one-status');
    expect(values).toContain('element:model/machine/bookStatus');
    expect(values).toContain('element:model/code');
    expect(values.some((value) => value.startsWith('element:model__bookStatus/'))).toBe(false);
    expect(new Set(values).size).toBe(values.length);

    const hosted = await mountAsPageContent();
    const hostedValues = hosted.commentTargets.map((target) => target.value);
    expect(hostedValues).toContain('element:page-model__bookStatus/node/available');
    expect(new Set(hostedValues).size).toBe(hostedValues.length);
  });

  it('maps every target to an anchor, the steps once their action detail is open', async () => {
    const element = await mount();
    const anchors = (): string[] =>
      [...element.renderRoot.querySelectorAll('[data-dpk-target]')].map(
        (node) => node.getAttribute('data-dpk-target') ?? '',
      );
    for (const id of ['lend', 'shelve']) {
      query(element, `[data-action-detail="${id}"]`).click();
      await settle(element);
      const present = anchors();
      for (const target of element.commentTargets) {
        const step = /\/(guard|write)\/([^/]+)\//.exec(target.value);
        if (step !== null && step[2] !== id) continue;
        expect(present, `${target.value} has no anchor`).toContain(target.value);
      }
    }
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
    reviewComment(element, 'element:model/model/books');
    await settle(element);
    const textarea = element.renderRoot.querySelector<HTMLTextAreaElement>('.comment-pop textarea');
    if (!textarea) throw new Error('no composer');
    textarea.value = 'この集約の寿命は?';
    textarea.dispatchEvent(new Event('input'));
    await settle(element);
    query(element, '.comment-pop .dpk-btn--accent').click();
    await settle(element);
    expect(submitted).toHaveBeenCalledOnce();
    const event = submitted.mock.calls[0]?.[0];
    expect(event instanceof CustomEvent ? event.detail : null).toEqual({
      target: 'element:model/model/books',
      body: 'この集約の寿命は?',
    });
  });

  it('takes a nested state comment into its own draft when it is the page content', async () => {
    const element = await mountAsPageContent();
    const ref = 'element:page-model__bookStatus/node/available';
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
    expect(element.api.comments[0]?.target.id).toContain('page-model__bookStatus/node/available');
  });

  it('shows a notice and no targets for invalid data', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const element = await mount({ ...raw, models: [{ id: 'v', bc: 'ghost', signature: 'X' }] });
    expect(element.dataError).toContain('unknown bc');
    expect(text(element, '.fm-notice')).toContain(m.dataError);
    expect(element.commentTargets).toEqual([]);
    expect(console.error).toHaveBeenCalledOnce();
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

  it('holds the pane the author named back until something is slotted into the Code pane', async () => {
    const element = document.createElement('dpk-board-formal-model-diagram');
    if (!(element instanceof DpkBoardFormalModelDiagram)) throw new Error('did not upgrade');
    element.id = 'model';
    element.setAttribute('pane', 'code');
    element.innerHTML = `<script type="application/json">${JSON.stringify(raw)}</script>`;
    document.body.append(element);
    await settle(element);
    expect(paneHidden(element, 'model')).toBe(false);

    element.insertAdjacentHTML('beforeend', CODE_SLOT);
    await settle(element);
    element.setAttribute('pane', 'code');
    element.requestUpdate();
    await settle(element);
    expect(paneHidden(element, 'code')).toBe(false);
  });

  it('renders its own text in the page language', async () => {
    const ja = await mount(raw, 'ja');
    expect(text(ja, '#fm-tab-states')).toBe(formalModelMessages('ja').paneStates);
  });

  it('renders derived diffs between before and after snapshots across cards, fields, invariants, actions, machines and legend', async () => {
    const after = {
      ...raw,
      models: [
        {
          id: 'books',
          bc: 'collection',
          label: '本',
          signature: 'BookId -> CatalogBook',
          tags: ['蔵書'],
          fields: [
            { name: 'id', type: 'BookId', key: true },
            { name: 'status', type: 'LoanStatus' },
            { name: 'isbn', type: 'str' },
          ],
        },
      ],
      actions: [
        {
          id: 'lend',
          params: 'bookId: BookId',
          summary: '蔵書を貸し出す',
          tags: ['貸出'],
          guards: [
            {
              key: 'available',
              field: 'books',
              at: 'books.status',
              label: '貸出準備完了',
              expr: 'status == Ready',
            },
          ],
          writes: [{ key: 'onLoan', field: 'books', at: 'books.status', label: '貸出中にする' }],
        },
      ],
      invariants: [
        {
          id: 'one-status',
          scope: 'local',
          model: 'books',
          title: '本の状態は 1 つ',
          status: 'verified',
          expr: 'x == x',
          refs: ['books.status'],
        },
      ],
      machines: [
        {
          ...raw.machines[0]!,
          states: [...raw.machines[0]!.states, { id: 'lost', name: '紛失', kind: 'terminal' }],
        },
      ],
    };

    const element = await mount({ before: raw, after });
    const shadow = element.shadowRoot!;

    // Legend includes diff entries when a diff is present.
    expect(text(element, '.qc-legend')).toContain(m.legendAdded);
    expect(text(element, '.qc-legend')).toContain(m.legendRemoved);
    expect(text(element, '.qc-legend')).toContain(m.legendChanged);

    // Changed model card shows diff badge and del/ins signature.
    const booksCard = shadow.querySelector('[data-model="books"]');
    expect(booksCard?.getAttribute('data-status')).toBe('changed');
    expect(booksCard?.classList.contains('has-diff')).toBe(true);
    expect(booksCard?.querySelector('.qc-card-head .qc-diff-badge')?.textContent).toContain(m.diffLabel('changed'));
    expect(booksCard?.querySelector('.qc-sig del')?.textContent).toBe('BookId -> Book');
    expect(booksCard?.querySelector('.qc-sig ins')?.textContent).toBe('BookId -> CatalogBook');

    // Changed and added field rows show marks and del/ins type.
    const statusRow = shadow.querySelector('[data-field-row="books.status"]');
    expect(statusRow?.getAttribute('data-status')).toBe('changed');
    expect(statusRow?.querySelector('.qc-field-mark')?.textContent).toBe('~');
    expect(statusRow?.querySelector('.qc-field-type del')?.textContent).toBe('BookStatus');
    expect(statusRow?.querySelector('.qc-field-type ins')?.textContent).toBe('LoanStatus');

    const isbnRow = shadow.querySelector('[data-field-row="books.isbn"]');
    expect(isbnRow?.getAttribute('data-status')).toBe('added');
    expect(isbnRow?.querySelector('.qc-field-mark')?.textContent).toBe('+');

    // Removed model card stays drawn with removed status.
    const loansCard = shadow.querySelector('[data-model="loans"]');
    expect(loansCard?.getAttribute('data-status')).toBe('removed');
    expect(loansCard?.classList.contains('is-removed')).toBe(true);

    // Changed invariant shows previous status struck through; removed cross invariant stays drawn.
    const localInv = shadow.querySelector('[data-inv="one-status"]');
    expect(localInv?.getAttribute('data-status')).toBe('changed');
    expect(localInv?.querySelector('.qc-status del')?.textContent).toBe('planned');

    const crossInv = shadow.querySelector('[data-inv="loan-exists"]');
    expect(crossInv?.getAttribute('data-status')).toBe('removed');

    // Action row shows changed badge and detail tooltip shows step diffs.
    const lendBtn = shadow.querySelector('[data-action="lend"]');
    expect(lendBtn?.getAttribute('data-status')).toBe('changed');
    shadow.querySelector<HTMLButtonElement>('[data-action-detail="lend"]')?.click();
    await settle(element);
    expect(shadow.querySelector('.qc-tooltip-summary del')?.textContent).toBe('本を貸し出す');
    expect(shadow.querySelector('.qc-tooltip-item[data-status="changed"] .qc-tooltip-text del')?.textContent).toBe(
      '貸出可能',
    );
    expect(shadow.querySelector('.qc-tooltip-item[data-status="removed"]')).not.toBeNull();
    expect(shadow.querySelector('.qc-tooltip-item[data-status="added"]')).not.toBeNull();

    // State diagram machine section carries its diff status.
    const machine = shadow.querySelector('[data-machine="bookStatus"]');
    expect(machine?.getAttribute('data-status')).toBe('changed');
    expect(machine?.querySelector('.fm-machine-name .qc-diff-badge')?.textContent).toContain(m.diffLabel('changed'));
  });

  it('omits diff legend entries when no diff is present', async () => {
    const element = await mount(raw);
    expect(text(element, '.qc-legend')).not.toContain(m.legendAdded);
  });
});
