import { criticalPathOf } from './critical-path';
import { isFinished } from './dependencies';
import { findStep, stepRefOf, type UserStory, type UsmState } from './model';
import { statusViewOf, statusViews, type StatusView } from './status-view';
import { storyKey } from './story-key';

/** One story in the graph: which box it is and what its face says. */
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
  /** On the critical path, while the map highlights it. */
  readonly critical: boolean;
};

/** One blocking relation: from the story that must come first to the one waiting on it. */
export type DependencyEdge = {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  /** Both ends are on the critical path, so this arrow is part of the chain. */
  readonly critical: boolean;
};

export type DependencyGraph = {
  readonly nodes: readonly DependencyNode[];
  readonly edges: readonly DependencyEdge[];
  /** How many blocking relations are drawn: `0` is what the empty state answers. */
  readonly dependencies: number;
  /** Stories that neither wait on nor hold up anything: left out of the figure, only counted. */
  readonly unrelated: number;
};

export type DependencyGraphOptions = {
  /**
   * Whether the map highlights the critical path (`#highlight=critical-path`).
   * Off, no box or arrow is marked: what the chain is stays a thing the reader
   * asks for, not something the figure always shouts.
   */
  readonly critical: boolean;
};

const placeOf = (state: UsmState, story: UserStory): string => {
  const found = findStep(state, stepRefOf(story.activityId, story.stepId));
  return found === undefined ? '' : `${found.activity.name} › ${found.step.name}`;
};

/**
 * The map's blocking relations as a graph: one box per story, one arrow from
 * each blocker to the story waiting on it. Only the stories in some relation
 * are drawn: one that neither waits on nor holds up anything adds a box with no
 * line, and on a real map those boxes outnumber the rest, shrinking the figure
 * until the chains cannot be read. They are counted instead.
 *
 * The drawing itself is the kit's diagram component, so this only says what the
 * figure is made of: which story is which box, what its face shows, and which
 * arrows the critical path runs along while the map highlights it.
 */
export const presentDependencyGraph = (state: UsmState, options: DependencyGraphOptions): DependencyGraph => {
  const views = statusViews(state);
  const critical = options.critical ? criticalPathOf(state).ids : new Set<string>();
  const edges = state.stories.flatMap((story) =>
    (story.blockedBy ?? []).map((blockerId) => ({
      id: `${blockerId}->${story.id}`,
      from: blockerId,
      to: story.id,
    })),
  );
  const related = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const stories = state.stories.filter((story) => related.has(story.id));
  return {
    nodes: stories.map((story) => ({
      id: story.id,
      key: storyKey(story),
      name: story.name,
      place: placeOf(state, story),
      status: statusViewOf(views, story) ?? null,
      finished: isFinished(state, story),
      critical: critical.has(story.id),
    })),
    edges: edges.map((edge) => ({
      ...edge,
      critical: critical.has(edge.from) && critical.has(edge.to),
    })),
    dependencies: edges.length,
    unrelated: state.stories.length - stories.length,
  };
};
