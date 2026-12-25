/**
 * Embeddable visual surfaces that can also fill a page; components that never
 * fill a page stay in `src/components`.
 */
export { BoardChromeBase, isActionPayload } from './base/element';
export { BoardCanvasChromeElement } from './base/canvas/element';
export { BoardCanvasElement } from './base/graph/element';
export { diagramMessages } from './base/messages';
export type { DiagramMessages } from './base/messages';
export { diagramStyles } from './base/styles';
export { DpkBoardArchitectureMap, defineArchitectureMap } from './architecture-map/index';
export { DpkBoardBpmn, defineBpmn } from './bpmn/index';
export { DpkBoardC4, defineC4 } from './c4/index';
export type {
  C4Boundary,
  C4BoundaryKind,
  C4ContainerShape,
  C4Data,
  C4Element,
  C4ElementKind,
  C4Level,
  C4Relationship,
} from './c4/index';
export type { BpmnData, BpmnFlow, BpmnFlowKind, BpmnNode, BpmnPool } from './bpmn/index';
export type {
  ArchitectureBoundary,
  ArchitectureData,
  ArchitectureLink,
  ArchitectureService,
  BoundaryBox,
  BoundaryKind,
  ServiceArtwork,
} from './architecture-map/index';
export { DpkBoardDependencyGraph, defineDependencyGraph } from './dependency-graph/index';
export type { DependencyData, DependencyDirection, DependencyLink, DependencyModule } from './dependency-graph/index';
export { DpkBoardErDiagram, defineErDiagram } from './er-diagram/index';
export type {
  ErCardinality,
  ErData,
  ErField,
  ErFieldDiff,
  ErKey,
  ErMultiplicity,
  ErRelation,
  ErRelationMeaning,
  ErStatus,
  ErTableDiff,
} from './er-diagram/index';
export { DpkBoardEventStorming, defineEventStorming } from './event-storming/index';
export type { EventStormingState } from './event-storming/index';
export { DpkBoardExampleMapping, defineExampleMapping } from './example-mapping/index';
export type { ExampleMappingState, MappingCard, MappingCardKind } from './example-mapping/index';
export { DpkBoardFormalModelDiagram, defineFormalModelDiagram } from './formal-model-diagram/index';
export {
  EMPTY_FORMAL_MODEL,
  formalModelDiffSchema,
  formalModelSchema,
  formalModelSnapshotSchema,
  parseFormalModel,
} from './formal-model-diagram/index';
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
} from './formal-model-diagram/index';
export { DpkBoardGitGraph, defineGitGraph } from './git-graph/index';
export type { GitBranch, GitCommit, GitGraphData, GitLinkKind } from './git-graph/index';
export { DpkBoardKanban, defineKanban } from './kanban/index';
export type { KanbanCard, KanbanColor, KanbanColumn, KanbanData } from './kanban/index';
export { DpkBoardMatrix, defineMatrix } from './matrix/index';
export type { MatrixData, MatrixItem, MatrixMark } from './matrix/index';
export { DpkBoardMindMap, defineMindMap } from './mind-map/index';
export type { MindMapData, MindMapNode, MindMapSide } from './mind-map/index';
export { DpkBoardSequenceDiagram, defineSequenceDiagram } from './sequence-diagram/index';
export type { SequenceDiagramData, SequenceMessage, SequenceParticipant } from './sequence-diagram/index';
export { DpkBoardStateDiagram, defineStateDiagram } from './state-diagram/index';
export type { StateDiagramData, StateNode, StateTransition } from './state-diagram/index';
export { DpkBoardTreeDiagram, defineTreeDiagram } from './tree-diagram/index';
export type { TreeData, TreeLink, TreeNode } from './tree-diagram/index';
export { DpkBoardWhiteboard, defineWhiteboard } from './whiteboard/index';
export type { WhiteboardState } from './whiteboard/index';

import { defineArchitectureMap } from './architecture-map/index';
import { defineBpmn } from './bpmn/index';
import { defineC4 } from './c4/index';
import { defineDependencyGraph } from './dependency-graph/index';
import { defineErDiagram } from './er-diagram/index';
import { defineEventStorming } from './event-storming/index';
import { defineExampleMapping } from './example-mapping/index';
import { defineFormalModelDiagram } from './formal-model-diagram/index';
import { defineGitGraph } from './git-graph/index';
import { defineKanban } from './kanban/index';
import { defineMatrix } from './matrix/index';
import { defineMindMap } from './mind-map/index';
import { defineSequenceDiagram } from './sequence-diagram/index';
import { defineStateDiagram } from './state-diagram/index';
import { defineTreeDiagram } from './tree-diagram/index';
import { defineWhiteboard } from './whiteboard/index';

export const registerBoardElements = (): void => {
  defineStateDiagram();
  defineSequenceDiagram();
  defineDependencyGraph();
  defineErDiagram();
  defineArchitectureMap();
  defineC4();
  defineBpmn();
  defineMindMap();
  defineTreeDiagram();
  defineGitGraph();
  defineKanban();
  defineMatrix();
  defineExampleMapping();
  defineWhiteboard();
  defineEventStorming();
  defineFormalModelDiagram();
};
