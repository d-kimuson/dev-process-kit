import { describe, expect, it } from 'vitest';

import type { DraftAction } from './types';

import { elementActionTone, replayElementActions } from './replay';

type Counter = { readonly count: number };

const action = (id: string, type: string, value?: number): DraftAction => ({
  id,
  type,
  target: { type: 'element', id: 'counter/value/x' },
  payload: value === undefined ? {} : { value },
  createdAt: '2026-01-01T00:00:00.000Z',
});

const add: DraftAction = action('a1', 'ADD', 2);
const unsupported: DraftAction = action('a2', 'MULTIPLY', 3);
const missing: DraftAction = action('a3', 'ADD_TO_GONE', 1);
const violating: DraftAction = action('a4', 'ADD_NEGATIVE', 1);

const valueOf = (next: DraftAction): number => {
  const payload: unknown = next.payload;
  return typeof payload === 'object' && payload !== null && 'value' in payload && typeof payload.value === 'number'
    ? payload.value
    : 0;
};

const handle = (data: Counter, next: DraftAction) => {
  if (next.type === 'ADD') {
    const value = valueOf(next);
    return { data: { count: data.count + value }, title: 'Add', summary: `+${value}`, tone: 'update' as const };
  }
  if (next.type === 'ADD_TO_GONE') return { stale: 'target-missing' as const, title: 'Add' };
  if (next.type === 'ADD_NEGATIVE') return { stale: 'constraint-violated' as const, title: 'Add' };
  return null;
};

describe('replayElementActions', () => {
  it('applies the actions in order, each to the data the one before left', () => {
    const replayed = replayElementActions({ count: 1 }, [add, action('a5', 'ADD', 4)], handle);
    expect(replayed.data).toEqual({ count: 7 });
    expect(replayed.results).toEqual([
      { id: 'a1', title: 'Add', summary: '+2', tone: 'update' },
      { id: 'a5', title: 'Add', summary: '+4', tone: 'update' },
    ]);
  });

  it('reports an action its handler does not take as an unsupported type', () => {
    const replayed = replayElementActions({ count: 1 }, [unsupported], handle);
    expect(replayed.data).toEqual({ count: 1 });
    expect(replayed.results).toEqual([{ id: 'a2', title: 'MULTIPLY', stale: 'unsupported-action-type' }]);
  });

  it('reports why a stale action does not apply, and carries on with the ones after it', () => {
    const replayed = replayElementActions({ count: 1 }, [missing, violating, add], handle);
    expect(replayed.data).toEqual({ count: 3 });
    expect(replayed.results).toEqual([
      { id: 'a3', title: 'Add', stale: 'target-missing' },
      { id: 'a4', title: 'Add', stale: 'constraint-violated' },
      { id: 'a1', title: 'Add', summary: '+2', tone: 'update' },
    ]);
  });

  it('reports every action as a missing target when there is no data to replay onto', () => {
    const asked: string[] = [];
    const replayed = replayElementActions<Counter>(null, [add, unsupported], (data, next) => {
      asked.push(next.id);
      return handle(data, next);
    });
    expect(replayed.data).toBeNull();
    expect(asked).toEqual([]);
    expect(replayed.results).toEqual([
      { id: 'a1', title: 'ADD', stale: 'target-missing' },
      { id: 'a2', title: 'MULTIPLY', stale: 'target-missing' },
    ]);
  });

  it('leaves out the tone and summary an applied step does not state', () => {
    const replayed = replayElementActions({ count: 0 }, [add], (data) => ({ data, title: 'Keep' }));
    expect(replayed.results).toEqual([{ id: 'a1', title: 'Keep' }]);
  });
});

describe('elementActionTone', () => {
  it('maps the comment tone a description may carry to a result tone', () => {
    expect(elementActionTone('comment')).toBe('meta');
    expect(elementActionTone('create')).toBe('create');
  });
});
