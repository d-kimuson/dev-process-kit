/**
 * Pure pieces shared by the board tier and the components it composes.
 *
 * Tags, element-reference paths and selections are not board-specific: a
 * table, a checklist and the tag filter read the same shapes. They live in
 * core so neither tier has to import the other.
 */

export type TagMatch = 'all' | 'any';

export type TagState = {
  readonly active: readonly string[];
  readonly match: TagMatch;
};

/**
 * A match mode from untrusted input (`match` attribute, a JSON child, a host
 * setting a board's `tagFilter`): anything but the one other mode is the
 * default, so a page written before the modes were reduced to two — `single`
 * among them — keeps filtering instead of failing to read.
 */
export const toTagMatch = (value: unknown): TagMatch => (value === 'any' ? 'any' : 'all');

export const EMPTY_TAG_STATE: TagState = { active: [], match: 'all' };

export const tagStateMatches = (tags: readonly string[], state: TagState): boolean => {
  if (state.active.length === 0) return true;
  return state.match === 'all'
    ? state.active.every((tag) => tags.includes(tag))
    : state.active.some((tag) => tags.includes(tag));
};

export const toggleTag = (state: TagState, tag: string): TagState =>
  state.active.includes(tag)
    ? { ...state, active: state.active.filter((item) => item !== tag) }
    : { ...state, active: [...state.active, tag] };

/** The match mode, keeping the pick: every tag stays in play either way. */
export const setTagMatch = (state: TagState, match: TagMatch): TagState => ({ ...state, match });

export const clearTags = (state: TagState): TagState => ({ ...state, active: [] });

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
