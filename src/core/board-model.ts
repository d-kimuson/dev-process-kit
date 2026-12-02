export type TagMatch = 'single' | 'all' | 'any';

export type TagState = {
  readonly active: readonly string[];
  readonly match: TagMatch;
};

export const EMPTY_TAG_STATE: TagState = { active: [], match: 'single' };

export const tagStateMatches = (tags: readonly string[], state: TagState): boolean => {
  if (state.active.length === 0) return true;
  return state.match === 'all'
    ? state.active.every((tag) => tags.includes(tag))
    : state.active.some((tag) => tags.includes(tag));
};

/** The decoded segments of an element reference (`table/orders/field/id`), or `null` when it is malformed. */
export const elementRefSegments = (id: string): readonly string[] | null => {
  try {
    return id.split('/').map((segment) => decodeURIComponent(segment));
  } catch {
    return null;
  }
};

export type SelectionRef = { readonly kind: string; readonly id: string };

export const BC_TAG_PREFIX = 'BC:';

export const boundedContextTag = (boundedContext: string): string => `${BC_TAG_PREFIX}${boundedContext}`;
