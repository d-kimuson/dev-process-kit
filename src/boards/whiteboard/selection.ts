export const toggleSelection = (ids: readonly string[], id: string): readonly string[] =>
  ids.includes(id) ? ids.filter((selected) => selected !== id) : [...ids, id];
