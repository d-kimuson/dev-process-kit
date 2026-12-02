/** Where a reader dragged a diagram node, as an absolute override on top of the computed layout: reader-local, never part of the draft or the hand-off. */
import type { LayoutPoint } from '../lib/layout/layered';

export type PositionRef = {
  readonly board: string;
  readonly diagram: string;
  readonly node: string;
};

export type PositionOverride = PositionRef & { readonly position: LayoutPoint };

export type PositionState = {
  readonly v: 1;
  readonly overrides: readonly PositionOverride[];
};

export const EMPTY_POSITION_STATE: PositionState = { v: 1, overrides: [] };

/** Dispatched on `window` after a reader moves a node, so other instances can react. */
export const LAYOUT_CHANGE_EVENT = 'dpk-layout-change';

const sameRef = (a: PositionRef, b: PositionRef): boolean =>
  a.board === b.board && a.diagram === b.diagram && a.node === b.node;

export const setPosition = (state: PositionState, ref: PositionRef, position: LayoutPoint): PositionState => ({
  ...state,
  overrides: [...state.overrides.filter((entry) => !sameRef(entry, ref)), { ...ref, position }],
});

export const positionOf = (state: PositionState, ref: PositionRef): LayoutPoint | null =>
  state.overrides.find((entry) => sameRef(entry, ref))?.position ?? null;

export const setPositions = (state: PositionState, entries: readonly PositionOverride[]): PositionState =>
  entries.reduce((acc, entry) => setPosition(acc, entry, entry.position), state);

export const positionsFor = (state: PositionState, board: string, diagram: string): ReadonlyMap<string, LayoutPoint> =>
  new Map(
    state.overrides
      .filter((entry) => entry.board === board && entry.diagram === diagram)
      .map((entry) => [entry.node, entry.position]),
  );

export const hasOverridesFor = (state: PositionState, board: string, diagram: string): boolean =>
  state.overrides.some((entry) => entry.board === board && entry.diagram === diagram);

/** Returns the same reference when nothing changed, so callers can skip a write. */
export const resetDiagram = (state: PositionState, board: string, diagram: string): PositionState => {
  const next = state.overrides.filter((entry) => !(entry.board === board && entry.diagram === diagram));
  return next.length === state.overrides.length ? state : { ...state, overrides: next };
};

/** Other boards and diagrams are left untouched even if they share a node id; returns the same reference when nothing changed. */
export const pruneMissingNodes = (
  state: PositionState,
  board: string,
  diagram: string,
  existingNodeIds: ReadonlySet<string>,
): PositionState => {
  const next = state.overrides.filter(
    (entry) => !(entry.board === board && entry.diagram === diagram) || existingNodeIds.has(entry.node),
  );
  return next.length === state.overrides.length ? state : { ...state, overrides: next };
};
