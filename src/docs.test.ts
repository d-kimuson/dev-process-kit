import { Window } from 'happy-dom';
// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { LanguageVariant, ScriptTarget, SyntaxKind, createScanner } from 'typescript';
import { describe, expect, it } from 'vitest';

import pkg from '../package.json' with { type: 'json' };
import { parseDelegationPokerBase } from './views/delegation-poker/model';
import { parsePlainBase } from './views/plain/model';
import { parsePrototypeBase } from './views/prototype/model';
import { parseSlidesBase } from './views/slides/model';
import { parseTaskBoardBase } from './views/task-board/model';
import { parseUsmBase } from './views/usm/model';

/**
 * A reader's first draft of a page is usually the Base data example copied out of `docs/views/<name>.md`;
 * an example that cannot parse opens every page built from it to the error banner. `VIEW_NAMES` comes
 * from `package.json`'s `exports`, so the list is not hand-maintained a second time here.
 */
const VIEW_NAMES = Object.keys(pkg.exports)
  .filter((key) => key.startsWith('./views/'))
  .map((key) => key.replace('./views/', ''));

/**
 * Each template's own strict base parser, the same function wired into its `ViewDefinition.parseBase`.
 * The mapping is hand-written because every view names its parser differently.
 */
const parseBaseFor: Record<string, (input: unknown) => unknown> = {
  prototype: parsePrototypeBase,
  usm: parseUsmBase,
  plain: parsePlainBase,
  slides: parseSlidesBase,
  'task-board': parseTaskBoardBase,
  'delegation-poker': parseDelegationPokerBase,
};

const doc = (name: string): string => readFileSync(resolve('docs/views', `${name}.md`), 'utf8');

/**
 * The first ```json fenced block directly under the `## Base data` heading. A page with no such block
 * fails the test instead of being skipped silently.
 */
