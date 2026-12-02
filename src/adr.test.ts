// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ADRs are prose a reader follows by hand, so the cross-references between them and the index are
 * checked here. A record's body is history and is not held to the code as it is today.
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

describe('the index states each ADR as its own Status does', () => {
  /** `accepted` or `superseded`: the first word, which decides whether the record still describes the product. */
  const standing = (status: string): string =>
    status
      .trim()
      .split(/[\s.;,]/)[0]
      ?.toLowerCase() ?? '';
  const rows = new Map(
    [...read(INDEX).matchAll(/^\|\s*\[[^\]]+\]\(([^)\s]+\.md)\)\s*\|([^|]*)\|/gm)].map((match) => [
      (match[1] ?? '').replace(/^.*\//, ''),
      match[2] ?? '',
    ]),
  );

  it.each(adrFiles)('%s', (file) => {
    expect(standing(rows.get(file) ?? ''), `the index row of ${file} disagrees with its Status`).toBe(
      standing(statusOf(read(file)) ?? ''),
    );
  });
});
