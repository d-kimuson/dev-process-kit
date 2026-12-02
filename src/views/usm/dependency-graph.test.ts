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

const stories = [
  { id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1', statusId: 'done' },
  { id: 'u2', name: 'U2', activityId: 'a1', stepId: 's1', statusId: 'idea' },
  { id: 'u3', name: 'U3', activityId: 'a1', stepId: 's1', statusId: 'idea', blockedBy: ['u2'] },
  { id: 'u4', name: 'U4', activityId: 'a1', stepId: 's1', statusId: 'idea', blockedBy: ['u1', 'u3'] },
];

const state = parseUsmBase({ ...base, stories });

describe('usm dependency graph', () => {
  it('draws every story as a node and every blocking relation as an arrow', () => {
    const graph = presentDependencyGraph(state);
    expect(graph.nodes.map((node) => node.id)).toEqual(['u1', 'u2', 'u3', 'u4']);
    expect(graph.edges.map(({ from, to }) => `${from}->${to}`)).toEqual(['u2->u3', 'u1->u4', 'u3->u4']);
    expect(graph.dependencies).toBe(3);
    // every arrow is a routed line, not a bare pair of ends
    expect(graph.edges.every((edge) => edge.points.length >= 2)).toBe(true);
  });

  it('boxes the stories inside the world it reports, each with its key and place', () => {
    const graph = presentDependencyGraph(state);
    for (const node of graph.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.x + node.width).toBeLessThanOrEqual(graph.width);
      expect(node.y + node.height).toBeLessThanOrEqual(graph.height);
    }
    expect(graph.nodes[0]).toMatchObject({ key: 'STORY-1', name: 'U1', place: 'A1 › S1' });
  });

  it('dims the finished stories and marks the critical path', () => {
    const graph = presentDependencyGraph(state);
    expect(graph.nodes.filter((node) => node.finished).map((node) => node.id)).toEqual(['u1']);
    // the longest chain left runs u2 → u3 → u4; u1 is finished, so it is on none
    expect(
      graph.nodes
        .filter((node) => node.critical)
        .map((node) => node.id)
        .sort(),
    ).toEqual(['u2', 'u3', 'u4']);
    expect(graph.edges.filter((edge) => edge.critical).map(({ from, to }) => `${from}->${to}`)).toEqual([
      'u2->u3',
      'u3->u4',
    ]);
  });

  it('leaves out the stories in no relation, only counting them', () => {
    const graph = presentDependencyGraph(
      parseUsmBase({
        ...base,
        stories: [...stories, { id: 'u5', name: 'U5', activityId: 'a1', stepId: 's1', statusId: 'idea' }],
      }),
    );
    expect(graph.nodes.map((node) => node.id)).toEqual(['u1', 'u2', 'u3', 'u4']);
    expect(graph.unrelated).toBe(1);
  });

  it('reports no dependencies for a map whose stories wait on nothing', () => {
    const flat = parseUsmBase({
      ...base,
      stories: [{ id: 'u1', name: 'U1', activityId: 'a1', stepId: 's1' }],
    });
    const graph = presentDependencyGraph(flat);
    expect(graph.dependencies).toBe(0);
    expect(graph.edges).toEqual([]);
    expect(graph.nodes).toEqual([]);
    expect(graph.unrelated).toBe(1);
  });
});
