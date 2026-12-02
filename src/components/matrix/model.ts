export type MatrixRow = {
  readonly id: string;
  readonly draggable?: boolean;
};

export type MatrixSubColumn = {
  readonly id: string;
  readonly draggable?: boolean;
};

export type MatrixColumn = {
  readonly id: string;
  readonly draggable?: boolean;
  readonly subColumns?: readonly MatrixSubColumn[];
};

export type MatrixLeaf = {
  readonly columnId: string;
  readonly subColumnId?: string;
};

export const hasSubColumns = (columns: readonly MatrixColumn[]): boolean =>
  columns.some((column) => (column.subColumns?.length ?? 0) > 0);

export const spanOf = (column: MatrixColumn): number => Math.max(column.subColumns?.length ?? 1, 1);

export const leavesOf = (column: MatrixColumn): readonly MatrixLeaf[] => {
  const subs = column.subColumns ?? [];
  if (subs.length === 0) return [{ columnId: column.id }];
  return subs.map((sub) => ({ columnId: column.id, subColumnId: sub.id }));
};

export const allLeaves = (columns: readonly MatrixColumn[]): readonly MatrixLeaf[] => columns.flatMap(leavesOf);

export const leafDraggable = (column: MatrixColumn, leaf: MatrixLeaf): boolean => {
  if (leaf.subColumnId === undefined) return column.draggable !== false;
  return (column.subColumns ?? []).find((sub) => sub.id === leaf.subColumnId)?.draggable !== false;
};

export const subColumnEdgeOf = (column: MatrixColumn, subColumnId: string): string => {
  const subs = column.subColumns ?? [];
  return [subs[0]?.id === subColumnId ? 'first' : '', subs.at(-1)?.id === subColumnId ? 'last' : '']
    .filter((edge) => edge !== '')
    .join(' ');
};

/** Slot names: stable, collision-free addressing of host-supplied content. Ids never contain `:` (see `core/target`'s `slugify`), so it is a safe delimiter. */
export const CORNER_SLOT = 'corner';
export const CORNER_SUB_SLOT = 'corner-sub';

export const rowHeadSlot = (rowId: string): string => `row-head:${rowId}`;
export const columnHeadSlot = (columnId: string): string => `col-head:${columnId}`;
export const subColumnHeadSlot = (columnId: string, subColumnId: string): string =>
  `sub-head:${columnId}:${subColumnId}`;

export const cellSlot = (rowId: string, leaf: MatrixLeaf): string =>
  leaf.subColumnId === undefined
    ? `cell:${rowId}:${leaf.columnId}`
    : `cell:${rowId}:${leaf.columnId}:${leaf.subColumnId}`;

export type MatrixReorderRowDetail = {
  readonly rowId: string;
  readonly after: string | null;
};

export type MatrixReorderColumnDetail = {
  readonly columnId: string;
  readonly after: string | null;
};

export type MatrixReorderSubColumnDetail = {
  readonly columnId: string;
  readonly subColumnId: string;
  readonly after: string | null;
};

export const MATRIX_REORDER_ROW_EVENT = 'dpk-matrix-reorder-row';
export const MATRIX_REORDER_COLUMN_EVENT = 'dpk-matrix-reorder-column';
export const MATRIX_REORDER_SUB_COLUMN_EVENT = 'dpk-matrix-reorder-sub-column';
