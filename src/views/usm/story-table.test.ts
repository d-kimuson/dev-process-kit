// @vitest-environment jsdom
// happy-dom parses a template's lone `<tbody>` unlike a browser, and Lit then
// reports duplicate attribute bindings, so the flat table is checked here.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContextMenuGroup } from '../../core/context-menu/types';
import type { DpkViewUsm } from './element';

import { DpkTable, rowTarget } from '../../components/table';
import { buildCommonContextMenuGroup } from '../../core/context-menu/common-actions';
import { contextMenuMessages } from '../../core/context-menu/messages';
import { collectContextMenuGroups } from '../../core/context-menu/provider';
import { parseTargetRef } from '../../core/target';
import '../../index';
import { settleDetail, storyDetailOf } from './testing';

const base = {
  activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
  stories: [
    { id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1' },
    { id: 'u2', name: 'U2', activityId: 'a1', stepId: 's1' },
  ],
};

const mount = (hash: string): DpkViewUsm => {
  window.location.hash = hash;
  document.body.innerHTML = `
    <dpk-view-usm storage="memory">
      <script type="application/json">${JSON.stringify(base)}</script>
    </dpk-view-usm>`;
  return document.querySelector('dpk-view-usm') as DpkViewUsm;
};

const settle = async (el: DpkViewUsm): Promise<void> => {
  await el.api.ready;
  await el.updateComplete;
  await Promise.resolve();
  await el.updateComplete;
  await settleDetail(el);
};

const tableOf = (el: DpkViewUsm): DpkTable => {
  const table = el.shadowRoot!.querySelector('dpk-table');
  if (!(table instanceof DpkTable)) throw new Error('missing dpk-table');
  return table;
};

const rowOf = (table: DpkTable, id: string): HTMLElement => {
  const row = table.shadowRoot!.querySelector<HTMLElement>(`[data-row="${id}"]`);
  if (row === null) throw new Error(`missing row ${id}`);
  return row;
};

/** The groups a right-click on a row collects, innermost provider first, as the shell does. */
const rowMenuGroups = (el: DpkViewUsm, table: DpkTable, row: HTMLElement, id: string): readonly ContextMenuGroup[] =>
  collectContextMenuGroups([row, table, el], {
    clientX: 0,
    clientY: 0,
    target: parseTargetRef(rowTarget('usm-story-table', id)),
    origin: row,
  });

describe('usm story table', () => {
  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  it('lists every story in a flat table, and opens the story panel when a row is picked', async () => {
    const el = mount('#tab=list');
    await settle(el);
    const table = tableOf(el);
    await table.updateComplete;
    const rows = [...table.shadowRoot!.querySelectorAll<HTMLElement>('[data-row]')].map((row) => row.dataset['row']);
    expect(rows).toEqual(['u1', 'u2']);
    expect(storyDetailOf(el)).toBeNull();

    rowOf(table, 'u2').click();
    await settle(el);
    expect(el.api.navigation).toMatchObject({ tab: 'list', step: 's1', story: 'u2' });
    expect(storyDetailOf(el)).not.toBeNull();
    // the table only ever navigates: a row pick is never recorded as a draft action
    expect(el.api.actions).toHaveLength(0);
  });

  it('names the tab’s list without a second title over the table', async () => {
    const el = mount('#tab=list');
    await settle(el);
    const table = tableOf(el);
    await table.updateComplete;
    expect(table.shadowRoot!.querySelector('.heading')).toBeNull();
    expect(table.shadowRoot!.querySelector('.count')?.textContent).toContain('2');
  });

  it('opens the old table tab link as the list tab', async () => {
    const el = mount('#tab=table');
    await settle(el);
    expect(el.navigation).toMatchObject({ tab: 'list' });
    expect(el.shadowRoot!.querySelector('[data-testid="usm-table"]')).not.toBeNull();
  });

  it('offers a row the story card’s own items beside the kit’s review comment', async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const el = mount('#tab=list');
    await settle(el);
    const table = tableOf(el);
    await table.updateComplete;
    const groups = rowMenuGroups(el, table, rowOf(table, 'u2'), 'u2');
    expect(groups.flatMap((group) => group.entries).map((entry) => entry.id)).toEqual([
      'review-comment',
      'copy-story-id',
      'copy-story-id-title',
      'copy-story-info',
    ]);
    for (const entry of groups.flatMap((group) => group.entries)) {
      if (entry.kind === 'item' && entry.id.startsWith('copy-')) entry.run();
    }
    expect(writeText.mock.calls.map(([text]) => text)).toEqual([
      'STORY-2',
      'STORY-2 U2',
      expect.stringContaining('U2'),
    ]);
  });

  it('names the comment item the same on a card and on a row', async () => {
    const el = mount('#tab=list');
    await settle(el);
    const table = tableOf(el);
    await table.updateComplete;
    const messages = contextMenuMessages('en');
    // a card is not a comment target provider: the shell offers its own item for the story
    const common = buildCommonContextMenuGroup({
      host: el,
      state: el.derivation.state,
      target: { type: 'story', id: 'u2' },
      targetElement: null,
      resetViewElement: null,
      messages,
    });
    const cardLabel = common?.entries.find((entry) => entry.id === 'feedback')?.label;
    // a row is dpk-table's own comment target, so the table offers the item
    const rowLabel = rowMenuGroups(el, table, rowOf(table, 'u2'), 'u2')
      .flatMap((group) => group.entries)
      .find((entry) => entry.id === 'review-comment')?.label;
    expect(cardLabel).toBe(messages.feedback);
    expect(rowLabel).toBe(cardLabel);
  });
});