const baseDataExample = (markdown: string): string | undefined => {
  const afterHeading = markdown.split(/^## Base data$/m)[1];
  if (afterHeading === undefined) return undefined;
  return /```json\n([\s\S]*?)\n```/.exec(afterHeading)?.[1];
};

describe('docs/views/*.md "## Base data" examples parse', () => {
  it.each(VIEW_NAMES)('%s.md', (name) => {
    const parseBase = parseBaseFor[name];
    expect(parseBase, `no parser wired up in parseBaseFor for template "${name}"`).toBeDefined();

    const markdown = doc(name);
    const json = baseDataExample(markdown);
    expect(json, `docs/views/${name}.md has no json example under "## Base data"`).toBeDefined();

    const data: unknown = JSON.parse(json as string);
    expect(() => parseBase?.(data)).not.toThrow();
  });
});

/**
 * The skill sends an agent to `docs/index.md` to pick a view, so its "## Choose a view" table is the
 * only list of what each view is for.
 */
describe('docs/index.md "## Choose a view" lists every view', () => {
  const section = readFileSync(resolve('docs/index.md'), 'utf8')
    .split(/^## Choose a view$/m)[1]
    ?.split(/^## /m)[0];

  it.each(VIEW_NAMES)('%s', (name) => {
    expect(section, 'docs/index.md has no "## Choose a view" section').toBeDefined();
    expect(section).toMatch(new RegExp(`\\| \`dpk-view-${name}\``));
  });
});

/*
 * A reader — a person or an agent — learns the kit from the prose, not from the sources, and prose has
 * no compiler: a path, a name or a section that has moved keeps teaching the old model until someone
 * notices. The checks below hold the prose to the tree. `dev-docs/adr/` is left out on purpose: an ADR
 * records what was decided, including the names it dropped, and rewriting the record would hide it.
 */

/** A directory or file the shipped prose lives in; `AGENTS.md` is the entry point into all of it. */
const PROSE_ROOTS = ['AGENTS.md', 'dev-docs/guidelines', 'dev-docs/playbooks', 'docs', 'skills', 'lp'] as const;
const PROSE_EXTENSIONS = /\.(?:md|html|js)$/;

const filesUnder = (root: string): readonly string[] =>
  readdirSync(root, { withFileTypes: true }).flatMap((entry): readonly string[] => {
    const path = `${root}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : filesUnder(path);
    return entry.isFile() ? [path] : [];
  });

/**
 * `.gitignore` marks the generated and scratch trees a working copy may hold (`dev/eval/out/`,
 * `docs/tmp/`, `lp/one-shot/`); their files are neither shipped prose nor a path the prose answers for.
 */
const gitIgnored = (paths: readonly string[]): ReadonlySet<string> => {
  if (paths.length === 0) return new Set();
  try {
    const output = execFileSync('git', ['check-ignore', '--stdin', '-z'], {
      input: `${paths.join('\0')}\0`,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    return new Set(output.split('\0').filter((path) => path !== ''));
  } catch (error) {
    // `git check-ignore` exits 1 when none of the paths is ignored; any other failure must not pass for a clean scan.
    if ((error as { status?: number }).status === 1) return new Set();
    throw error;
  }
};

const PROSE_CANDIDATES = PROSE_ROOTS.flatMap((root) =>
  existsSync(root) && statSync(root).isFile() ? [root] : filesUnder(root),
).filter((file) => PROSE_EXTENSIONS.test(file));

const IGNORED_PROSE = gitIgnored(PROSE_CANDIDATES);

const PROSE_FILES = PROSE_CANDIDATES.filter((file) => !IGNORED_PROSE.has(file));

/** `src/**` comments teach the same model to whoever opens the sources. */
const COMMENT_FILES = filesUnder('src').filter((file) => file.endsWith('.ts'));

const BACKTICKED = /`([^`\n]+)`/g;

/**
 * The repo path a backticked span names, or `undefined` when the span only talks about a path: a
 * path an example's own project owns (`docs/paging.md` in a sample task), a
 * wildcard (`src/views/*`), a placeholder (`<name>`, `${…}`), a question (`…?`) or a truncated
 * quotation of a diff line (`src/total.ts:12 export const …`).
 */
const referencedPath = (span: string): string | undefined => {
  if (!/^(?:src|dev|scripts|dev-docs|lp|skills|docs\/(?:views|boards|components))\//.test(span)) return undefined;
  return /[*<>?{}\s…]/.test(span) ? undefined : span;
};

/**
 * What a file teaches. Markdown is prose throughout; an HTML page keeps code in `<style>` and
 * `<script>`, so only what surrounds them is read; a module is code whose prose is its comments,
 * which are scanned rather than guessed at, since a name inside a string is behaviour, not a lesson.
 */
const taughtText = (file: string, text: string): string => {
  if (file.endsWith('.md')) return text;
  if (file.endsWith('.html')) return text.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/g, '');
  const scanner = createScanner(ScriptTarget.Latest, false, LanguageVariant.Standard, text);
  const comments: string[] = [];
  for (let token = scanner.scan(); token !== SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    if (token === SyntaxKind.SingleLineCommentTrivia || token === SyntaxKind.MultiLineCommentTrivia) {
      comments.push(scanner.getTokenText());
    }
  }
  return comments.join('\n');
};

describe('the prose names files that exist', () => {
  it('reads the prose of every tree a reader learns from', () => {
    expect(PROSE_FILES.length).toBeGreaterThan(50);
    expect(PROSE_FILES).toContain('AGENTS.md');
    expect(PROSE_FILES).toContain('docs/index.md');
    expect(PROSE_FILES).toContain('skills/dev-process-kit/SKILL.md');
    expect(PROSE_FILES.some((file) => file.startsWith('dev-docs/adr/'))).toBe(false);
  });

  it('ignores the prose about a path rather than the path itself', () => {
    expect(referencedPath('src/views/usm/model.ts')).toBe('src/views/usm/model.ts');
    expect(referencedPath('src/views/*')).toBeUndefined();
    expect(referencedPath('src/views/<name>.ts')).toBeUndefined();
    expect(referencedPath('src/${name}.ts')).toBeUndefined();
    expect(referencedPath('src/total.ts:12 export const …')).toBeUndefined();
    expect(referencedPath('docs/boards/kanban.md')).toBe('docs/boards/kanban.md');
    expect(referencedPath('docs/paging.md')).toBeUndefined();
    expect(referencedPath('docs/views/<name>.md')).toBeUndefined();
  });

  it('names only paths that exist', () => {
    const references = PROSE_FILES.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(BACKTICKED)].flatMap((match) => {
        const path = referencedPath(match[1] ?? '');
        return path === undefined ? [] : [{ file, path }];
      }),
    );
    const ignored = gitIgnored(references.map((reference) => reference.path));
    const problems = references
      .filter(({ path }) => !existsSync(path) && !ignored.has(path))
      .map(({ file, path }) => `${file}: \`${path}\``);
    expect(problems, 'a backticked path must name a file in this tree').toEqual([]);
  });
});

/** The names the retired template model used; a view, a board and a page replaced them. */
const RETIRED_NAMES = [
  'dpk-template-',
  'TemplateElement',
  'TemplateDefinition',
  'src/templates',
  'board="',
  'variant="board"',
  'templates/',
] as const;

describe('the prose and the comments drop the retired template model', () => {
  it('reads an HTML page around its code and a module for its comments', () => {
    const page = '<style>.dpk-template-x { display: block; }</style><!-- written as dpk-template-plain -->';
    expect(taughtText('page.html', page)).toBe('<!-- written as dpk-template-plain -->');

    const script = ["define('dpk-template-usm', X);", "const label = 'https://example.test'; // still a comment"].join(
      '\n',
    );
    expect(taughtText('kit.js', script)).toBe('// still a comment');
  });

  it('names none of the retired symbols', () => {
    const problems = [...PROSE_FILES, ...COMMENT_FILES].flatMap((file) => {
      const text = taughtText(file, readFileSync(file, 'utf8'));
      return RETIRED_NAMES.filter((name) => text.includes(name)).map((name) => `${file}: ${name}`);
    });
    expect(
      problems,
      'a view, a board or a page is the content now; a name from the template model teaches a layer that is gone',
    ).toEqual([]);
  });
});

/** A quoted phrase: backticks, the Japanese quotation marks, and the two kinds of double quote. */
const QUOTED = /`([^`\n]+)`|「([^」\n]+)」|“([^”\n]+)”|"([^"\n]+)"/g;

const quotedPhrases = (text: string): readonly string[] =>
  [...text.matchAll(QUOTED)].map((match) => match.slice(1).find((phrase) => phrase !== undefined) ?? '');

/**
 * A quoted docs title reads as sentence case (`Choose a view`, `Review and the hand-off`). A path, an
 * element name, a lowercase keyword and a Title Case label (`Send to Claude` is a button) are not titles.
 */
const isSectionTitle = (phrase: string): boolean => /^[A-Z][a-z]+(?: [a-z][a-z'-]*)+$/.test(phrase);

describe('the skill quotes sections that docs/index.md has', () => {
  const headings = [...readFileSync(resolve('docs/index.md'), 'utf8').matchAll(/^#{2,6} (.+)$/gm)].map((match) =>
    (match[1] ?? '').trim(),
  );
  const titles = quotedPhrases(readFileSync(resolve('skills/dev-process-kit/SKILL.md'), 'utf8')).filter(isSectionTitle);

  it('reads the titles the skill quotes', () => {
    expect(titles.length).toBeGreaterThan(0);
  });

  it.each(titles)('%s', (title) => {
    const heading = headings.find((candidate) => candidate === title || candidate.startsWith(`${title} `));
    expect(heading, `docs/index.md has no "## ${title}" section`).toBeDefined();
  });
});

const HTML_EXAMPLE = /```html\n([\s\S]*?)\n```/g;

const htmlExamples = (markdown: string): readonly string[] =>
  [...markdown.matchAll(HTML_EXAMPLE)].map((match) => match[1] ?? '');

/** Each `<dpk-page>` of an example that is not inside a `<dpk-app>`, by its name. */
const pagesOutsideApp = (html: string): readonly string[] => {
  const { document } = new Window();
  document.write(html);
  return [...document.querySelectorAll('dpk-page')]
    .filter((page) => page.closest('dpk-app') === null)
    .map((page) => page.getAttribute('name') ?? '(unnamed)');
};

/**
 * A page is not a document on its own: one HTML file holds exactly one `<dpk-app>`, and the page is a
 * child of it (docs/index.md, Minimal document). A page outside it has no header, review, draft or storage.
 */
describe('a page example sits inside one <dpk-app>', () => {
  it('reads a whole document as well as a fragment', () => {
    expect(pagesOutsideApp('<style>p {}</style><dpk-app><dpk-page name="a"></dpk-page></dpk-app>')).toEqual([]);
    expect(pagesOutsideApp('<!doctype html><html><body><dpk-page name="a"></dpk-page></body></html>')).toEqual(['a']);
  });

  it('puts every page of docs/index.md inside <dpk-app>', () => {
    const problems = htmlExamples(readFileSync(resolve('docs/index.md'), 'utf8')).flatMap(pagesOutsideApp);
    expect(problems, 'docs/index.md writes a page outside <dpk-app>').toEqual([]);
  });

  it('shows <dpk-app> in docs/index.md "## Minimal document"', () => {
    const section = readFileSync(resolve('docs/index.md'), 'utf8')
      .split(/^## Minimal document$/m)[1]
      ?.split(/^## /m)[0];
    const [example] = htmlExamples(section ?? '');
    expect(example, 'docs/index.md has no "## Minimal document" example').toBeDefined();
    expect(example).toMatch(/<dpk-app\b[\s\S]*<dpk-page\b/);
  });

  it('tells the skill reader to write <dpk-app>', () => {
    expect(readFileSync(resolve('skills/dev-process-kit/SKILL.md'), 'utf8')).toMatch(/<dpk-app\b/);
  });
});
