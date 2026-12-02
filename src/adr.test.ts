// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ADRs are prose a reader follows by hand, so the cross-references between them, the index and the
 * code paths they cite are checked here. A record's body is history: only the parts that state the
 * current position (its `## Status`, and everything outside an addendum) are held to the code as it
 * is today.
 */
const ADR_DIR = resolve('dev-docs/adr');
const INDEX = 'index.md';

const adrFiles = readdirSync(ADR_DIR)
  .filter((file) => file.endsWith('.md') && file !== INDEX)
  .sort();

const read = (file: string): string => readFileSync(join(ADR_DIR, file), 'utf8');

/** The `## Status` section, or `null` when the ADR has none. */
const statusOf = (markdown: string): string | null => {
  const afterHeading = markdown.split(/^## Status$/m)[1];
  if (afterHeading === undefined) return null;
  return afterHeading.split(/^## /m)[0]?.trim() ?? '';
};

/** Every ADR file an ADR links to, as a bare file name. */
const linksIn = (markdown: string): string[] =>
  [...markdown.matchAll(/\[[^\]]*\]\(([^)\s]+\.md)\)/g)].flatMap((match) => {
    const target = match[1];
    return target === undefined ? [] : [target.replace(/^.*\//, '')];
  });

/**
 * ADRs this record claims a supersession relation with. A sentence's links count when the same
 * sentence says "supersede" before them, in either direction: whoever states the relation, the
 * other side has to point back.
 */
const supersessionLinks = (status: string): string[] =>
  status.split(/(?<=\.)\s+|\n+/).flatMap((sentence) =>
    [...sentence.matchAll(/\[[^\]]*\]\(([^)\s]+\.md)\)/g)].flatMap((match) => {
      const target = match[1];
      if (target === undefined || !/supersed/i.test(sentence.slice(0, match.index))) return [];
      return [target.replace(/^.*\//, '')];
    }),
  );

/**
 * An addendum records what was true later — including a file that existed and was then removed — so
 * its citations are history, not the current position.
 */
const currentSections = (markdown: string): string =>
  markdown
    .split(/^## /m)
    .filter((section, index) => index === 0 || !section.startsWith('Addendum'))
    .join('## ');

/** Backticked repository paths; a wildcard or a `<name>` placeholder names no one path. */
const citedPaths = (markdown: string): string[] =>
  [...markdown.matchAll(/`([^`]+)`/g)].flatMap((match) => {
    const token = match[1];
    if (token === undefined || !/^(src|dev|scripts)\//.test(token) || /[*<>{}…]/.test(token)) return [];
    return [token];
  });

const statusIsAccepted = (status: string | null): boolean => status?.startsWith('accepted') === true;

describe('every ADR states its status', () => {
  it.each(adrFiles)('%s', (file) => {
    const status = statusOf(read(file));
    expect(status, `${file} has no "## Status" section`).not.toBeNull();
    expect(status, `${file} has an empty "## Status" section`).not.toBe('');
  });
});

describe('a supersession is recorded on both sides', () => {
  const relations = adrFiles.flatMap((file) =>
    supersessionLinks(statusOf(read(file)) ?? '').map((target) => ({ file, target })),
  );

  it.each(relations)('$file -> $target', ({ file, target }) => {
    expect(adrFiles, `${file} names ${target}, which is not an ADR in ${ADR_DIR}`).toContain(target);
    const back = linksIn(statusOf(read(target)) ?? '');
    expect(back, `${file} supersedes ${target}, so ${target}'s Status has to point back to it`).toContain(file);
  });
});

describe('the index lists every ADR and nothing else', () => {
  /** The file link of the table's first cell; the Status and the summary cells are prose. */
  const listed = [...read(INDEX).matchAll(/^\|\s*\[[^\]]+\]\(([^)\s]+\.md)\)/gm)].flatMap((match) => {
    const target = match[1];
    return target === undefined ? [] : [target.replace(/^.*\//, '')];
  });

  it.each(adrFiles)('%s is listed', (file) => {
    expect(listed, `${file} is missing from the index table`).toContain(file);
  });

  it('lists no file that is not an ADR', () => {
    expect(listed.filter((file) => !adrFiles.includes(file))).toEqual([]);
  });

  it('lists each ADR once', () => {
    expect(listed.filter((file, index) => listed.indexOf(file) !== index)).toEqual([]);
  });
});

describe('an accepted ADR cites code paths that exist', () => {
  const accepted = adrFiles.filter((file) => statusIsAccepted(statusOf(read(file))));

  it('has at least one accepted ADR', () => {
    expect(accepted.length).toBeGreaterThan(0);
  });

  it('has no citation of a path that no longer exists', () => {
    const missing = accepted
      .flatMap((file) =>
        [...new Set(citedPaths(currentSections(read(file))))]
          .filter((path) => !existsSync(resolve(path)))
          .map((path) => `${file} cites ${path}`),
      )
      .sort();
    expect(missing).toEqual([]);
  });
});
