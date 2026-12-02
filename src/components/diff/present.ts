import type { DiffMessages } from './messages';

import { highlight, type TokenKind } from '../code/highlight';
import { lineIdOf, type DiffData, type DiffFile, type DiffHunk, type DiffLine, type LineId } from './model';

export type Segment = { readonly kind: TokenKind | null; readonly text: string; readonly changed: boolean };

export type LineCell = {
  readonly line: DiffLine;
  readonly id: LineId;
  readonly segments: readonly Segment[];
  readonly target: boolean;
};

export type UnifiedRow =
  | { readonly kind: 'hunk'; readonly hunk: DiffHunk }
  | { readonly kind: 'line'; readonly cell: LineCell };

export type SplitRow =
  | { readonly kind: 'hunk'; readonly hunk: DiffHunk }
  | { readonly kind: 'pair'; readonly left: LineCell | null; readonly right: LineCell | null };

export type DiffTarget =
  | { readonly kind: 'file'; readonly path: string }
  | { readonly kind: 'line'; readonly path: string; readonly line: LineId };

export const targetSegments = (target: DiffTarget): readonly [string, ...string[]] =>
  target.kind === 'file' ? ['file', target.path] : ['line', target.path, target.line];

export const languageForPath = (path: string): string | null => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? null : name.slice(dot + 1);
};

const WORD = /[\p{L}\p{N}_$]/u;

const snapStart = (text: string, at: number): number => {
  let index = at;
  while (index > 0 && WORD.test(text.charAt(index - 1)) && WORD.test(text.charAt(index))) index -= 1;
  return index;
};

const snapEnd = (text: string, at: number): number => {
  let index = at;
  while (index < text.length && WORD.test(text.charAt(index)) && WORD.test(text.charAt(index - 1))) index += 1;
  return index;
};

export type Range = readonly [start: number, end: number];

export const changedRanges = (before: string, after: string): { before: Range; after: Range } | null => {
  if (before === after) return null;
  const limit = Math.min(before.length, after.length);
  let prefix = 0;
  while (prefix < limit && before.charAt(prefix) === after.charAt(prefix)) prefix += 1;
  let suffix = 0;
  while (
    suffix < limit - prefix &&
    before.charAt(before.length - 1 - suffix) === after.charAt(after.length - 1 - suffix)
  )
    suffix += 1;
  const kept = before.slice(0, prefix).trim().length + before.slice(before.length - suffix).trim().length;
  if (kept * 4 < Math.max(before.trim().length, after.trim().length)) return null;
  const range = (text: string): Range => {
    const start = snapStart(text, prefix);
    const end = snapEnd(text, text.length - suffix);
    return [start, Math.max(start, end)];
  };
  return { before: range(before), after: range(after) };
};

export const segmentsOf = (text: string, language: string | null, range: Range | null): readonly Segment[] => {
  const segments: Segment[] = [];
  let offset = 0;
  for (const token of highlight(text, language)) {
    const end = offset + token.text.length;
    const cuts = range === null ? [] : range.filter((cut) => cut > offset && cut < end);
    let from = offset;
    for (const cut of [...cuts, end]) {
      const piece = token.text.slice(from - offset, cut - offset);
      const changed = range !== null && from >= range[0] && cut <= range[1] && range[0] < range[1];
      if (piece !== '') segments.push({ kind: token.kind, text: piece, changed });
      from = cut;
    }
    offset = end;
  }
  return segments;
};

const hunkRanges = (blocks: readonly Block[]): ReadonlyMap<DiffLine, Range> => {
  const ranges = new Map<DiffLine, Range>();
  for (const block of blocks) {
    if (block.kind === 'context') continue;
    for (const [pairIndex, del] of block.dels.entries()) {
      const add = block.adds[pairIndex];
      if (add === undefined) break;
      const changed = changedRanges(del.text, add.text);
      if (changed === null) continue;
      ranges.set(del, changed.before);
      ranges.set(add, changed.after);
    }
  }
  return ranges;
};

