// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DpkViewPlain } from '../views/plain/element';

import { queryAllDeep } from '../lib/dom/deep';
import { shownCommentPanelOf } from './layouts/review/element.testing';
import { coreMessages } from './messages';
import { changeLogScript, showChange } from './testing/change-notices';
import '../index';

const messages = coreMessages('en');

const grill = {
  questions: [
    {
      id: 'retry',
      title: 'Retry twice?',
      options: [
        { id: 'key', label: 'Use an idempotency key' },
        { id: 'lookup', label: 'Look the result up first' },
      ],
    },
    { id: 'notify', title: 'Who hears of it?' },
  ],
  history: [{ questions: [{ id: 'deadline', title: 'Deadline?', answer: { kind: 'free', text: 'Before dispatch' } }] }],
};

const mount = (questions: unknown = grill, attributes = '', log = ''): DpkViewPlain => {
  window.location.hash = '';
  document.body.innerHTML = `
    <dpk-view-plain storage="memory" ${attributes}>
      ${log}
      <script type="application/json">${JSON.stringify({ title: 'Cancel orders' })}</script>
      ${questions === null ? '' : `<script type="application/json" data-dpk-grill>${JSON.stringify(questions)}</script>`}
      <section slot="main"><p id="retry-mark" data-grill-questions="Q1 Q2">Payment</p></section>
    </dpk-view-plain>`;
  const element = document.querySelector('dpk-view-plain');
  if (!(element instanceof HTMLElement)) throw new Error('element did not upgrade');
  return element as DpkViewPlain;
};

type Updating = HTMLElement & { readonly updateComplete: Promise<unknown> };

const frameOf = (element: DpkViewPlain): Updating | null =>
  element.shadowRoot?.querySelector<Updating>('dpk-internal-layout-panel') ?? null;

const reviewOf = (element: DpkViewPlain): Updating | null =>
  frameOf(element)?.shadowRoot?.querySelector<Updating>('dpk-internal-layout-review') ?? null;

const settle = async (element: DpkViewPlain): Promise<void> => {
  await element.api.ready;
  for (let i = 0; i < 3; i += 1) {
    await element.updateComplete;
    await frameOf(element)?.updateComplete;
    await reviewOf(element)?.updateComplete;
    await Promise.resolve();
  }
};

/** The questions the side panel shows, or `null` while it shows none. */
const questions = (element: DpkViewPlain): ShadowRoot | null => reviewOf(element)?.shadowRoot ?? null;

const root = (element: DpkViewPlain): ShadowRoot => {
  if (!element.shadowRoot) throw new Error('no shadow root');
  return element.shadowRoot;
};

const toggle = (element: DpkViewPlain, section: string): HTMLElement | null =>
  root(element).querySelector<HTMLElement>(`.dpk-review-toggle[data-section="${section}"]`);

afterEach(() => {
  document.body.replaceChildren();
  window.location.hash = '';
  vi.restoreAllMocks();
});

