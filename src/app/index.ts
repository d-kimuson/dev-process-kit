/**
 * `<dpk-app>`: the document that holds the pages. The switcher offers only the contents whose element is defined.
 */
import {
  ArrowRightLeft,
  Boxes,
  CircleDot,
  Database,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  Grid3x3,
  Layers,
  LayoutGrid,
  ListChecks,
  ListTree,
  Map as MapIcon,
  MonitorSmartphone,
  PenTool,
  Presentation,
  Spade,
  Workflow,
  Zap,
} from 'lucide';

import { AppElement, type PageContent } from '../core/app/element';
import { lucide } from '../core/render/icons';

export type { PageContent } from '../core/app/element';

// `label` and `addable` duplicate each content's own `ViewDefinition` (`index.test.ts` keeps them in
// step): the add menu reads them here, before the content's entry may even be loaded.
const PAGE_CONTENTS: readonly PageContent[] = [
  { kind: 'view', name: 'usm', label: 'User Story Mapping', icon: lucide(MapIcon) },
  { kind: 'view', name: 'prototype', label: 'UX Prototype', icon: lucide(MonitorSmartphone), addable: false },
  { kind: 'view', name: 'task-board', label: 'Task Context Board', icon: lucide(LayoutGrid), addable: false },
  { kind: 'view', name: 'delegation-poker', label: 'Delegation Poker', icon: lucide(Spade), addable: false },
  { kind: 'view', name: 'slides', label: 'Slides', icon: lucide(Presentation), addable: false },
  { kind: 'view', name: 'plain', label: 'Plain', icon: lucide(FileText), addable: false },
  { kind: 'board', name: 'er-diagram', label: 'ER diagram', icon: lucide(Database), addable: false },
  { kind: 'board', name: 'state-diagram', label: 'State diagram', icon: lucide(CircleDot), addable: false },
  { kind: 'board', name: 'sequence-diagram', label: 'Sequence diagram', icon: lucide(ArrowRightLeft), addable: false },
  { kind: 'board', name: 'dependency-graph', label: 'Dependency graph', icon: lucide(GitBranch), addable: false },
  { kind: 'board', name: 'architecture-map', label: 'Architecture map', icon: lucide(Boxes), addable: false },
  { kind: 'board', name: 'c4', label: 'C4 diagram', icon: lucide(Layers), addable: false },
  { kind: 'board', name: 'mind-map', label: 'Mind map', icon: lucide(GitFork), addable: false },
  { kind: 'board', name: 'tree-diagram', label: 'Tree diagram', icon: lucide(ListTree), addable: false },
  { kind: 'board', name: 'git-graph', label: 'Git graph', icon: lucide(GitCommitHorizontal), addable: false },
  { kind: 'board', name: 'event-storming', label: 'Event Storming', icon: lucide(Zap) },
  { kind: 'board', name: 'example-mapping', label: 'Example Mapping', icon: lucide(ListChecks) },
  { kind: 'board', name: 'bpmn', label: 'Business process', icon: lucide(Workflow), addable: false },
  { kind: 'board', name: 'whiteboard', label: 'Whiteboard', icon: lucide(PenTool) },
  { kind: 'board', name: 'kanban', label: 'Kanban', icon: lucide(LayoutGrid) },
  { kind: 'board', name: 'matrix', label: 'Matrix', icon: lucide(Grid3x3), addable: false },
];

export class DpkApp extends AppElement {
  protected override pageContents(): readonly PageContent[] {
    return PAGE_CONTENTS;
  }
}

export const defineAppElement = (): void => {
  if (!customElements.get('dpk-app')) customElements.define('dpk-app', DpkApp);
};
