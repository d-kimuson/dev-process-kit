/**
 * The A* every grid router shares: states are integers, the caller supplies the
 * heuristic, the goal test and the expansion, and this module owns the
 * frontier, the cost table and the walk back to the start.
 *
 * A state is any integer the caller can decode: the routers here encode it as
 * `cell * stride + slot`, packing a direction (and sometimes one more bit) into
 * the low digits and reading it back in their own callbacks.
 */

/** A state the search starts from, with the cost already paid to reach it. */
export type GridSearchStart = { readonly state: number; readonly cost: number };

/** A goal the search reached, and the cost of the path through `state`. */
export type GridSearchGoal = { readonly goal: number; readonly cost: number };

export type GridSearchOutcome = GridSearchGoal & {
  /** The states from a start to the goal state, both included. */
  readonly states: readonly number[];
};

export type GridSearchSpec = {
  /** How many states the expansion can open, terminal ones it opens itself included. */
  readonly stateCount: number;
  readonly starts: readonly GridSearchStart[];
  /** Lower bound of the cost from `state` to the nearest goal: 0 for a terminal state the caller opens. */
  readonly heuristic: (state: number) => number;
  /** The goal reached at `state`, or `null` when the state is not one. */
  readonly goal: (state: number, cost: number) => GridSearchGoal | null;
  /**
   * Opens the states reachable from `state`, at `cost`; `from` is the state it
   * was reached from, or -1 for a start. Every state is relaxed at most once
   * with a lower cost than it already has.
   */
  readonly expand: (state: number, cost: number, from: number, open: (state: number, cost: number) => void) => void;
  /** Break equal priorities by insertion order; without it they pop in heap order. */
  readonly stable?: boolean;
  /**
   * Where the search ends: at the first goal popped (`'first'`, the default),
   * or only once no state left in the frontier can beat the cheapest goal so
   * far (`'cheapest'`).
   */
  readonly goalPolicy?: 'first' | 'cheapest';
};

const minHeap = (stable: boolean) => {
  const keys: number[] = [];
  const states: number[] = [];
  const order: number[] = [];
  let sequence = 0;
  const before = (a: number, b: number): boolean =>
    keys[a]! < keys[b]! || (stable && keys[a] === keys[b] && order[a]! < order[b]!);
  /** Whether the entry at `a` belongs before the carried one. */
  const beforeKey = (a: number, key: number, sequenceAt: number): boolean =>
    keys[a]! < key || (stable && keys[a] === key && order[a]! < sequenceAt);
  /** Whether the entry at `a` belongs after the carried one. */
  const afterKey = (a: number, key: number, sequenceAt: number): boolean =>
    keys[a]! > key || (stable && keys[a] === key && order[a]! > sequenceAt);
  return {
    get size(): number {
      return keys.length;
    },
    peekKey(): number | undefined {
      return keys[0];
    },
    push(key: number, state: number): void {
      const at0 = keys.length;
      const orderAt = sequence++;
      keys.push(key);
      states.push(state);
      order.push(orderAt);
      let at = at0;
      while (at > 0) {
        const parent = (at - 1) >> 1;
        if (!afterKey(parent, key, orderAt)) break;
        keys[at] = keys[parent]!;
        states[at] = states[parent]!;
        order[at] = order[parent]!;
        at = parent;
      }
      keys[at] = key;
      states[at] = state;
      order[at] = orderAt;
    },
    pop(): number {
      const top = states[0]!;
      const key = keys.pop()!;
      const state = states.pop()!;
      const orderAt = order.pop()!;
      const size = keys.length;
      if (size === 0) return top;
      let at = 0;
      for (;;) {
        let child = at * 2 + 1;
        if (child >= size) break;
        if (child + 1 < size && before(child + 1, child)) child++;
        if (!beforeKey(child, key, orderAt)) break;
        keys[at] = keys[child]!;
        states[at] = states[child]!;
        order[at] = order[child]!;
        at = child;
      }
      keys[at] = key;
      states[at] = state;
      order[at] = orderAt;
      return top;
    },
  };
};

export const gridSearch = (spec: GridSearchSpec): GridSearchOutcome | null => {
  const { stateCount, starts, heuristic, goal, expand, stable = false, goalPolicy = 'first' } = spec;
  const cost = new Float64Array(stateCount).fill(Number.POSITIVE_INFINITY);
  const previous = new Int32Array(stateCount).fill(-1);
  const frontier = minHeap(stable);
  const open = (state: number, value: number, from: number): void => {
    if (value >= cost[state]!) return;
    cost[state] = value;
    previous[state] = from;
    frontier.push(value + heuristic(state), state);
  };
  for (const start of starts) open(start.state, start.cost, -1);

  let best: GridSearchGoal | null = null;
  let bestState = -1;
  while (frontier.size > 0) {
    if (goalPolicy === 'cheapest' && best !== null) {
      const lowest = frontier.peekKey();
      if (lowest === undefined || lowest >= best.cost) break;
    }
    const state = frontier.pop();
    const reached = cost[state]!;
    const found = goal(state, reached);
    if (found !== null && (best === null || found.cost < best.cost)) {
      best = found;
      bestState = state;
      if (goalPolicy === 'first') break;
    }
    expand(state, reached, previous[state]!, (nextState, value) => open(nextState, value, state));
  }
  if (best === null) return null;

  const states: number[] = [];
  for (let at = bestState; at >= 0; at = previous[at]!) states.push(at);
  states.reverse();
  return { ...best, states };
};
