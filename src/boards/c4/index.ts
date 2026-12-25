export { DpkBoardC4 } from './element';
export { c4Messages } from './messages';
export type { C4Messages } from './messages';
export { C4_CARD_SIZE, C4_LEVELS, emptyC4Data, parseC4Data } from './model';
export type {
  C4Boundary,
  C4BoundaryKind,
  C4ContainerShape,
  C4Data,
  C4Element,
  C4ElementKind,
  C4Level,
  C4Relationship,
} from './model';

import { DpkBoardC4 } from './element';

export const defineC4 = (): void => {
  if (!customElements.get('dpk-board-c4')) customElements.define('dpk-board-c4', DpkBoardC4);
};
