export { DpkBoardFormalModelDiagram } from './element';
export { formalModelMessages } from './messages';
export type { FormalModelMessages } from './messages';
export { EMPTY_FORMAL_MODEL, formalModelSchema, parseFormalModel } from './model';
export type {
  Action,
  Bc,
  Field,
  FormalModelData,
  FormalModelSelection,
  Invariant,
  Machine,
  MachineState,
  MachineTransition,
  Model,
  Step,
  TypeDef,
} from './model';
export {
  crossInvariants,
  currentPane,
  deriveAction,
  layoutWorld,
  localInvariants,
  machineMeta,
  nextPane,
  panesOf,
  statelessModels,
  tagOptions,
  targetsOf,
} from './present';
export type { DerivedAction, FormalModelTarget, Pane, WorldLayout } from './present';

import { DpkBoardFormalModelDiagram } from './element';

export const defineFormalModelDiagram = (): void => {
  if (!customElements.get('dpk-board-formal-model-diagram'))
    customElements.define('dpk-board-formal-model-diagram', DpkBoardFormalModelDiagram);
};
