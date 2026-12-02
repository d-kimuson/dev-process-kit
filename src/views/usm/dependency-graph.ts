import { layeredLayout, type LayoutPoint } from '../../lib/layout/layered';
import { criticalPathOf } from './critical-path';
import { isFinished } from './dependencies';
import { findStep, stepRefOf, type UserStory, type UsmState } from './model';
import { statusViewOf, statusViews, type StatusView } from './status-view';
import { storyKey } from './story-key';

/**
 * The box one story gets in the graph: wide enough for a story's name on one
 * line, tall enough for its key and place under it. Fixed, so the drawn figure
 * reads the same wherever the reader pans to and the layout needs no DOM.
 */
export const DEPENDENCY_NODE_SIZE = { width: 208, height: 58 } as const;

const PADDING = 40;
const NODE_SPACING = 22;
const LAYER_SPACING = 104;

/** One story in the graph, where the layout put it. */
export type DependencyNode = {
  readonly id: string;
  /** The story's key (`STORY-12`), the way people name it. */
  readonly key: string;
  readonly name: string;
  /** Where the story sits on the map: its activity and step. */
  readonly place: string;
  /** Its status as the map draws it, or `null` while it has none. */
  readonly status: StatusView | null;
  /** A finished story holds no one up: the graph dims it. */
  readonly finished: boolean;
  /** On the critical path: the chain that decides when the map is done. */
  readonly critical: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** One blocking relation: from the story that must come first to the one waiting on it. */
export type DependencyEdge = {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  /** Both ends are on the critical path, so this arrow is part of the chain. */
  readonly critical: boolean;
  /** The routed line in world pixels: the layout already kept it off the boxes. */
  readonly points: readonly LayoutPoint[];
};

export type DependencyGraph = {
  readonly nodes: readonly DependencyNode[];
  readonly edges: readonly DependencyEdge[];
  /** The world box the nodes and lines occupy. */
  readonly width: number;
  readonly height: number;
  /** How many blocking relations are drawn: `0` is what the empty state answers. */
  readonly dependencies: number;
  /** Stories that neither wait on nor hold up anything: left out of the figure, only counted. */
  readonly unrelated: number;
};

const placeOf = (state: UsmState, story: UserStory): string => {
  const found = findStep(state, stepRefOf(story.activityId, story.stepId));
  return found === undefined ? '' : `${found.activity.name} › ${found.step.name}`;
};

/**
 * The map's blocking relations as a left-to-right graph: one box per story, one
 * arrow from each blocker to the story waiting on it. Only the stories in some
 * relation are drawn: one that neither waits on nor holds up anything adds a
 * box with no line, and on a real map those boxes outnumber the rest, shrinking
 * the figure until the chains cannot be read. They are counted instead.
 *
 * The layout is the kit's own layered layout — the one `dpk-diagram` and the
 * boards place their boxes with — which also routes each line around the boxes.
 * What is the map's own is here: the critical path and the finished stories are
 * marked on the boxes and lines rather than drawn by a second pass.
 */
export const presentDependencyGraph = (state: UsmState): DependencyGraph => {
  const views = statusViews(state);
  const critical = criticalPathOf(state).ids;
  const edges = state.stories.flatMap((story) =>
    (story.blockedBy ?? []).map((blockerId) => ({
      id: `${blockerId}->${story.id}`,
      from: blockerId,
      to: story.id,
    })),
  );
  const related = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const stories = state.stories.filter((story) => related.has(story.id));
  // `layeredLayout` breaks cycles itself; the model already rejects them, so the
  // arrows keep the direction the stories were written in.
  const result = layeredLayout(
    stories.map((story) => ({
      id: story.id,
      width: DEPENDENCY_NODE_SIZE.width,
      height: DEPENDENCY_NODE_SIZE.height,
    })),
    edges,
    { nodeSpacing: NODE_SPACING, layerSpacing: LAYER_SPACING, padding: PADDING },
  );
  const placed = new Map(result.nodes.map((node) => [node.id, node] as const));
  const routed = new Map(result.routes.map((route) => [route.id, route.points] as const));
  const nodes = stories.flatMap((story): readonly DependencyNode[] => {
    const box = placed.get(story.id);
    if (box === undefined) return [];
    return [
      {
        id: story.id,
        key: storyKey(story),
        name: story.name,
        place: placeOf(state, story),
        status: statusViewOf(views, story) ?? null,
        finished: isFinished(state, story),
        critical: critical.has(story.id),
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
      },
    ];
  });
  return {
    nodes,
    edges: edges.map((edge) => ({
      ...edge,
      critical: critical.has(edge.from) && critical.has(edge.to),
      points: routed.get(edge.id) ?? [],
    })),
    width: result.width,
    height: result.height,
    dependencies: edges.length,
    unrelated: state.stories.length - stories.length,
  };
};
