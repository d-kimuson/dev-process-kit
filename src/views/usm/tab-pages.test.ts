import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DpkDiagram } from '../../components/diagram';
import type { DpkViewUsm } from './element';

import { highlightOf } from './critical-path';
import '../../index';
import { usmMessages } from './messages';
import { settleDetail, storyDetailOf } from './testing';

const m = usmMessages('en');

const raw = {
  features: ['estimates', 'assignees'],
  statuses: [
    { id: 'idea', name: 'Idea', tone: 'gray', icon: 'lightbulb' },
    { id: 'done', name: 'Done', tone: 'green', icon: 'check' },
  ],
  members: [
    { id: 'aoki', name: 'Aoki' },
    { id: 'mori', name: 'Mori', tone: 'green' },
  ],
  activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
  stories: [
    { id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1', assigneeId: 'aoki', statusId: 'done' },
    { id: 'u2', name: 'U2', activityId: 'a1', stepId: 's1', assigneeId: 'mori', blockedBy: ['u1'] },
    { id: 'u3', name: 'U3', activityId: 'a1', stepId: 's1' },
    { id: 'u4', name: 'U4', activityId: 'a1', stepId: 's1', assigneeId: 'aoki', blockedBy: ['u2'] },
  ],
};

const mount = (hash: string, base: unknown = raw): DpkViewUsm => {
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

/** A synthetic drop carrying the payload the drag controller reads (no DragEvent in the DOM sim). */
const dropOn = (target: Element, payload: string): void => {
  const drop = Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
    clientY: 0,
    dataTransfer: { getData: () => payload },
  });
  target.dispatchEvent(drop);
};

const diagramOf = (el: DpkViewUsm): DpkDiagram => {
  const diagram = el.shadowRoot!.querySelector('dpk-diagram');
  if (diagram === null) throw new Error('missing dpk-diagram');
  return diagram as DpkDiagram;
};

/** Lets the diagram collect a child attribute change and draw it again. */
/** Waits until the diagram has redrawn its edges with the emphasis its edge children carry. */
const drawnSettled = async (el: DpkViewUsm): Promise<void> => {
  const diagram = diagramOf(el);
  await vi.waitFor(() => {
    const asked = el.shadowRoot!.querySelectorAll('dpk-diagram-edge[emphasis]').length;
    expect(diagram.shadowRoot!.querySelectorAll('.d-edge.is-emphasized')).toHaveLength(asked);
  });
  await diagram.updateComplete;
};

const nodeState = (el: DpkViewUsm, storyId: string): string | null =>
  el.shadowRoot!.querySelector(`dpk-diagram-node[id="${storyId}"]`)?.getAttribute('data-state') ?? null;

