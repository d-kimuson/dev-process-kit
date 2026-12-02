// @vitest-environment jsdom
// happy-dom parses a template's lone `<tbody>` unlike a browser, and Lit then
// reports duplicate attribute bindings, so the flat table is checked here.
import { beforeEach, describe, expect, it } from 'vitest';

import type { DpkViewUsm } from './element';

import { DpkTable } from '../../components/table';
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
});
