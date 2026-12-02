import { describe, expect, it } from 'vitest';

import type { PlacedNode } from '../../lib/layout/layered';

import { layoutMindMap } from './layout';
import { mindMapMessages } from './messages';
import { parseMindMapData, type MindMapData } from './model';
import { branchClass, countBelow, presentCanvas, presentDetail, type MindMapSource } from './present';

const m = mindMapMessages('en');

const data = (): MindMapData =>
  parseMindMapData({
    root: {
      id: 'root',
      label: 'Product',
      description: 'The map',
      children: [
        {
          id: 'a',
          label: 'Discovery',
          tags: ['research'],
          children: [{ id: 'a1', label: 'Interviews' }],
        },
      ],
    },
  });

const placed = (id: string): PlacedNode => ({
  id,
  x: id === 'root' ? 0 : id === 'a' ? 300 : 600,
  y: id === 'a1' ? 60 : 0,
  width: 140,
  height: 32,
  layer: 0,
  order: 0,
});

const source = (overrides: Partial<MindMapSource> = {}): MindMapSource => {
  const items = data();
  const layout = layoutMindMap(items, { padding: 0 });
  return {
    data: items,
    visible: items,
    collapsed: new Set<string>(),
    adding: null,
    selection: null,
    routeOf: (id) => layout.routes.find((route) => route.id === id)?.points ?? [],
    placed,
    nodeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
    edgeState: () => ({ selected: false, related: false, dimmed: false, depth: null }),
    isDragging: () => false,
    commentRef: (kind, id) => `element:/mind/${kind}/${id}`,
    questionsOf: (item) => item.questions ?? null,
    m,
    ...overrides,
  };
};

describe('mind-map presentation', () => {
  it('gives each branch its accent, and the root its own', () => {
    const items = data();
    expect(branchClass(items.nodes[0])).toBe('branch-root');
    expect(branchClass({ ...items.nodes[1]!, branch: 7 })).toBe('branch-2');
    expect(branchClass(undefined)).toBe('branch-root');
  });

  it('counts the topics a fold hides', () => {
    expect(countBelow(data(), 'root')).toBe(2);
    expect(countBelow(data(), 'a')).toBe(1);
    expect(countBelow(data(), 'a1')).toBe(0);
  });

  it('marks the selected topic and its branches', () => {
    const view = presentCanvas(
      source({
        selection: { kind: 'node', id: 'root' },
        nodeState: (id) => ({ selected: id === 'root', related: false, dimmed: id !== 'root', depth: null }),
      }),
    );
    expect(view.topics[0]?.className).toContain('is-selected');
    expect(view.topics[1]?.className).toContain('is-dimmed');
    expect(view.branches[0]?.className).toContain('mind-branch');
    expect(view.branches[0]?.d.startsWith('M')).toBe(true);
  });

  it('offers a fold toggle only on a topic with children, and counts what it hides', () => {
    const closed = presentCanvas(source({ collapsed: new Set(['a']) }));
    expect(closed.topics[0]?.toggle).toBeNull();
    expect(closed.topics[1]?.toggle?.folded).toBe(true);
    expect(closed.topics[1]?.toggle?.count).toBe('1');
    expect(closed.topics[1]?.toggle?.label).toBe(m.toggleOpen('Discovery', 1));
    expect(closed.topics[1]?.className).toContain('is-folded');
    expect(closed.topics[2]?.toggle).toBeNull();
    const open = presentCanvas(source());
    expect(open.topics[1]?.toggle?.label).toBe(m.toggleClose('Discovery'));
  });

  it('opens the add row under the selected topic, on the side the topic grows', () => {
    const view = presentCanvas(source({ selection: { kind: 'node', id: 'root' } }));
    expect(view.actions).toEqual({
      id: 'root',
      left: 0,
      top: 40,
      add: { kind: 'button', label: m.addSubtopicButton },
    });
    const typing = presentCanvas(
      source({ selection: { kind: 'node', id: 'root' }, adding: { parent: 'root', label: 'Hi', failed: true } }),
    );
    expect(typing.actions?.add).toMatchObject({ kind: 'input', value: 'Hi', failed: true });
    const leftwards = presentCanvas(
      source({
        selection: { kind: 'node', id: 'root' },
        data: { ...data(), nodes: [{ ...data().nodes[0]!, side: 'left' }, ...data().nodes.slice(1)] },
      }),
    );
    expect(leftwards.actions?.left).toBe(-80);
    expect(presentCanvas(source()).actions).toBeNull();
  });

  it('describes a topic with its parent, description and tags', () => {
    const items = data();
    expect(presentDetail(items, { kind: 'node', id: 'a' }, m)).toEqual({
      kind: m.topics,
      name: 'Discovery',
      fields: [
        { label: m.detailParent, value: 'Product' },
        { label: m.detailDescription, value: null },
        { label: m.detailTags, value: 'research' },
      ],
    });
    expect(presentDetail(items, { kind: 'edge', id: 'x' }, m)).toBeNull();
  });
});