describe('usm dependencies tab', () => {
  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  it('draws the stories in a relation with the kit diagram, one arrow per dependency', async () => {
    const el = mount('#tab=dependencies');
    await settle(el);
    const diagram = diagramOf(el);
    const nodes = [...diagram.querySelectorAll('dpk-diagram-node')].map((node) => node.getAttribute('id'));
    // u3 waits on nothing and holds nothing up: the heading counts it instead
    expect(nodes).toEqual(['u1', 'u2', 'u4']);
    const edges = [...diagram.querySelectorAll('dpk-diagram-edge')];
    expect(edges.map((edge) => edge.getAttribute('from')).sort((a, b) => (a ?? '').localeCompare(b ?? ''))).toEqual([
      'u1',
      'u2',
    ]);
    expect(edges.every((edge) => edge.getAttribute('end') === 'arrow')).toBe(true);
    expect(el.shadowRoot!.querySelector('.dep-unrelated')?.textContent).toContain('1');
  });

  it('opens the story detail when a box is picked, and focuses its lines', async () => {
    const el = mount('#tab=dependencies');
    await settle(el);
    expect(storyDetailOf(el)).toBeNull();
    (el.shadowRoot!.querySelector('dpk-diagram-node[id="u2"]') as HTMLElement).click();
    await settle(el);
    expect(el.api.navigation).toMatchObject({ tab: 'dependencies', story: 'u2' });
    expect(storyDetailOf(el)).not.toBeNull();
    // the diagram lights the picked story's lines and dims what is not connected
    await diagramOf(el).updateComplete;
    expect(nodeState(el, 'u2')).toBe('selected');
    expect(nodeState(el, 'u1')).toBeNull();
  });

  it('marks no critical path until the map’s own toggle is on, and drops the legend with it', async () => {
    const el = mount('#tab=dependencies');
    await settle(el);
    const critical = () =>
      [...el.shadowRoot!.querySelectorAll('dpk-diagram-node[data-critical="true"]')].map((node) =>
        node.getAttribute('id'),
      );
    expect(critical()).toEqual([]);
    expect(el.shadowRoot!.querySelector('.dep-legend')).toBeNull();
    expect(
      [...el.shadowRoot!.querySelectorAll<Element>('dpk-diagram-edge')].map((edge) => edge.getAttribute('tone')),
    ).toEqual(['neutral', 'neutral']);

    (el.shadowRoot!.querySelector('[data-highlight-toggle]') as HTMLElement).click();
    await settle(el);
    expect(highlightOf(el.api.navigation)).toBe('critical-path');
    expect(critical()).toEqual(['u2', 'u4']);
    expect(el.shadowRoot!.querySelector('.dep-legend')).not.toBeNull();
    expect(
      [...el.shadowRoot!.querySelectorAll<Element>('dpk-diagram-edge')].map((edge) => edge.getAttribute('tone')),
    ).toEqual(['neutral', 'accent']);
    // and the drawn line says so: accent, heavier than the plain one, arrow included
    await drawnSettled(el);
    const drawn = [...diagramOf(el).shadowRoot!.querySelectorAll('.d-edge')];
    const strong = drawn.filter((group) => group.classList.contains('is-emphasized'));
    expect(strong).toHaveLength(1);
    expect(strong[0]?.classList.contains('tone-accent')).toBe(true);
    const plain = drawn.find((group) => !group.classList.contains('is-emphasized'));
    const widthOf = (group: Element | undefined): string =>
      getComputedStyle(group!.querySelector('.d-edge-path')!).strokeWidth;
    const glyphOf = (group: Element | undefined): string =>
      getComputedStyle(group!.querySelector('.d-edge-end')!).strokeWidth;
    expect(widthOf(strong[0])).toBe('2.4');
    expect(widthOf(plain)).toBe('1.5');
    expect(glyphOf(strong[0])).toBe('1.6px');
    expect(glyphOf(plain)).not.toBe('1.6px');

    (el.shadowRoot!.querySelector('[data-highlight-toggle]') as HTMLElement).click();
    await settle(el);
    expect(highlightOf(el.api.navigation)).toBeNull();
    expect(critical()).toEqual([]);
    await drawnSettled(el);
    expect(diagramOf(el).shadowRoot!.querySelectorAll('.d-edge.is-emphasized')).toHaveLength(0);
  });

  it('says so when no story has a dependency', async () => {
    const el = mount('#tab=dependencies', {
      ...raw,
      stories: raw.stories.map(({ blockedBy: _blockedBy, ...story }) => story),
    });
    await settle(el);
    const section = el.shadowRoot!.querySelector('[data-testid="usm-dependencies"]')!;
    expect(section.querySelector('dpk-diagram')).toBeNull();
    expect(section.textContent).toContain(m.dependenciesEmptyTitle);
    expect(section.textContent).toContain(m.dependenciesEmptyBody);
  });
});

