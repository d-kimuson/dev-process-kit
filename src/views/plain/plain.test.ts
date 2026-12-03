// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DpkViewPlain } from './element';

import { panelMessages } from '../../components/comment-panel/messages';
import { shownCommentPanelOf } from '../../core/layouts/review/element.testing';
import { coreMessages } from '../../core/messages';
import '../../index';
import { plainDefinitionFor, plainHasTarget } from './definition';
import { plainMessages } from './messages';
import { parsePlainBase } from './model';
import { describePlainAction, plainCommentTargets, plainTargetLabel } from './present';

const m = plainMessages('en');

const base = {
  title: '注文フローの設計メモ',
  sections: [
    { id: 'background', title: '背景' },
    { id: 'decision', title: '決めたこと' },
  ],
};

const diagram = `
  <dpk-board-state-diagram id="order-states" slot="main">
    <script type="application/json">
      { "states": [{ "id": "a", "name": "A" }, { "id": "b", "name": "B" }],
        "transitions": [{ "id": "go", "from": "a", "to": "b", "title": "進む" }] }
    </script>
  </dpk-board-state-diagram>`;

const mount = (data: unknown = base, content = diagram, lang = ''): DpkViewPlain => {
  window.location.hash = '';
  document.body.innerHTML = `
    <dpk-view-plain storage="memory"${lang === '' ? '' : ` lang="${lang}"`}>
      <script type="application/json">${JSON.stringify(data)}</script>
      <section slot="main"><h2>背景</h2><button data-dpk-comment="section:background">コメント</button></section>
      ${content}
    </dpk-view-plain>`;
  const element = document.querySelector('dpk-view-plain');
  if (!(element instanceof HTMLElement)) throw new Error('element did not upgrade');
  return element as DpkViewPlain;
};

const settle = async (element: DpkViewPlain): Promise<void> => {
  await element.api.ready;
  for (let i = 0; i < 3; i += 1) {
    await element.updateComplete;
    await Promise.resolve();
  }
};

afterEach(() => {
  document.body.replaceChildren();
  window.location.hash = '';
  vi.restoreAllMocks();
});

describe('plain base data', () => {
  it('defaults to an untitled page without sections and rejects bad shapes', () => {
    expect(parsePlainBase({})).toEqual({ title: '', sections: [] });
    expect(parsePlainBase(base).sections.map((section) => section.id)).toEqual(['background', 'decision']);
    expect(() =>
      parsePlainBase({
        sections: [
          { id: 'a', title: 'A' },
          { id: 'a', title: 'B' },
        ],
      }),
    ).toThrow(/duplicate section id/);
    expect(() => parsePlainBase({ sections: [{ id: 'a.b', title: 'A' }] })).toThrow();
    expect(() => parsePlainBase({ title: 'x', typo: 1 })).toThrow();
  });
});

describe('plain definition', () => {
  const state = parsePlainBase(base);
  const definition = plainDefinitionFor('en');

  it('offers the declared sections as comment targets', () => {
    expect(plainCommentTargets(m, state).map((option) => option.value)).toEqual([
      'section:background',
      'section:decision',
    ]);
    expect(plainHasTarget(state, { type: 'section', id: 'decision' })).toBe(true);
    expect(plainHasTarget(state, { type: 'section', id: 'gone' })).toBe(false);
    expect(plainHasTarget(state, { type: 'page', id: 'plain' })).toBe(true);
  });

  it('labels targets and never throws on a missing one', () => {
    expect(plainTargetLabel(m, state, { type: 'section', id: 'background' })).toBe('背景');
    expect(plainTargetLabel(m, state, { type: 'section', id: 'gone' })).toBe('gone');
    expect(plainTargetLabel(m, state, { type: 'page', id: 'plain' })).toBe('Whole page');
    const comment = {
      id: 'c',
      type: 'comment',
      target: { type: 'section', id: 'decision' },
      payload: { body: 'x' },
      createdAt: '2026-01-01T00:00:00Z',
    };
    expect(describePlainAction(m, comment, state).targetLabel).toBe('決めたこと');
  });

  it('has no actions of its own and titles itself', () => {
    expect(definition.actions).toEqual({});
    expect(definition.title(state)).toBe('注文フローの設計メモ');
    expect(definition.title(parsePlainBase({}))).toBe('Plain');
  });

  it('is not addable: an empty board would have no author markup to render', () => {
    expect(definition.addable).toBe(false);
  });
});

