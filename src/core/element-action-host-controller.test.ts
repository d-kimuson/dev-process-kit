import type { ReactiveController } from 'lit';

import { describe, expect, it } from 'vitest';

import type { DraftAction } from './types';

import { ElementActionHost, type ElementActionHostElement } from './element-action-host-controller';

const doubling = (data: number, action: DraftAction): { readonly data: number; readonly title: string } | null =>
  action.type === 'DOUBLE' ? { data: data * 2, title: 'Double' } : null;

const actions = (...types: readonly string[]): readonly DraftAction[] =>
  types.map((type, index) => ({
    id: `a${index}`,
    type,
    target: { type: 'element', id: 'counter/value/x' },
    payload: {},
    createdAt: '2026-01-01T00:00:00.000Z',
  }));

const fakeHost = (): {
  readonly host: ElementActionHostElement;
  readonly announced: readonly string[];
  updates: () => number;
} => {
  const announced: string[] = [];
  let updates = 0;
  const host: ElementActionHostElement = {
    addController: (_controller: ReactiveController) => {},
    removeController: (_controller: ReactiveController) => {},
    requestUpdate: () => {
      updates += 1;
    },
    updateComplete: Promise.resolve(true),
    dispatchEvent: (event: Event) => {
      announced.push(event.type);
      return true;
    },
  };
  return { host, announced, updates: () => updates };
};

describe('ElementActionHost', () => {
  it('replays the actions it is given over the data its element holds', () => {
    const { host, updates } = fakeHost();
    const replayed: (number | null)[] = [];
    const controller = new ElementActionHost<number>(host, {
      targets: () => [],
      source: {
        base: () => 3,
        handle: doubling,
        onReplay: (replay) => replayed.push(replay.data),
      },
    });
    controller.actions = actions('DOUBLE');
    expect(controller.results).toEqual([{ id: 'a0', title: 'Double' }]);
    expect(replayed).toEqual([6]);
    expect(updates()).toBe(1);
  });

  it('asks for the data again on every replay, so a new base reaches the result', () => {
    const { host } = fakeHost();
    let base = 1;
    const controller = new ElementActionHost<number>(host, {
      targets: () => [],
      source: { base: () => base, handle: doubling },
    });
    controller.actions = actions('DOUBLE');
    base = 5;
    controller.replay();
    expect(controller.results).toEqual([{ id: 'a0', title: 'Double' }]);
    expect(controller.actions).toHaveLength(1);
  });

  it('reports every action as missing while the element has no data to replay onto', () => {
    const { host } = fakeHost();
    const controller = new ElementActionHost<number>(host, {
      targets: () => [],
      source: { base: () => null, handle: doubling },
    });
    controller.actions = actions('DOUBLE');
    expect(controller.results).toEqual([{ id: 'a0', title: 'DOUBLE', stale: 'target-missing' }]);
  });

  it('takes its comment targets as they are, and announces only a change of them', () => {
    const { host, announced } = fakeHost();
    let targets: readonly unknown[] = [{ value: 'element:c/value/1' }];
    const controller = new ElementActionHost(host, { targets: () => targets });
    controller.announce();
    controller.announce();
    expect(announced).toEqual(['dpk-comment-targets-change']);
    targets = [{ value: 'element:c/value/2' }];
    controller.announce();
    expect(announced).toHaveLength(2);
  });

  it('announces again after a reset, even when nothing changed', () => {
    const { host, announced } = fakeHost();
    const controller = new ElementActionHost(host, { targets: () => [] });
    controller.announce();
    controller.reset();
    controller.announce();
    expect(announced).toHaveLength(2);
  });
});
