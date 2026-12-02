import { describe, expect, it } from 'vitest';

import { presentDependencyGraph } from './dependency-graph';
import { parseUsmBase } from './model';

const base = {
  statuses: [
    { id: 'idea', name: 'Idea', tone: 'gray', icon: 'lightbulb' },
    { id: 'done', name: 'Done', tone: 'green', icon: 'check' },
  ],
  activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
};

const state = parseUsmBase({
  ...base,
  stories: [
    { id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1', statusId: 'done' },
    { id: 'u2', name: 'U2', activityId: 'a1', stepId: 's1', statusId: 'idea' },
    { id: 'u3', name: 'U3', activityId: 'a1', stepId: 's1', statusId: 'idea', blockedBy: ['u2'] },
    { id: 'u4', name: 'U4', activityId: 'a1', stepId: 's1', statusId: 'idea', blockedBy: ['u1', 'u3'] },
    { id: 'u5', name: 'U5', activityId: 'a1', stepId: 's1', statusId: 'idea' },
  ],
});

describe('usm dependency graph', () => {
  it('draws every story in a relation as a node and every blocking relation as an arrow', () => {
    const graph = presentDependencyGraph(state, { critical: false });
    // u5 waits on nothing and holds nothing up: it is counted, not drawn
    expect(graph.nodes.map((node) => node.id)).toEqual(['u1', 'u2', 'u3', 'u4']);
    expect(graph.edges.map(({ from, to }) => `${from}->${to}`)).toEqual(['u2->u3', 'u1->u4', 'u3->u4']);
    expect(graph.dependencies).toBe(3);
    expect(graph.unrelated).toBe(1);
  });

  it('says what a box’s face shows: its key, name, place and status', () => {
    const graph = presentDependencyGraph(state, { critical: false });
    expect(graph.nodes[0]).toMatchObject({
      key: 'STORY-1',
      name: 'U1',
      place: 'A1 › S1',
      status: { id: 'done', name: 'Done', tone: 'green' },
    });
  });

  it('dims the finished stories', () => {
    const graph = presentDependencyGraph(state, { critical: false });
    expect(graph.nodes.filter((node) => node.finished).map((node) => node.id)).toEqual(['u1']);
  });

  it('marks the critical path only while the map highlights it', () => {
    const off = presentDependencyGraph(state, { critical: false });
    expect(off.nodes.some((node) => node.critical)).toBe(false);
    expect(off.edges.some((edge) => edge.critical)).toBe(false);

    // the longest chain left runs u2 → u3 → u4; u1 is finished, so it is on none
    const on = presentDependencyGraph(state, { critical: true });
    expect(
      on.nodes
        .filter((node) => node.critical)
        .map((node) => node.id)
        .sort(),
    ).toEqual(['u2', 'u3', 'u4']);
    expect(on.edges.filter((edge) => edge.critical).map(({ from, to }) => `${from}->${to}`)).toEqual([
      'u2->u3',
      'u3->u4',
    ]);
  });

  it('reports no dependencies for a map whose stories wait on nothing', () => {
    const flat = parseUsmBase({
      ...base,
      stories: [
        { id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1' },
        { id: 'u2', name: 'U2', activityId: 'a1', stepId: 's1' },
      ],
    });
    const graph = presentDependencyGraph(flat, { critical: false });
    expect(graph.dependencies).toBe(0);
    expect(graph.edges).toEqual([]);
    expect(graph.nodes).toEqual([]);
    expect(graph.unrelated).toBe(2);
  });
});
