/**
 * `artifactDb`: a `Transport` over the Claude Artifact `db` capability
 * (`claude.use("db")`), so a page published as an Artifact lets several
 * viewers edit one draft together.
 *
 * The store has no transactions and no server-side sequence: writes are
 * last-writer-wins. This transport keeps one ordered log per storage key and
 * template and serialises its writes behind a lease on a head document
 * (`acquire`). Under the lease it reads the log, gives the new ops the next
 * sequence numbers and writes them back, so the log's order is the order of
 * the leases. A cursor is the sequence number of the last op, as a string.
 *
 * The log is split over chunk documents so that no document outgrows the
 * store's 256 KiB limit. Each op carries its own sequence number, so the log
 * is read by reading the chunks a small meta document names; a reader needs
 * no lease to read.
 */
import * as v from 'valibot';

import type { DraftAction } from '../types';
import type { Author, Cursor, LocalOp, SyncedAction } from './protocol';
import type { Transport } from './serve';

/** A document as the store hands it over. */
export type ArtifactDbSnapshot = {
  readonly exists: boolean;
  data(): Record<string, unknown> | undefined;
};

/** The document members this transport uses; the store's refs carry more. */
export type ArtifactDbDocument = {
  get(): Promise<ArtifactDbSnapshot>;
  set(data: Record<string, unknown>): Promise<void>;
  acquire(options: { readonly holder: string; readonly ttlMs?: number }): Promise<{ readonly acquired: boolean }>;
  onSnapshot(next: (snapshot: ArtifactDbSnapshot) => void, error?: (error: unknown) => void): () => void;
};

/** The `db` capability, as far as this transport needs it. */
export type ArtifactDb = {
  doc(path: string): ArtifactDbDocument;
};

/** Author ids to display names; the page backs it with `user.profiles`. */
export type ArtifactDbNameResolver = (ids: readonly string[]) => Promise<Readonly<Record<string, string | undefined>>>;

export type ArtifactDbOptions = {
  readonly storageKey: string;
  readonly template: string;
  readonly resolveNames?: ArtifactDbNameResolver;
};

// --------------------------------------------------------------- doc paths

/**
 * A segment may hold letters, digits and `_ - . ~ : @ +`, at most 200 bytes,
 * and a document path is at most 1000 bytes. base64url covers every input byte
 * with allowed characters, and `~` separates the two inputs because that
 * alphabet has none. The result is split over 200-character segments; an odd
 * count gets one more, so the collection path stays odd and the documents
 * below it even. Together that leaves four segments of room, about 600 bytes
 * of input; a longer pair is folded into a digest, so its path still fits.
 */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const ROOT = 'dpk-drafts';
const SEGMENT_CHARS = 200;
const SEGMENTS = 4;
const PAD = '~';

const base64Url = (value: string): string => {
  const bytes = new TextEncoder().encode(value);
  let encoded = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    encoded += ALPHABET.charAt(first >> 2);
    encoded += ALPHABET.charAt(((first & 0b11) << 4) | ((second ?? 0) >> 4));
    if (second !== undefined) encoded += ALPHABET.charAt(((second & 0b1111) << 2) | ((third ?? 0) >> 6));
    if (third !== undefined) encoded += ALPHABET.charAt(third & 0b111111);
  }
  return encoded;
};

/**
 * A 128-bit digest in base64url, for a pair too long to spell out: the path
 * has a byte budget, so an injective encoding cannot cover every length. Only
 * a pair past that budget is folded, and the fold is deterministic.
 */
const digest = (value: string): string => {
  const bytes = new TextEncoder().encode(value);
  const lanes = [0x811c9dc5, 0x1000193, 0x9e3779b1, 0x85ebca77];
  for (const byte of bytes) {
    for (let lane = 0; lane < lanes.length; lane += 1) {
      const mixed = ((lanes[lane] ?? 0) ^ (byte + lane * 0x9e37)) >>> 0;
      lanes[lane] = Math.imul(mixed, 0x01000193) >>> 0;
    }
  }
  let encoded = '';
  for (const lane of lanes) {
    for (let shift = 0; shift < 32; shift += 6) {
      encoded += ALPHABET.charAt((lane >>> shift) & 0b111111);
    }
  }
  return encoded;
};