describe('<dpk-view-plain>', () => {
  it('renders the page chrome and slots the author content into main', async () => {
    const element = mount();
    await settle(element);
    const root = element.shadowRoot;
    expect(root?.querySelector('.dpk-title-bar h1')?.textContent).toBe('注文フローの設計メモ');
    expect(root?.querySelector('.dpk-banner')).toBeNull();
    expect(root?.querySelector('slot[name="main"]')).not.toBeNull();
    expect(root?.querySelector('.dpk-floating-menu .dpk-review-toggles')).not.toBeNull();
    element.notesOpen = true;
    await settle(element);
    expect((await shownCommentPanelOf(element)).querySelector('.composer')).not.toBeNull();
  });

  it('accepts page, section and diagram-element comments into one draft', async () => {
    const element = mount();
    await settle(element);
    expect(element.api.comment({ type: 'page', id: 'plain' }, '全体').ok).toBe(true);
    expect(element.api.comment('section:decision', 'セクション').ok).toBe(true);
    expect(element.api.comment('element:order-states/node/a', '状態 A').ok).toBe(true);
    expect(element.api.comments).toHaveLength(3);
    expect(element.api.stale).toEqual([]);
    expect(element.api.exportBrief()).toContain('element:order-states/node/a');
  });

  it('opens the review rail from data-dpk-comment on author markup', async () => {
    const element = mount();
    await settle(element);
    expect(element.notesOpen).toBe(false);
    element.querySelector<HTMLButtonElement>('[data-dpk-comment]')?.click();
    await settle(element);
    expect(element.notesOpen).toBe(true);
  });

  it('drops a comment on a section the base no longer has', async () => {
    const element = mount();
    await settle(element);
    element.api.comment('section:decision', '残る');
    element.controller.setBase(parsePlainBase({ title: 'x', sections: [] }));
    expect(element.api.stale).toEqual([]);
    expect(element.api.comments).toEqual([]);
  });

  it('renders a page-targeted comment label in the page language, and in English without one', async () => {
    const english = mount();
    await settle(english);
    english.api.comment({ type: 'page', id: 'plain' }, 'x');
    await settle(english);
    english.notesOpen = true;
    const englishPanel = await shownCommentPanelOf(english);
    expect(englishPanel.querySelector('.item-target')?.textContent).toBe(m.wholePage);

    const japanese = mount(base, diagram, 'ja');
    await settle(japanese);
    expect(japanese.locale).toBe('ja');
    japanese.api.comment({ type: 'page', id: 'plain' }, 'x');
    await settle(japanese);
    japanese.notesOpen = true;
    const japanesePanel = await shownCommentPanelOf(japanese);
    expect(japanesePanel.querySelector('.item-target')?.textContent).toBe(plainMessages('ja').wholePage);
  });

  it('leaves a page comment as a label, since there is nowhere to move to', async () => {
    const element = mount();
    await settle(element);
    document.querySelector<HTMLElement>('[data-dpk-comment="section:background"]')?.click();
    await settle(element);
    element.notesOpen = true;
    const panel = await shownCommentPanelOf(element);
    element.api.comment({ type: 'page', id: 'plain' }, 'whole page');
    await settle(element);
    const labels = [...panel.querySelectorAll('.item-target')];
    expect(labels.length).toBeGreaterThan(0);
    expect(panel.querySelector('.item-target--link')).toBeNull();
  });

  it('asks before clearing review comments, and clears only once the reader agrees', async () => {
    const element = mount(base, diagram, 'en');
    await settle(element);
    element.api.comment('section:decision', '残る');
    element.notesOpen = true;
    await settle(element);
    const panel = await shownCommentPanelOf(element);
    const clickClear = async (): Promise<HTMLDialogElement | null> => {
      [...panel.querySelectorAll('button')]
        .find((button) => button.textContent?.trim() === panelMessages('en').clearComments)
        ?.click();
      await settle(element);
      return element.renderRoot.querySelector<HTMLDialogElement>('dialog.dpk-confirm-dialog');
    };

    const cancelled = await clickClear();
    expect(cancelled?.textContent).toContain(coreMessages('en').clearCommentsBody);
    cancelled?.querySelector<HTMLButtonElement>('button[value="cancel"]')?.click();
    await settle(element);
    expect(element.api.actions).toHaveLength(1);

    (await clickClear())?.querySelector<HTMLButtonElement>('button[value="confirm"]')?.click();
    await settle(element);
    expect(element.api.actions).toEqual([]);
  });
});