type Block =
  | { readonly kind: 'context'; readonly line: DiffLine }
  | { readonly kind: 'change'; readonly dels: DiffLine[]; readonly adds: DiffLine[] };

const blocksOf = (hunk: DiffHunk): readonly Block[] => {
  const blocks: Block[] = [];
  let change: Extract<Block, { kind: 'change' }> | null = null;
  for (const line of hunk.lines) {
    if (line.kind === 'context') {
      change = null;
      blocks.push({ kind: 'context', line });
      continue;
    }
    if (change === null || (line.kind === 'del' && change.adds.length > 0)) {
      change = { kind: 'change', dels: [], adds: [] };
      blocks.push(change);
    }
    (line.kind === 'del' ? change.dels : change.adds).push(line);
  }
  return blocks;
};

const cellOf = (
  line: DiffLine,
  language: string | null,
  ranges: ReadonlyMap<DiffLine, Range>,
  target = true,
): LineCell => ({
  line,
  id: lineIdOf(line),
  segments: segmentsOf(line.text, language, ranges.get(line) ?? null),
  target,
});

export const unifiedRows = (file: DiffFile): readonly UnifiedRow[] => {
  const language = languageForPath(file.path);
  return file.hunks.flatMap((hunk): UnifiedRow[] => {
    const ranges = hunkRanges(blocksOf(hunk));
    return [
      { kind: 'hunk', hunk },
      ...hunk.lines.map((line): UnifiedRow => ({ kind: 'line', cell: cellOf(line, language, ranges) })),
    ];
  });
};

export const splitRows = (file: DiffFile): readonly SplitRow[] => {
  const language = languageForPath(file.path);
  return file.hunks.flatMap((hunk): SplitRow[] => {
    const blocks = blocksOf(hunk);
    const ranges = hunkRanges(blocks);
    const rows: SplitRow[] = [{ kind: 'hunk', hunk }];
    for (const block of blocks) {
      if (block.kind === 'context') {
        rows.push({
          kind: 'pair',
          left: cellOf(block.line, language, ranges, false),
          right: cellOf(block.line, language, ranges),
        });
        continue;
      }
      for (let pair = 0; pair < Math.max(block.dels.length, block.adds.length); pair += 1) {
        const del = block.dels[pair];
        const add = block.adds[pair];
        rows.push({
          kind: 'pair',
          left: del === undefined ? null : cellOf(del, language, ranges),
          right: add === undefined ? null : cellOf(add, language, ranges),
        });
      }
    }
    return rows;
  });
};

const SNIPPET = 40;

const snippet = (text: string): string => {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  return trimmed.length > SNIPPET ? `${trimmed.slice(0, SNIPPET - 1)}…` : trimmed;
};

export const lineName = (m: DiffMessages, id: LineId): string =>
  id.startsWith('R') ? id.slice(1) : m.deletedLine(`-${id.slice(1)}`);

export const lineLabel = (m: DiffMessages, path: string, line: DiffLine): string =>
  m.lineLabel(path, lineName(m, lineIdOf(line)), snippet(line.text));

export const diffTargets = (
  m: DiffMessages,
  data: DiffData,
): readonly { readonly target: DiffTarget; readonly label: string }[] =>
  data.files.flatMap((file) => [
    { target: { kind: 'file', path: file.path } as const, label: file.path },
    ...file.hunks.flatMap((hunk) =>
      hunk.lines.map((line) => ({
        target: { kind: 'line', path: file.path, line: lineIdOf(line) } as const,
        label: lineLabel(m, file.path, line),
      })),
    ),
  ]);

export const diffStats = (data: DiffData): { files: number; additions: number; deletions: number } => ({
  files: data.files.length,
  additions: data.files.reduce((sum, file) => sum + file.additions, 0),
  deletions: data.files.reduce((sum, file) => sum + file.deletions, 0),
});