const collectionPath = (storageKey: string, template: string): string => {
  // The leading `x` keeps a lone segment from reading as `.`, which the grammar refuses.
  const spellOut = `x${base64Url(storageKey)}${PAD}${base64Url(template)}`;
  const encoded = spellOut.length > SEGMENT_CHARS * SEGMENTS ? `h${digest(spellOut)}` : spellOut;
  // Two segments at least: the collection path must be odd and the document below it even.
  const width = Math.min(SEGMENT_CHARS, Math.max(1, Math.ceil(encoded.length / 2)));
  const segments: string[] = [];
  for (let index = 0; index < encoded.length; index += width) {
    segments.push(encoded.slice(index, index + width));
  }
  if (segments.length % 2 === 1) segments.push(PAD);
  return [ROOT, ...segments].join('/');
};

// -------------------------------------------------------------------- log

const META_ID = 'meta';
const HEAD_ID = 'head';
const CHUNK_BYTES = 192 * 1024;
const MAX_CHUNKS = 4096;
const LEASE_TTL_MS = 5000;
const LEASE_TRIES = 5;
const LEASE_FIRST_MS = 20;
const LEASE_MAX_MS = 320;

const chunkId = (index: number): string => `chunk-${String(index).padStart(4, '0')}`;

type StoredAppend = {
  readonly seq: number;
  readonly kind: 'append';
  readonly action: DraftAction;
  readonly author: { readonly id: string };
};
type StoredRemove = { readonly seq: number; readonly kind: 'remove'; readonly id: string };
type StoredClear = { readonly seq: number; readonly kind: 'clear'; readonly upTo: string };
type StoredOp = StoredAppend | StoredRemove | StoredClear;

type Meta = { readonly chunks: number; readonly nextSeq: number };
type LogState = {
  readonly ops: readonly StoredOp[];
  readonly chunks: readonly (readonly StoredOp[])[];
  readonly nextSeq: number;
};
type Plan = { readonly ops: readonly StoredOp[]; readonly nextSeq: number };
type Entry = { readonly action: DraftAction; readonly authorId: string; readonly seq: number };

const actionSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  type: v.pipe(v.string(), v.minLength(1)),
  target: v.object({
    type: v.pipe(v.string(), v.minLength(1)),
    id: v.pipe(v.string(), v.minLength(1)),
  }),
  payload: v.unknown(),
  note: v.exactOptional(v.string()),
  createdAt: v.pipe(v.string(), v.minLength(1)),
});

const storedOpSchema = v.variant('kind', [
  v.object({
    seq: v.pipe(v.number(), v.integer(), v.minValue(1)),
    kind: v.literal('append'),
    action: actionSchema,
    author: v.object({ id: v.pipe(v.string(), v.minLength(1)) }),
  }),
  v.object({
    seq: v.pipe(v.number(), v.integer(), v.minValue(1)),
    kind: v.literal('remove'),
    id: v.pipe(v.string(), v.minLength(1)),
  }),
  v.object({
    seq: v.pipe(v.number(), v.integer(), v.minValue(1)),
    kind: v.literal('clear'),
    upTo: v.string(),
  }),
]);

const metaSchema = v.object({
  chunks: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(MAX_CHUNKS)),
  nextSeq: v.pipe(v.number(), v.integer(), v.minValue(1)),
});
const chunkSchema = v.object({ ops: v.array(storedOpSchema) });
const dbErrorSchema = v.object({ code: v.string(), message: v.string() });

/** Codes the store keeps refusing: a retry cannot make them succeed. */
const NON_RETRYABLE = new Set([
  'invalid_argument',
  'quota_exceeded',
  'revoked',
  'not_granted',
  'capability_disabled',
  'capability_removed',
  'transform_error',
]);

const readMeta = (snapshot: ArtifactDbSnapshot): Meta => {
  const parsed = v.safeParse(metaSchema, snapshot.exists ? snapshot.data() : undefined);
  return parsed.success ? parsed.output : { chunks: 0, nextSeq: 1 };
};

const readChunk = (snapshot: ArtifactDbSnapshot): readonly StoredOp[] => {
  const parsed = v.safeParse(chunkSchema, snapshot.exists ? snapshot.data() : undefined);
  return parsed.success ? parsed.output.ops : [];
};

const copyAction = (action: DraftAction): DraftAction => ({
  id: action.id,
  type: action.type,
  target: { type: action.target.type, id: action.target.id },
  payload: action.payload,
  ...(action.note === undefined ? {} : { note: action.note }),
  createdAt: action.createdAt,
});

/**
 * What the log holds now: its live entries in order, and the highest sequence
 * number it has used (which the next op continues from).
 */
