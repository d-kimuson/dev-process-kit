/**
 * One version publishes every entry under the same `dist/` directory, and the
 * entry already running says where that is: a page that loaded `views/usm.js`
 * reaches `views/plain.js` or `boards.js` by URL, without guessing the layout
 * or loading `index.js` up front.
 */

const distRoot = (entryUrl: string): URL | null => {
  try {
    const url = new URL(entryUrl);
    const segments = url.pathname.split('/');
    segments.pop();
    // The view entries are one level down; `boards.js` and the rest are at the root.
    if (segments.at(-1) === 'views') segments.pop();
    // Resolved against the entry's own URL, not its origin: a `file:` URL has no origin.
    return new URL(`${segments.join('/')}/`, url);
  } catch {
    return null;
  }
};

/** `null` without an entry to resolve against. */
const entryUrlFor = (path: string, entryUrl: string | null): string | null => {
  if (entryUrl === null) return null;
  const root = distRoot(entryUrl);
  if (root === null) return null;
  try {
    return new URL(path, root).href;
  } catch {
    return null;
  }
};

export const siblingEntryUrl = (view: string, entryUrl: string | null): string | null =>
  entryUrlFor(`views/${view}.js`, entryUrl);

export const boardEntryUrl = (entryUrl: string | null): string | null => entryUrlFor('boards.js', entryUrl);
