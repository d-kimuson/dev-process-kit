import { describe, expect, it } from 'vitest';

import type { DraftAction } from '../types';

import {
  artifactDb,
  type ArtifactDb,
  type ArtifactDbDocument,
  type ArtifactDbNameResolver,
  type ArtifactDbSnapshot,
} from './artifact-db';
import {
  SYNC_PROTOCOL,
  SYNC_REQUEST_EVENT,
  type LocalOp,
  type RemoteUpdate,
  type SyncHost,
  type SyncSession,
} from './protocol';
import { serveDraftSync } from './serve';
import { MemoryStorageLike } from './testing';

// ------------------------------------------------------------------- the fake

type Body = Record<string, unknown>;
type Rejection = { readonly code: string; readonly message: string };
type Waiter = { readonly next: (snapshot: ArtifactDbSnapshot) => void };

const PATH_SEGMENT = /^[A-Za-z0-9_\-.:@+~]+$/;
const MAX_DOCUMENT_BYTES = 256 * 1024;

/**
 * The `db` subset this transport uses, in memory: documents, last-writer-wins
 * writes, snapshots that follow them, and short leases that renew for the same
 * holder and expire on their own. It refuses the paths and documents the store
 * refuses, and can be told to be busy, to refuse a write, or to lose an answer.
 */
class FakeArtifactDb implements ArtifactDb {
  readonly docs = new Map<string, Body>();
  /** Every path a ref was made for, in order. */
  readonly paths: string[] = [];
  /** An `acquire` on this path reports busy this many more times. */
  readonly busy = new Map<string, number>();
  /** A `set` on this path rejects with this once. */
  readonly rejectOnce = new Map<string, Rejection>();
  /** A `set` on this path applies, then the call rejects as a lost answer. */
  readonly loseAnswer = new Set<string>();
  /** Shortest lease this store grants, so contention resolves quickly in tests. */
  leaseMs = 30;
  largest = 0;
  readonly #listeners = new Map<string, Set<Waiter>>();
  #leases = new Map<string, { readonly holder: string; readonly until: number }>();

  doc(path: string): ArtifactDbDocument {
    this.checkPath(path);
    this.paths.push(path);
    return {
      get: async () => this.snapshot(path),
      set: async (data) => {
        const rejection = this.rejectOnce.get(path);
        if (rejection !== undefined) {
          this.rejectOnce.delete(path);
          throw rejection;
        }
        const body: Body = JSON.parse(JSON.stringify(data));
        this.largest = Math.max(this.largest, new TextEncoder().encode(JSON.stringify(body)).length);
        this.docs.set(path, body);
        // A lost answer: the write landed and everyone else sees it; only the
        // caller's promise rejects, as when the reply never arrives.
        this.deliver(path);
        if (this.loseAnswer.delete(path)) throw new Error('the answer was lost');
      },
      acquire: async ({ holder, ttlMs }) => {
        const now = Date.now();
        const current = this.#leases.get(path);
        if (current !== undefined && current.until > now && current.holder !== holder) {
          return { acquired: false };
        }
        const remaining = this.busy.get(path) ?? 0;
        if (remaining > 0) {
          this.busy.set(path, remaining - 1);
          // Someone else holds it: a short lease, so a later attempt can win.
          this.#leases.set(path, { holder: 'someone-else', until: now + this.leaseMs });
          return { acquired: false };
        }
        this.#leases.set(path, { holder, until: now + Math.min(ttlMs ?? 30_000, this.leaseMs) });
        return { acquired: true };
      },
      onSnapshot: (next) => {
        const waiter: Waiter = { next };
        const listeners = this.#listeners.get(path) ?? new Set<Waiter>();
        listeners.add(waiter);
        this.#listeners.set(path, listeners);
        setTimeout(() => next(this.snapshot(path)), 0);
        return () => listeners.delete(waiter);
      },
    };
  }

