export { DpkBoardMatrix } from './element';
export type { MatrixSelection } from './element';
export { matrixMessages } from './messages';
export type { MatrixMessages } from './messages';
export {
  ADD_ITEM,
  MARK_GLYPHS,
  MATRIX_TONES,
  MOVE_ITEM,
  SET_MARK,
  emptyMatrixData,
  parseMatrixData,
  reduceMatrixActions,
} from './model';
export type {
  MarkGlyph,
  MatrixCell,
  MatrixColumn,
  MatrixData,
  MatrixItem,
  MatrixMark,
  MatrixRow,
  MatrixTone,
} from './model';

import { defineMatrixDetail } from './components/detail';
import { DpkBoardMatrix } from './element';

export const defineMatrix = (): void => {
  defineMatrixDetail();
  if (!customElements.get('dpk-board-matrix')) customElements.define('dpk-board-matrix', DpkBoardMatrix);
};