const materialize = (ops: readonly StoredOp[]): { readonly entries: readonly Entry[]; readonly high: number } => {
  let entries: Entry[] = [];
  let high = 0;
  for (const op of ops) {
    high = Math.max(high, op.seq);
    if (op.kind === 'append') {
      if (!entries.some((entry) => entry.action.id === op.action.id)) {
        entries.push({ action: op.action, authorId: op.author.id, seq: op.seq });
      }
    } else if (op.kind === 'remove') {
      entries = entries.filter((entry) => entry.action.id !== op.id);
    } else {
      const upTo = Number(op.upTo);
      if (Number.isFinite(upTo)) entries = entries.filter((entry) => entry.seq > upTo);
    }
  }
  return { entries, high };
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** A store refusal that a retry cannot change, in the shape `serveDraftSync` reads. */
const asRejection = (error: unknown): unknown => {
  const parsed = v.safeParse(dbErrorSchema, error);
  if (!parsed.success || !NON_RETRYABLE.has(parsed.output.code)) return error;
  return { retryable: false, reason: parsed.output.message };
};

/** A `Transport` over one draft log in `db`, with `self` as the author of every append. */
export const artifactDb = (db: ArtifactDb, self: Author, options: ArtifactDbOptions): Transport => {
  const root = collectionPath(options.storageKey, options.template);
  const doc = (id: string): ArtifactDbDocument => db.doc(`${root}/${id}`);
  const meta = doc(META_ID);
  const head = doc(HEAD_ID);
  // Two tabs of one reader must not count as one holder, or each would take the other's lease.
  const holder = `${self.id}~${Math.random().toString(36).slice(2)}`;
  /** One push at a time, so this transport never queues behind itself. */
  let turn: Promise<unknown> = Promise.resolve();

  const bytes = (value: unknown): number => {
    try {
      return new TextEncoder().encode(JSON.stringify(value)).length;
    } catch {
      return Number.POSITIVE_INFINITY;
    }
  };

  const readLog = async (): Promise<LogState> => {
    const current = readMeta(await meta.get());
    const bodies = await Promise.all(
      Array.from({ length: current.chunks }, (_, index) => doc(chunkId(index)).get().then(readChunk)),
    );
    let high = 0;
    for (const body of bodies) for (const op of body) high = Math.max(high, op.seq);
    return { ops: bodies.flat(), chunks: bodies, nextSeq: Math.max(current.nextSeq, high + 1) };
  };

  /** Takes the lease, or gives up: another reader is writing this log. */
  const takeLease = async (): Promise<void> => {
    let delay = LEASE_FIRST_MS;
    for (let attempt = 0; attempt < LEASE_TRIES; attempt += 1) {
      if ((await head.acquire({ holder, ttlMs: LEASE_TTL_MS })).acquired) return;
      if (attempt === LEASE_TRIES - 1) break;
      await sleep(delay);
      delay = Math.min(delay * 2, LEASE_MAX_MS);
    }
    throw new Error('another reader is writing the shared draft; try again');
  };

  /** The ops of this push the log does not hold yet, with the next sequence numbers. */
  const plan = (state: LogState, ops: readonly LocalOp[]): Plan => {
    let rows: { readonly id: string; readonly seq: number }[] = [];
    // Every action id ever appended, live or not: an append is taken once.
    const taken = new Set<string>();
    let high = 0;
    for (const op of state.ops) {
      high = Math.max(high, op.seq);
      if (op.kind === 'append') {
        taken.add(op.action.id);
        if (!rows.some((row) => row.id === op.action.id)) rows.push({ id: op.action.id, seq: op.seq });
      } else if (op.kind === 'remove') {
        rows = rows.filter((row) => row.id !== op.id);
      } else {
        const upTo = Number(op.upTo);
        if (Number.isFinite(upTo)) rows = rows.filter((row) => row.seq > upTo);
      }
    }

    let nextSeq = Math.max(state.nextSeq, high + 1);
    const startSeq = nextSeq;
    const planned: StoredOp[] = [];
    for (const op of ops) {
      if (op.kind === 'append') {
        // A retried push after a lost answer appends the action once.
        if (taken.has(op.action.id)) continue;
        taken.add(op.action.id);
        const stored: StoredAppend = {
          seq: nextSeq,
          kind: 'append',
          action: copyAction(op.action),
          author: { id: self.id },
        };
        nextSeq += 1;
        rows.push({ id: stored.action.id, seq: stored.seq });
        planned.push(stored);
      } else if (op.kind === 'remove') {
        // The server ignores a remove of an action that is not there.
        if (!rows.some((row) => row.id === op.id)) continue;
        rows = rows.filter((row) => row.id !== op.id);
        planned.push({ seq: nextSeq, kind: 'remove', id: op.id });
        nextSeq += 1;
      } else {
        const upTo = Number(op.upTo);
        if (!Number.isInteger(upTo) || upTo < 0 || upTo > high) continue;
        rows = rows.filter((row) => row.seq > upTo);
        planned.push({ seq: nextSeq, kind: 'clear', upTo: String(upTo) });
        nextSeq += 1;
      }
    }
    return { ops: planned, nextSeq: Math.max(startSeq, nextSeq) };
  };

  const writeLog = async (state: LogState, planned: Plan): Promise<void> => {
    if (planned.ops.length === 0) return;
    const chunks: StoredOp[][] = state.chunks.map((chunk) => [...chunk]);
    if (chunks.length === 0) chunks.push([]);
    // Only the tail grows; the chunks before it are left alone.
    const firstChanged = chunks.length - 1;
    let tailBytes = bytes({ ops: chunks[firstChanged] ?? [] });
    for (const op of planned.ops) {
      const opBytes = bytes(op) + 1;
      const tail = chunks[chunks.length - 1] ?? [];
      if (tail.length > 0 && tailBytes + opBytes > CHUNK_BYTES) {
        chunks.push([op]);
        tailBytes = opBytes + 16;
      } else {
        tail.push(op);
        chunks[chunks.length - 1] = tail;
        tailBytes += opBytes;
      }
    }
    await Promise.all(
      chunks.slice(firstChanged).map((body, offset) => doc(chunkId(firstChanged + offset)).set({ ops: body })),
    );
    await meta.set({ chunks: chunks.length, nextSeq: planned.nextSeq });
  };

  const namesFor = async (ids: readonly string[]): Promise<Readonly<Record<string, string>>> => {
    const resolver = options.resolveNames;
    const unique = [...new Set(ids)];
    if (resolver === undefined || unique.length === 0) return {};
    try {
      const resolved = await resolver(unique);
      const names: Record<string, string> = {};
      for (const id of unique) {
        const name = resolved[id];
        if (typeof name === 'string' && name !== '') names[id] = name;
      }
      return names;
    } catch {
      // A name is decoration: the draft must not wait on it.
      return {};
    }
  };

  const snapshotOf = async (
    state: LogState,
  ): Promise<{
    readonly seq: number;
    readonly cursor: Cursor;
    readonly actions: readonly SyncedAction[];
  }> => {
    const { entries, high } = materialize(state.ops);
    const names = await namesFor(entries.map((entry) => entry.authorId));
    return {
      seq: high,
      cursor: String(high),
      actions: entries.map((entry) => {
        const name = names[entry.authorId];
        const author: Author = name === undefined ? { id: entry.authorId } : { id: entry.authorId, name };
        return { ...entry.action, author };
      }),
    };
  };

  /** Listeners to wake after this transport writes, its own echo included. */
  const wakeLocal = new Set<() => void>();

  const listen: Transport['listen'] = (cursor, onUpdate, onError) => {
    let stopped = false;
    let running = false;
    let scheduled = true;
    let delivered: number | null = null;
    if (cursor !== undefined) {
      const parsed = Number(cursor);
      if (Number.isFinite(parsed)) delivered = parsed;
    }

    const flush = async (): Promise<void> => {
      if (running || stopped) return;
      running = true;
      try {
        while (scheduled && !stopped) {
          scheduled = false;
          const snapshot = await snapshotOf(await readLog());
          if (stopped) return;
          // Never older than what this listener already delivered.
          if (delivered !== null && snapshot.seq <= delivered) continue;
          delivered = snapshot.seq;
          onUpdate({ kind: 'snapshot', cursor: snapshot.cursor, actions: snapshot.actions });
        }
      } catch (error) {
        if (!stopped) onError(error);
      } finally {
        running = false;
      }
    };

    const notify = (): void => {
      scheduled = true;
      void flush();
    };

    const unsubscribe = meta.onSnapshot(notify, (error) => {
      if (!stopped) onError(error);
    });
    wakeLocal.add(notify);
    void flush();

    return () => {
      stopped = true;
      wakeLocal.delete(notify);
      unsubscribe();
    };
  };

  const push: Transport['push'] = (ops) => {
    if (ops.length === 0) return Promise.resolve();
    const result = turn.then(async () => {
      try {
        await takeLease();
        const state = await readLog();
        await writeLog(state, plan(state, ops));
      } catch (error) {
        throw asRejection(error);
      } finally {
        // The store may not echo this write back (the listener is offline, or
        // the answer was lost after it applied): read the log here too.
        for (const notify of wakeLocal) notify();
      }
    });
    turn = result.catch(() => undefined);
    // Nothing to answer: the listener delivers the result.
    return result;
  };

  return { listen, push, countsChanges: false };
};
