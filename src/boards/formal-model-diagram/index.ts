export { DpkBoardFormalModelDiagram } from './element';
export { formalModelMessages } from './messages';
export type { FormalModelMessages } from './messages';
export {
  EMPTY_FORMAL_MODEL,
  formalModelDiffSchema,
  formalModelSchema,
  formalModelSnapshotSchema,
  parseFormalModel,
} from './model';
export type {
  Action,
  ActionBefore,
  Bc,
  DiffStatus,
  Field,
  FieldCore,
  FormalModelData,
  FormalModelSelection,
  Invariant,
  InvariantCore,
  Machine,
  MachineState,
  MachineTransition,
  Model,
  ModelBefore,
  Step,
  StepCore,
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