  /** The collections the transport addressed, in order. */
  collections(): string[] {
    return [...new Set(this.paths.map((path) => path.slice(0, path.lastIndexOf('/'))))];
  }

  pathEndingWith(id: string): string {
    const found = [...new Set(this.paths)].find((path) => path.endsWith(`/${id}`));
    if (found === undefined) throw new Error(`no ref ending in ${id}`);
    return found;
  }

  chunkPaths(): string[] {
    const root = this.collections()[0];
    if (root === undefined) return [];
    return [...this.docs.keys()].filter((path) => path.startsWith(`${root}/chunk-`)).sort();
  }

  snapshot(path: string): ArtifactDbSnapshot {
    const body = this.docs.get(path);
    return {
      exists: body !== undefined,
      data: () => (body === undefined ? undefined : (JSON.parse(JSON.stringify(body)) as Body)),
    };
  }

  deliver(path: string): void {
    for (const waiter of this.#listeners.get(path) ?? []) waiter.next(this.snapshot(path));
  }

  private checkPath(path: string): void {
    const segments = path.split('/');
    if (segments.length % 2 !== 0) throw new TypeError(`odd document path: ${path}`);
    if (segments.length > 16) throw new TypeError(`too many segments: ${path}`);
    if (new TextEncoder().encode(path).length > 1000) throw new TypeError(`path too long: ${path}`);
    for (const segment of segments) {
      if (!PATH_SEGMENT.test(segment)) throw new TypeError(`bad segment "${segment}" in ${path}`);
      if (new TextEncoder().encode(segment).length > 200) throw new TypeError(`segment too long in ${path}`);
    }
  }
}

// ------------------------------------------------------------------- helpers

const action = (id: string, size = 0): DraftAction => ({
  id,
  type: 'ADD_TODO',
  target: { type: 'page', id: 'task-board' },
  payload: { id, title: size === 0 ? id : 'x'.repeat(size) },
  createdAt: '2026-11-02T00:00:00.000Z',
});
const append = (id: string, size = 0): LocalOp => ({ kind: 'append', action: action(id, size) });

const waitUntil = async (predicate: () => boolean, label: string): Promise<void> => {
  const deadline = Date.now() + 5000;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`timed out: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
};

/** Lets a turn's worth of queued work run. */
const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 6; turn += 1) await new Promise((resolve) => setTimeout(resolve, 3));
};

const openListener = (transport: ReturnType<typeof artifactDb>, cursor?: string) => {
  const updates: RemoteUpdate[] = [];
  const errors: unknown[] = [];
  const stop = transport.listen(
    cursor,
    (update) => updates.push(update),
    (error) => errors.push(error),
  );
  const actions = () => {
    const update = updates.at(-1);
    return update?.kind === 'snapshot' ? update.actions : [];
  };
  return { updates, errors, stop, actions, cursor: () => updates.at(-1)?.cursor };
};

/** A reader as `serveDraftSync` would serve one, over this transport. */
const openReader = (db: FakeArtifactDb, selfId: string, options: { resolveNames?: ArtifactDbNameResolver } = {}) => {
  const target = new EventTarget();
  serveDraftSync({
    self: { id: selfId },
    transport: (context) => artifactDb(db, { id: selfId }, { ...context, ...options }),
    target,
    storage: new MemoryStorageLike(),
    retry: { baseMs: 1, maxMs: 4 },
    wake: () => () => {},
  });
  const updates: RemoteUpdate[] = [];
  const statuses: string[] = [];
  let host: SyncHost | undefined;
  const ask = (): void => {
    target.dispatchEvent(
      new CustomEvent(SYNC_REQUEST_EVENT, {
        detail: {
          protocol: SYNC_PROTOCOL,
          storageKey: 'board',
          template: 'task-board',
          connect: (candidate: SyncHost) => (host = candidate),
        },
      }),
    );
  };
  ask();
  if (host === undefined) throw new Error('no host answered');
  const session: SyncSession = host.open({
    receive: (update) => updates.push(update),
    status: (status) => statuses.push(status),
  });
  /** `id:authorId:authorName` for each action the reader sees. */
  const seen = () => {
    const update = updates.at(-1);
    if (update?.kind !== 'snapshot') return [];
    return update.actions.map((item) => `${item.id}:${item.author?.id ?? ''}:${item.author?.name ?? ''}`);
  };
  const ids = () => seen().map((line) => line.slice(0, line.indexOf(':')));
  const cursor = () => updates.at(-1)?.cursor;
  return { session, updates, statuses, seen, ids, cursor };
};

// --------------------------------------------------------------------- tests

describe('artifactDb', () => {
  it('says the review counts none of the draft changes', () => {
    const transport = artifactDb(new FakeArtifactDb(), { id: 'a' }, { storageKey: 'page', template: 'plain' });
    expect(transport.countsChanges).toBe(false);
  });

  it('spells any storage key and template into distinct, valid document paths', async () => {
    const db = new FakeArtifactDb();
    const pairs: [string, string][] = [
      ['page', 'task-board'],
      ['a/b', 'task-board'],
      ['a~b', 'task-board'],
      ['page', 'plain'],
      ['', ''],
      ['x'.repeat(900), 'y'.repeat(900)],
      ['日本語のキー', 'task-board'],
    ];
    const roots = new Set<string>();
    for (const [storageKey, template] of pairs) {
      const listener = openListener(artifactDb(db, { id: 'a' }, { storageKey, template }));
      await waitUntil(() => listener.updates.length > 0, `snapshot for ${storageKey.length} / ${template.length}`);
      expect(listener.updates[0]).toEqual({ kind: 'snapshot', cursor: '0', actions: [] });
      listener.stop();
    }
    // Every pair gets its own collection, and every document the fake accepted
    // is a path the store's grammar allows (it throws otherwise).
    for (const path of db.paths) roots.add(path.slice(0, path.lastIndexOf('/')));
    expect(roots.size).toBe(pairs.length);
    expect(db.paths.every((path) => path.split('/').length % 2 === 0)).toBe(true);
  });

  it('converges readers after appends, a remove, and a clear racing another reader', async () => {
    const db = new FakeArtifactDb();
    const alice = openReader(db, 'alice');
    const bob = openReader(db, 'bob');
    await waitUntil(() => alice.updates.length > 0 && bob.updates.length > 0, 'first snapshots');

    alice.session.push([append('a1')]);
    await waitUntil(() => bob.ids().includes('a1'), 'bob sees a1');
    bob.session.push([append('b1')]);
    await waitUntil(() => alice.ids().includes('b1'), 'alice sees b1');

    alice.session.push([{ kind: 'remove', id: 'b1' }]);
    await waitUntil(() => !bob.ids().includes('b1'), 'the remove reaches bob');

    // Alice clears what she saw; Bob appends while she decides.
    const atClear = alice.cursor();
    alice.session.push([{ kind: 'clear', upTo: atClear ?? '0' }]);
    bob.session.push([append('c1')]);
    await waitUntil(
      () => alice.session.pending.length === 0 && bob.session.pending.length === 0,
      'both readers settle their pushes',
    );
    await waitUntil(() => alice.seen().join() === bob.seen().join(), 'readers converge');

    expect(alice.seen()).toEqual(bob.seen());
    expect(alice.ids()).toContain('c1');
    expect(alice.ids()).not.toContain('a1');
  });

  it('does not duplicate an append when the store loses the answer mid-retry', async () => {
    const db = new FakeArtifactDb();
    const alice = openReader(db, 'alice');
    const bob = openReader(db, 'bob');
    await waitUntil(() => alice.updates.length > 0 && bob.updates.length > 0, 'first snapshots');

    // The store applies the meta write, then the answer is lost: the host retries.
    db.loseAnswer.add(db.pathEndingWith('meta'));
    alice.session.push([append('a1')]);
    await waitUntil(() => alice.session.pending.length === 0, 'the retried push settles');
    await waitUntil(() => bob.ids().includes('a1'), 'bob sees the single append');
    await settle();

    expect(alice.ids().filter((id) => id === 'a1')).toHaveLength(1);
    expect(bob.ids().filter((id) => id === 'a1')).toHaveLength(1);
  });

  it('appends a retried push once, after an answer it lost', async () => {
    const db = new FakeArtifactDb();
    const transport = artifactDb(db, { id: 'alice' }, { storageKey: 'page', template: 'task-board' });
    const listener = openListener(transport);
    await waitUntil(() => listener.updates.length > 0, 'snapshot');

    db.loseAnswer.add(db.pathEndingWith('meta'));
    await expect(transport.push([append('a1')], undefined)).rejects.toBeTruthy();
    // The store applied the op before the answer was lost; the retry must not add it again.
    await expect(transport.push([append('a1')], undefined)).resolves.toBeUndefined();
    await waitUntil(() => listener.actions().length === 1, 'one append');

    expect(listener.actions().map((item) => item.id)).toEqual(['a1']);
    listener.stop();
  });

  it('lands every op when a lease is busy for a while', async () => {
    const db = new FakeArtifactDb();
    const transport = artifactDb(db, { id: 'alice' }, { storageKey: 'page', template: 'task-board' });
    const listener = openListener(transport);
    await waitUntil(() => listener.updates.length > 0, 'snapshot');

    // Two attempts find the head busy; the third takes it.
    db.busy.set(db.pathEndingWith('head'), 2);
    await transport.push([append('a1'), append('a2')], undefined);
    await waitUntil(() => listener.actions().length === 2, 'both ops after the contention');

    expect(listener.actions().map((item) => item.id)).toEqual(['a1', 'a2']);
    listener.stop();
  });

  it('throws a retryable error when the lease stays busy', async () => {
    const db = new FakeArtifactDb();
    const transport = artifactDb(db, { id: 'alice' }, { storageKey: 'page', template: 'task-board' });
    const listener = openListener(transport);
    await waitUntil(() => listener.updates.length > 0, 'snapshot');

    db.busy.set(db.pathEndingWith('head'), Number.MAX_SAFE_INTEGER);
    await expect(transport.push([append('a1')], undefined)).rejects.toSatisfy(
      (error: unknown) => error !== null && typeof error === 'object' && !('retryable' in error),
    );
    expect(listener.actions()).toEqual([]);
    listener.stop();
  });

  it('throws a rejection a retry cannot fix for a store that keeps refusing', async () => {
    const db = new FakeArtifactDb();
    const transport = artifactDb(db, { id: 'alice' }, { storageKey: 'page', template: 'task-board' });
    const listener = openListener(transport);
    await waitUntil(() => listener.updates.length > 0, 'snapshot');

    // The head path is known before any write; the first push creates chunk-0000.
    const headPath = db.pathEndingWith('head');
    const chunkPath = `${headPath.slice(0, -'head'.length)}chunk-0000`;
    db.rejectOnce.set(chunkPath, { code: 'quota_exceeded', message: 'the artifact database is full' });
    await expect(transport.push([append('a1')], undefined)).rejects.toEqual({
      retryable: false,
      reason: 'the artifact database is full',
    });
    listener.stop();
  });

  it('stamps the author and resolves display names without storing them', async () => {
    const db = new FakeArtifactDb();
    const resolveNames: ArtifactDbNameResolver = async (wanted) =>
      Object.fromEntries(wanted.map((id) => [id, id === 'alice' ? 'Alice' : '']));
    const options = { storageKey: 'page', template: 'task-board', resolveNames };
    const alice = artifactDb(db, { id: 'alice' }, options);
    const bob = artifactDb(db, { id: 'bob' }, options);
    const listener = openListener(alice);
    await waitUntil(() => listener.updates.length > 0, 'snapshot');

    await alice.push([append('a1')], undefined);
    await bob.push([append('b1')], undefined);
    await waitUntil(() => listener.actions().length === 2, 'both authors');

    const authors = Object.fromEntries(listener.actions().map((item) => [item.id, item.author]));
    expect(authors).toEqual({ a1: { id: 'alice', name: 'Alice' }, b1: { id: 'bob' } });
    expect(JSON.stringify([...db.docs.values()])).not.toContain('Alice');
    listener.stop();
  });

  it('takes a clear up to the cursor and keeps later actions, ignoring an absent remove', async () => {
    const db = new FakeArtifactDb();
    const transport = artifactDb(db, { id: 'alice' }, { storageKey: 'page', template: 'task-board' });
    const listener = openListener(transport);
    await waitUntil(() => listener.updates.length > 0, 'snapshot');

    await transport.push([{ kind: 'remove', id: 'missing' }], undefined);
    await settle();
    expect(listener.updates).toHaveLength(1);

    await transport.push([append('a'), append('b'), append('c')], undefined);
    await waitUntil(() => listener.actions().length === 3, 'three appends');
    await transport.push([{ kind: 'clear', upTo: '2' }], undefined);
    await waitUntil(() => listener.actions().length === 1, 'the clear applied');
    expect(listener.actions().map((item) => item.id)).toEqual(['c']);
    listener.stop();
  });

  it('never delivers a snapshot older than the cursor it started from', async () => {
    const db = new FakeArtifactDb();
    const writer = artifactDb(db, { id: 'alice' }, { storageKey: 'page', template: 'task-board' });
    await writer.push([append('a'), append('b')], undefined);

    const seen = openListener(writer, '2');
    await settle();
    expect(seen.updates).toEqual([]);

    await writer.push([append('c')], undefined);
    await waitUntil(() => seen.updates.length === 1, 'the newer snapshot');
    expect(seen.updates[0]).toMatchObject({ kind: 'snapshot', cursor: '3' });
    seen.stop();
  });

  it('spreads the log over several documents and keeps going after the first fills', async () => {
    const db = new FakeArtifactDb();
    const transport = artifactDb(db, { id: 'alice' }, { storageKey: 'page', template: 'task-board' });
    const listener = openListener(transport);
    await waitUntil(() => listener.updates.length > 0, 'snapshot');

    const batch = Array.from({ length: 240 }, (_, index) => append(`a${index}`, 1200));
    await transport.push(batch, undefined);
    await waitUntil(() => listener.actions().length === batch.length, 'the whole first batch');
    expect(db.chunkPaths().length).toBeGreaterThan(1);

    await transport.push([append('later', 1200)], undefined);
    await waitUntil(() => listener.actions().length === batch.length + 1, 'an append after the split');
    expect(listener.actions().at(-1)?.id).toBe('later');
    expect(db.chunkPaths().length).toBeGreaterThan(1);
    expect(db.largest).toBeLessThanOrEqual(MAX_DOCUMENT_BYTES);
    listener.stop();
  });

  it('falls back to the ids alone when the name resolver fails', async () => {
    const db = new FakeArtifactDb();
    const transport = artifactDb(
      db,
      { id: 'alice' },
      {
        storageKey: 'page',
        template: 'task-board',
        resolveNames: async () => {
          throw new Error('profiles unavailable');
        },
      },
    );
    const listener = openListener(transport);
    await waitUntil(() => listener.updates.length > 0, 'snapshot');
    await transport.push([append('a1')], undefined);
    await waitUntil(() => listener.actions().length === 1, 'the append');
    expect(listener.actions()[0]?.author).toEqual({ id: 'alice' });
    expect(listener.errors).toEqual([]);
    listener.stop();
  });
});
