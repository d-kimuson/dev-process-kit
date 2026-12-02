import { beforeEach, describe, expect, it } from 'vitest';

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

    (el.shadowRoot!.querySelector('[data-highlight-toggle]') as HTMLElement).click();
    await settle(el);
    expect(highlightOf(el.api.navigation)).toBeNull();
    expect(critical()).toEqual([]);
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

  it('gives each member a column, in member order, and the unassigned stories the last one', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    const section = el.shadowRoot!.querySelector('[data-testid="usm-tasks"]')!;
    expect([...section.querySelectorAll('[data-column]')].map((lane) => lane.getAttribute('data-column'))).toEqual([
      'aoki',
      'mori',
      '',
    ]);
    const cardsIn = (column: string) =>
      [...section.querySelectorAll(`[data-testid="tasks-column-${column}"] [data-story]`)].map((card) =>
        card.getAttribute('data-story'),
      );
    expect(cardsIn('aoki')).toEqual(['u1', 'u4']);
    expect(cardsIn('mori')).toEqual(['u2']);
    expect(cardsIn('')).toEqual(['u3']);
    expect(section.querySelector('[data-column=""] .tasks-lane-name')?.textContent).toBe(m.unassigned);
  });

  it('moves a card to another member as a change of the draft, which can be undone', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    const lane = el.shadowRoot!.querySelector('[data-testid="usm-tasks"] [data-column="mori"]')!;
    dropOn(lane, 'story:u1');
    await settle(el);
    expect(el.api.actions.at(-1)).toMatchObject({
      type: 'SET_STORY_ASSIGNEE',
      target: { type: 'story', id: 'u1' },
      payload: { memberId: 'mori' },
    });
    expect(el.api.state.stories.find((story) => story.id === 'u1')?.assigneeId).toBe('mori');
    const cardsIn = (column: string) =>
      [...el.shadowRoot!.querySelectorAll(`[data-testid="tasks-column-${column}"] [data-story]`)].map((card) =>
        card.getAttribute('data-story'),
      );
    expect(cardsIn('mori')).toEqual(['u1', 'u2']);
    expect(cardsIn('aoki')).toEqual(['u4']);

    el.controller.undo();
    await settle(el);
    expect(cardsIn('aoki')).toEqual(['u1', 'u4']);
    expect(cardsIn('mori')).toEqual(['u2']);
  });

  it('moves a card to the unassigned column as no member at all', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    dropOn(el.shadowRoot!.querySelector('[data-testid="usm-tasks"] [data-column=""]')!, 'story:u2');
    await settle(el);
    expect(el.api.actions.at(-1)).toMatchObject({
      type: 'SET_STORY_ASSIGNEE',
      payload: { memberId: null },
    });
    expect(el.api.state.stories.find((story) => story.id === 'u2')?.assigneeId).toBeUndefined();
  });

  it('opens the story detail when a card is picked', async () => {
    const el = mount('#tab=tasks');
    await settle(el);
    (el.shadowRoot!.querySelector('[data-testid="tasks-column-aoki"] [data-story="u1"]') as HTMLElement).click();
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
