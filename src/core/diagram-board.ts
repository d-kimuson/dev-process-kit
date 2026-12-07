import type { ElementActionResult } from './element-actions';
import type { CommentTargetOption, ViewDefinition } from './types';

import { withComponentSnapshot } from './comment-targets';
import { layerDefinition } from './definition-layer';
import { targetRef } from './target';

export type DiagramBoardState = Record<string, never>;

const EMPTY_STATE: DiagramBoardState = {};

export type DiagramBoardSource = {
  readonly name: string;
  readonly label: string;
  /** What the board is called when its author writes no `heading`; see `ViewDefinition.defaultLabel`. */
  readonly defaultLabel?: string;
  /** Whether the app's add-page menu offers an empty page of this board. */
  readonly addable?: boolean;
  /** The diagram's own live comment targets, read fresh on every call. */
  readonly commentTargets?: () => readonly CommentTargetOption[];
  readonly elementActionResults?: () => readonly ElementActionResult[];
};

/**
 * Call it fresh wherever a live, externally-read `definition` is needed.
 * `commentTargets` and `elementActionResults` are read lazily on first snapshot
 * use so callers that only need metadata or `resolveNavigation` never walk the DOM.
 */
export const diagramBoardDefinition = (source: DiagramBoardSource): ViewDefinition<DiagramBoardState> => {
  const bare: ViewDefinition<DiagramBoardState> = {
    kind: 'board',
    name: source.name,
    label: source.label,
    ...(source.defaultLabel === undefined ? {} : { defaultLabel: source.defaultLabel }),
    addable: source.addable ?? false,
    parseBase: () => EMPTY_STATE,
    emptyBase: () => EMPTY_STATE,
    actions: {},
    apply: () => null,
    hasTarget: () => false,
    describe: (action) => ({ title: action.type, targetLabel: targetRef(action.target), tone: 'meta' }),
    serialize: (action) => `${action.type} ${targetRef(action.target)} ${JSON.stringify(action.payload)}`,
    resolveNavigation: () => ({}),
    commentTargets: () => [],
    title: () => source.label,
  };
  let layered: ViewDefinition<DiagramBoardState> | null = null;
  const resolved = (): ViewDefinition<DiagramBoardState> => {
    if (layered === null) {
      const targets = source.commentTargets?.() ?? [];
      const results = new Map((source.elementActionResults?.() ?? []).map((result) => [result.id, result] as const));
      layered = withComponentSnapshot(bare, targets, results);
    }
    return layered;
  };
  return layerDefinition(bare, {
    hasTarget: (state, target) => resolved().hasTarget(state, target),
    commentTargets: (state, navigation) => resolved().commentTargets(state, navigation),
    describe: (action, state, base) => resolved().describe(action, state, base),
    serialize: (action) => resolved().serialize(action),
  });
};
