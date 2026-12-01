import { afterEach, describe, expect, it } from 'vitest';

import { defineTagFilter, type DpkTagFilter } from './index';

defineTagFilter();

const mount = async (data?: string): Promise<DpkTagFilter> => {
  const filter = document.createElement('dpk-tag-filter') as DpkTagFilter;
  filter.innerHTML = `<script type="application/json">${
    data ?? '{ "tags": [{ "tag": "BC:auth", "count": 2 }, "BC:order", "changed"] }'
  }</script>`;
  document.body.append(filter);
  for (let index = 0; index < 3; index++) await filter.updateComplete;
  return filter;
};

const chip = (filter: DpkTagFilter, tag: string): HTMLButtonElement | null =>
  filter.shadowRoot?.querySelector<HTMLButtonElement>(`[data-tag="${tag}"]`) ?? null;

const matchTrigger = (filter: DpkTagFilter): HTMLButtonElement | null =>
  filter.shadowRoot?.querySelector<HTMLButtonElement>('.diagram-match') ?? null;

/** Opens the match select and picks `mode`, the way a reader does (trigger, then option). */
const pickMatch = async (filter: DpkTagFilter, mode: 'all' | 'any'): Promise<void> => {
  matchTrigger(filter)?.click();
  await filter.updateComplete;
  filter.shadowRoot?.querySelector<HTMLElement>(`.dpk-rich-select-option[data-value="${mode}"]`)?.click();
  await filter.updateComplete;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('dpk-tag-filter', () => {
  it('offers the tags from its JSON child, with counts where given', async () => {
    const filter = await mount();
    expect(chip(filter, 'BC:auth')?.textContent?.replace(/\s+/g, '')).toBe('BC:auth2');
    expect(chip(filter, 'BC:order')?.querySelector('.dpk-tag-count')).toBeNull();
  });

  it('adds up the picked tags by default and widens to OR from the match select', async () => {
    const filter = await mount();
    const changes: unknown[] = [];
    filter.addEventListener('dpk-tag-filter-change', (event) => changes.push((event as CustomEvent).detail));
    expect(filter.match).toBe('all');
    chip(filter, 'BC:auth')?.click();
    chip(filter, 'BC:order')?.click();
    expect(filter.active).toEqual(['BC:auth', 'BC:order']);

    await pickMatch(filter, 'any');
    expect(filter.match).toBe('any');
    chip(filter, 'changed')?.click();
    expect(filter.active).toEqual(['BC:auth', 'BC:order', 'changed']);
    expect(changes.at(-1)).toEqual({ active: ['BC:auth', 'BC:order', 'changed'], match: 'any' });

    await pickMatch(filter, 'all');
    expect(filter.active).toEqual(['BC:auth', 'BC:order', 'changed']);
    expect(changes.at(-1)).toEqual({ active: ['BC:auth', 'BC:order', 'changed'], match: 'all' });
  });

  it('names the current mode on the match select, and reads the pick back', async () => {
    const filter = await mount();
    const trigger = matchTrigger(filter);
    expect(trigger?.textContent?.trim()).toBe('AND');
    expect(trigger?.getAttribute('aria-label')).toBe('Tag matching: AND');
    await pickMatch(filter, 'any');
    expect(matchTrigger(filter)?.textContent?.trim()).toBe('OR');
    expect(matchTrigger(filter)?.getAttribute('aria-label')).toBe('Tag matching: OR');
  });

  it('offers no match select while one tag leaves nothing to choose between', async () => {
    const filter = await mount('["only"]');
    expect(matchTrigger(filter)).toBeNull();
    expect(chip(filter, 'only')).not.toBeNull();
  });

  it('keeps a third, older match mode out of it: anything unknown reads as AND', async () => {
    const filter = await mount('{ "tags": ["a", "b"], "match": "single" }');
    expect(filter.match).toBe('all');
    filter.match = 'single' as never;
    expect(filter.match).toBe('all');
    filter.match = 'any';
    expect(filter.match).toBe('any');
  });

  it('reads an older third match mode out of the attribute as AND, and reflects the mode back', async () => {
    const filter = document.createElement('dpk-tag-filter') as DpkTagFilter;
    filter.setAttribute('match', 'single');
    filter.innerHTML = '<script type="application/json">["a", "b"]</script>';
    document.body.append(filter);
    for (let index = 0; index < 3; index++) await filter.updateComplete;
    expect(filter.match).toBe('all');
    filter.match = 'any';
    await filter.updateComplete;
    expect(filter.getAttribute('match')).toBe('any');
  });

  it('answers whether an item passes', async () => {
    const filter = await mount();
    expect(filter.passes([])).toBe(true);
    chip(filter, 'BC:auth')?.click();
    expect(filter.passes(['BC:auth', 'changed'])).toBe(true);
    expect(filter.passes(['BC:order'])).toBe(false);
  });

  it('renders nothing when there are no tags to filter by', async () => {
    const filter = document.createElement('dpk-tag-filter') as DpkTagFilter;
    document.body.append(filter);
    for (let index = 0; index < 3; index++) await filter.updateComplete;
    expect(filter.shadowRoot?.querySelector('.diagram-match')).toBeNull();
    expect(filter.shadowRoot?.querySelector('.diagram-tags')).toBeNull();
    expect(filter.shadowRoot?.textContent?.trim()).toBe('');
  });

  it('renders BC: chips ahead of plain tags regardless of authored order', async () => {
    const filter = await mount('["changed", "BC:order", "added"]');
    const order = [...(filter.shadowRoot?.querySelectorAll<HTMLButtonElement>('.dpk-tag') ?? [])].map(
      (button) => button.dataset['tag'],
    );
    expect(order).toEqual(['BC:order', 'changed', 'added']);
  });
});
