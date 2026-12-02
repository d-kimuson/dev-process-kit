/**
 * The edges of a dependency graph between the items of a content (stories on
 * the USM map, cards on the kanban board): what waits on what, and the rules
 * that keep the graph free of cycles.
 *
 * Pure: it knows only ids and `blockedBy` edges, so both contents share it.
 */

/** What a dependency graph needs of an item: who it is and whom it waits on. */
export type DependencyNode = {
  readonly id: string;
  readonly blockedBy?: readonly string[];
};

const edgesOf = (nodes: readonly DependencyNode[]): ReadonlyMap<string, readonly string[]> =>
  new Map(nodes.map((node) => [node.id, node.blockedBy ?? []]));

/** Whether `from` waits on `to`, directly or through the items it waits on. */
export const waitsOn = (nodes: readonly DependencyNode[], from: string, to: string): boolean => {
  const edges = edgesOf(nodes);
  const seen = new Set<string>();
  const stack = [...(edges.get(from) ?? [])];
  while (stack.length > 0) {
    const id = stack.pop();
    if (id === undefined || seen.has(id)) continue;
    if (id === to) return true;
    seen.add(id);
    stack.push(...(edges.get(id) ?? []));
  }
  return false;
};

/** The first cycle of items waiting on one another, as the ids along it; `null` when there is none. */
export const findBlockerCycle = (nodes: readonly DependencyNode[]): readonly string[] | null => {
  const edges = edgesOf(nodes);
  const done = new Set<string>();
  const visit = (id: string, path: readonly string[]): readonly string[] | null => {
    const at = path.indexOf(id);
    if (at >= 0) return [...path.slice(at), id];
    if (done.has(id)) return null;
    for (const next of edges.get(id) ?? []) {
      const cycle = visit(next, [...path, id]);
      if (cycle) return cycle;
    }
    done.add(id);
    return null;
  };
  for (const node of nodes) {
    const cycle = visit(node.id, []);
    if (cycle) return cycle;
  }
  return null;
};

/** The items `id` could wait on next: not itself, not one already, and none that would close a cycle. */
export const blockerOptions = <T extends DependencyNode>(nodes: readonly T[], id: string): readonly T[] => {
  const current = new Set(nodes.find((node) => node.id === id)?.blockedBy ?? []);
  return nodes.filter((node) => node.id !== id && !current.has(node.id) && !waitsOn(nodes, node.id, id));
};

/** The items that could wait on `id` next, by the same rules seen from the other end. */
export const dependentOptions = <T extends DependencyNode>(nodes: readonly T[], id: string): readonly T[] =>
  nodes.filter((node) => node.id !== id && !node.blockedBy?.includes(id) && !waitsOn(nodes, id, node.id));
