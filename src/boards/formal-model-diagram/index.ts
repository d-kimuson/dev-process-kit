export { DpkBoardFormalModelDiagram } from './element';
export { formalModelMessages } from './messages';
export type { FormalModelMessages } from './messages';
export { EMPTY_FORMAL_MODEL, formalModelSchema, parseFormalModel } from './model';
export type {
  Access,
  Action,
  Field,
  FormalModelData,
  FormalModelSelection,
  Group,
  Invariant,
  Machine,
  MachineState,
  MachineTransition,
  Variable,
} from './model';
export {
  accessOf,
  crossInvariants,
  currentPane,
  localInvariants,
  machineMeta,
  nextPane,
  panesOf,
  statelessVariables,
  tagListsOf,
  targetsOf,
  touchedVariables,
  variableGroups,
  visibleModel,
} from './present';

import { DpkBoardFormalModelDiagram } from './element';

export const defineFormalModelDiagram = (): void => {
  if (!customElements.get('dpk-board-formal-model-diagram'))
    customElements.define('dpk-board-formal-model-diagram', DpkBoardFormalModelDiagram);
};