describe('questions on any template', () => {
  it('puts the questions toggle after the changes and the comments, counting answers', async () => {
    const element = mount();
    await settle(element);
    const sections = [...root(element).querySelectorAll('.dpk-review-toggle')].map((button) =>
      button.getAttribute('data-section'),
    );
    expect(sections).toEqual(['comments', 'changes', 'questions']);
    expect(toggle(element, 'questions')?.getAttribute('data-tooltip')).toBe(messages.grill);
    expect(toggle(element, 'questions')?.querySelector('.dpk-review-badge')?.textContent).toBe('0/2');
  });

  it('asks nothing and watches nothing on a page without questions', async () => {
    const element = mount(null);
    await settle(element);
    expect(toggle(element, 'questions')).toBeNull();
    expect(queryAllDeep(element, '.dpk-grill-badge')).toEqual([]);
    expect(queryAllDeep(element, '[data-dpk-badge-gutter]')).toEqual([]);
  });

  it('opens the questions as a section of the side panel, in place of the comment panel', async () => {
    const element = mount();
    await settle(element);
    toggle(element, 'questions')?.click();
    await settle(element);
    const review = questions(element);
    expect(element.notesOpen).toBe(true);
    expect(element.panelSection).toBe('questions');
    expect(review?.querySelector('.dpk-grill')).not.toBeNull();
    expect(review?.querySelector('.dpk-grill-head')).toBeNull();
    expect(frameOf(element)?.shadowRoot?.querySelector('dpk-comment-panel')).toBeNull();
    expect(toggle(element, 'questions')?.getAttribute('aria-pressed')).toBe('true');
    expect(review?.querySelector('[data-question="retry"] .dpk-grill-heading')?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    review?.querySelector<HTMLButtonElement>('.dpk-grill-round')?.click();
    await settle(element);
    expect(
      [...(review?.querySelectorAll('.dpk-grill-rounds [role="option"] .dpk-rich-select-option-label') ?? [])].map(
        (option) => option.textContent,
      ),
    ).toEqual([messages.grillRoundOption(messages.grillCurrentRound, 2), messages.grillRoundOption('v1', 1)]);
  });

  it('keeps a comment half written in the comment panel while the panel shows the questions', async () => {
    const element = mount();
    await settle(element);
    toggle(element, 'comments')?.click();
    await settle(element);
    const typed = (await shownCommentPanelOf(element)).querySelector<HTMLTextAreaElement>('.composer textarea');
    if (!typed) throw new Error('no composer');
    typed.focus();
    typed.value = 'Half written';
    typed.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    toggle(element, 'questions')?.click();
    await settle(element);
    toggle(element, 'comments')?.click();
    await settle(element);
    const area = (await shownCommentPanelOf(element)).querySelector<HTMLTextAreaElement>('.composer textarea');
    area?.focus();
    await settle(element);
    expect(area?.value).toBe('Half written');
  });

  it('opens from notes="questions", and falls back to the comments without questions', async () => {
    const asked = mount(grill, 'notes="questions" notes-open');
    await settle(asked);
    expect(asked.notesOpen).toBe(true);
    expect(asked.panelSection).toBe('questions');
    const silent = mount(null, 'notes="questions" notes-open');
    await settle(silent);
    expect(silent.notesOpen).toBe(true);
    expect(silent.panelSection).toBe('comments');
  });

  it('records a picked option as an answer, advances to the next question, and keeps one answer each', async () => {
    const element = mount();
    await settle(element);
    toggle(element, 'questions')?.click();
    await settle(element);
    const pick = (id: string): void => {
      const input = questions(element)?.querySelector<HTMLInputElement>(`[data-choice="${id}"] input`);
      if (!input) throw new Error(`no choice ${id}`);
      input.checked = true;
      input.dispatchEvent(new Event('change'));
    };
    pick('key');
    await settle(element);
    expect(element.api.snapshot().answers).toEqual({ retry: { kind: 'option', optionId: 'key' } });
    expect(toggle(element, 'questions')?.querySelector('.dpk-review-badge')?.textContent).toBe('1/2');
    expect(toggle(element, 'changes')?.querySelector('.dpk-review-badge')).toBeNull();
    expect(
      questions(element)?.querySelector('[data-question="notify"] .dpk-grill-heading')?.getAttribute('aria-expanded'),
    ).toBe('true');

    questions(element)?.querySelector<HTMLButtonElement>('[data-question="retry"] .dpk-grill-heading')?.click();
    await settle(element);
    pick('lookup');
    await settle(element);
    expect(element.api.snapshot().answers).toEqual({ retry: { kind: 'option', optionId: 'lookup' } });
    expect(element.controller.actions.filter((action) => action.type === 'answer')).toHaveLength(1);
    expect(element.api.exportBrief()).toContain('`grill:retry`');
  });

  it('hands the draft off from the foot of the questions, where the comment panel cannot be seen', async () => {
    const element = mount();
    await settle(element);
    element.api.comment('page:plain', 'Looks fine');
    toggle(element, 'questions')?.click();
    await settle(element);
    expect(questions(element)?.querySelector('.dpk-grill-footer .dpk-dock-actions button')).not.toBeNull();
    expect(root(element).querySelector('.dpk-overlay > .dpk-dock')).toBeNull();
  });

  it('lays a badge per mark, and opens its question when pressed', async () => {
    const element = mount();
    await settle(element);
    const badges = queryAllDeep(element, '.dpk-grill-badge') as HTMLButtonElement[];
    expect(badges.map((badge) => badge.textContent?.trim())).toEqual(['Q1', 'Q2']);
    expect(queryAllDeep(element, '[data-dpk-badge-gutter]')).toHaveLength(1);
    badges[1]?.click();
    await settle(element);
    expect(element.notesOpen).toBe(true);
    expect(
      questions(element)?.querySelector('[data-question="notify"] .dpk-grill-heading')?.getAttribute('aria-expanded'),
    ).toBe('true');
    expect(queryAllDeep(element, '.dpk-grill-badge')[1]?.getAttribute('aria-pressed')).toBe('true');
  });

  it('lays every badge inside the box that holds its mark, not over the page', async () => {
    const element = mount();
    await settle(element);
    const mark = queryAllDeep(element, '#retry-mark')[0];
    const portal = queryAllDeep(element, '.dpk-grill-portal')[0];
    expect(mark).not.toBeUndefined();
    expect(portal).not.toBeUndefined();
    expect(portal?.parentElement?.contains(mark ?? null)).toBe(true);
    expect(document.querySelector('.dpk-grill-portal')?.parentElement).not.toBe(document.body);
  });

  it('follows marks the author adds later', async () => {
    const element = mount();
    await settle(element);
    const mark = document.createElement('p');
    mark.slot = 'main';
    mark.dataset['grillQuestions'] = 'Q2';
    element.append(mark);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await settle(element);
    expect(queryAllDeep(element, '.dpk-grill-badge')).toHaveLength(3);
  });

  it('"Show" on a change about a question opens it', async () => {
    const element = mount(grill, '', changeLogScript('grill:notify'));
    await settle(element);
    const shown = await showChange(element);
    expect(element.notesOpen).toBe(true);
    expect(shown?.getAttribute('data-question')).toBe('notify');
    expect(
      questions(element)?.querySelector('[data-question="notify"] .dpk-grill-heading')?.getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('lets a review comment point at a question', async () => {
    const element = mount();
    await settle(element);
    expect(element.api.comment('grill:notify', 'Ask the seller too').ok).toBe(true);
    element.notesOpen = true;
    await settle(element);
    const panel = await shownCommentPanelOf(element);
    expect(panel.querySelectorAll('.groups .item')).toHaveLength(1);
    expect(element.api.exportBrief()).toContain('grill:notify');
  });

  it('reads the base data when the questions block is written before it', async () => {
    window.location.hash = '';
    document.body.innerHTML = `
      <dpk-view-plain storage="memory">
        <script type="application/json" data-dpk-grill>${JSON.stringify(grill)}</script>
        <script type="application/json">${JSON.stringify({ title: 'Cancel orders' })}</script>
        <section slot="main"><p>Body</p></section>
      </dpk-view-plain>`;
    const element = document.querySelector('dpk-view-plain');
    if (!(element instanceof HTMLElement)) throw new Error('element did not upgrade');
    await settle(element as DpkViewPlain);
    expect(root(element as DpkViewPlain).querySelector('.dpk-title-bar h1')?.textContent).toBe('Cancel orders');
    expect(toggle(element as DpkViewPlain, 'questions')?.querySelector('.dpk-review-badge')?.textContent).toBe('0/2');
  });

  it('reports a malformed block and keeps the page', async () => {
    const element = mount({ questions: [{ id: 'a' }] });
    await settle(element);
    const banner = root(element).querySelector('.dpk-banner');
    expect(banner?.textContent).toContain(messages.grillError);
    expect(root(element).querySelector('.dpk-title-bar h1')?.textContent).toBe('Cancel orders');
    expect(toggle(element, 'questions')).toBeNull();
  });

  it('resets question answers and clears review comments independently within their own scopes', async () => {
    const element = mount();
    await settle(element);
    expect(element.api.comment('page:plain', 'Keep this comment').ok).toBe(true);
    toggle(element, 'questions')?.click();
    await settle(element);
    const resetBtn = () => questions(element)?.querySelector<HTMLButtonElement>('.dpk-grill-reset');
    expect(resetBtn()?.disabled).toBe(true);
    // Answer Q1.
    questions(element)?.querySelector<HTMLInputElement>('[data-question="retry"] input[type="radio"]')?.click();
    await settle(element);
    expect(resetBtn()?.disabled).toBe(false);
    expect(element.api.actions).toHaveLength(2);

    // Resetting questions removes only the answer and leaves the review comment.
    resetBtn()?.click();
    await settle(element);
    root(element).querySelector<HTMLButtonElement>('dialog.dpk-confirm-dialog button[value="confirm"]')?.click();
    await settle(element);
    expect(element.api.actions.map((action) => action.type)).toEqual(['comment']);
    expect(resetBtn()?.disabled).toBe(true);

    // Answer Q2, then clear comments from the review tab: the answer must remain.
    questions(element)?.querySelector<HTMLInputElement>('[data-question="notify"] input[type="radio"]')?.click();
    await settle(element);
    expect(element.api.actions).toHaveLength(2);
    toggle(element, 'comments')?.click();
    await settle(element);
    const panel = await shownCommentPanelOf(element);
    const clearBtn = panel.querySelector<HTMLButtonElement>('footer .footer-actions button.dpk-btn--ghost');
    expect(clearBtn?.disabled).toBe(false);
    clearBtn?.click();
    await settle(element);
    root(element).querySelector<HTMLButtonElement>('dialog.dpk-confirm-dialog button[value="confirm"]')?.click();
    await settle(element);
    expect(element.api.actions.map((action) => action.type)).toEqual(['answer']);
  });
});