describe('usm tasks tab', () => {
  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  const cellsOf = (el: DpkViewUsm) =>
    [...el.shadowRoot!.querySelectorAll<HTMLElement>('.tasks-cell')].map((cell) => ({
      member: cell.dataset['member'],
      status: cell.dataset['status'],
      cards: [...cell.querySelectorAll('[data-story]')].map((card) => card.getAttribute('data-story')),
    }));

  it('is a swimlane matrix: members down the side, statuses across, cards in the cell of both', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    const section = el.shadowRoot!.querySelector('[data-testid="usm-tasks"]')!;
    expect([...section.querySelectorAll('.tasks-row-head')].map((head) => head.getAttribute('data-member'))).toEqual([
      'aoki',
      'mori',
      '',
    ]);
    expect([...section.querySelectorAll('.tasks-col-head')].map((head) => head.getAttribute('data-status'))).toEqual([
      'idea',
      'done',
    ]);
    const cells = cellsOf(el);
    const cardsIn = (member: string, status: string) =>
      cells.find((cell) => cell.member === member && cell.status === status)?.cards;
    expect(cardsIn('aoki', 'done')).toEqual(['u1']);
    expect(cardsIn('aoki', 'idea')).toEqual(['u4']);
    expect(cardsIn('mori', 'idea')).toEqual(['u2']);
    expect(cardsIn('', 'idea')).toEqual(['u3']);
    expect(cardsIn('mori', 'done')).toEqual([]);
    // the unassigned row is named as such, and both heads count
    expect(section.querySelector('.tasks-row-head[data-member=""] .tasks-head-name')?.textContent).toBe(m.unassigned);
    expect(
      [...section.querySelectorAll('.tasks-col-head .tasks-head-count')].map((count) => count.textContent),
    ).toEqual(['3', '1']);
    expect(
      [...section.querySelectorAll('.tasks-row-head .tasks-head-count')].map((count) => count.textContent),
    ).toEqual(['2', '1', '1']);
  });

  it('changes the assignee when a card is dropped on another member’s cell, as a change that can be undone', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    dropOn(el.shadowRoot!.querySelector('[data-testid="tasks-cell-mori-done"]')!, 'story:u1');
    await settle(el);
    expect(el.api.actions.at(-1)).toMatchObject({
      type: 'SET_STORY_ASSIGNEE',
      target: { type: 'story', id: 'u1' },
      payload: { memberId: 'mori' },
    });
    expect(el.api.state.stories.find((story) => story.id === 'u1')).toMatchObject({
      assigneeId: 'mori',
      statusId: 'done',
    });

    el.controller.undo();
    await settle(el);
    expect(el.api.state.stories.find((story) => story.id === 'u1')?.assigneeId).toBe('aoki');
  });

  it('changes the status when a card is dropped on another status’s cell', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    dropOn(el.shadowRoot!.querySelector('[data-testid="tasks-cell-aoki-done"]')!, 'story:u4');
    await settle(el);
    expect(el.api.actions.map((action) => action.type)).toEqual(['SET_STORY_STATUS']);
    expect(el.api.state.stories.find((story) => story.id === 'u4')).toMatchObject({
      assigneeId: 'aoki',
      statusId: 'done',
    });
  });

  it('changes both when the cell is another member and another status', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    dropOn(el.shadowRoot!.querySelector('[data-testid="tasks-cell-mori-done"]')!, 'story:u4');
    await settle(el);
    expect(el.api.actions.map((action) => action.type)).toEqual(['SET_STORY_ASSIGNEE', 'SET_STORY_STATUS']);
    expect(el.api.state.stories.find((story) => story.id === 'u4')).toMatchObject({
      assigneeId: 'mori',
      statusId: 'done',
    });
    el.controller.undo();
    el.controller.undo();
    await settle(el);
    expect(el.api.state.stories.find((story) => story.id === 'u4')).toMatchObject({
      assigneeId: 'aoki',
      statusId: 'idea',
    });
  });

  it('records nothing when a card is dropped on the cell it already stands in', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    dropOn(el.shadowRoot!.querySelector('[data-testid="tasks-cell-aoki-done"]')!, 'story:u1');
    await settle(el);
    expect(el.api.actions).toHaveLength(0);
  });

  it('opens the story detail when a card is picked', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    (el.shadowRoot!.querySelector('[data-testid="tasks-cell-aoki-done"] [data-story="u1"]') as HTMLElement).click();
    await settle(el);
    expect(el.api.navigation).toMatchObject({ tab: 'tasks', story: 'u1' });
    expect(storyDetailOf(el)).not.toBeNull();
  });

  it('is not there while the assignees feature is off', async () => {
    const el = mount('#tab=tasks', { ...raw, features: ['estimates'] });
    await settle(el);
    expect(el.api.navigation).not.toHaveProperty('tab', 'tasks');
    expect(el.shadowRoot!.querySelector('[data-testid="usm-tasks"]')).toBeNull();
  });
});
