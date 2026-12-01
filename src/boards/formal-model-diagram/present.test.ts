import { describe, expect, it } from 'vitest';

import { formalModelMessages } from './messages';
import { parseFormalModel, type FormalModelData } from './model';
import {
  accessOf,
  crossInvariants,
  currentPane,
  kindLabel,
  localInvariants,
  machineMeta,
  nextPane,
  panesOf,
  statelessVariables,
  targetsOf,
  targetSegments,
  touchedVariables,
  variableGroups,
  visibleModel,
} from './present';

const raw = {
  module: { name: 'lending' },
  groups: [
    { id: 'catalog', label: '蔵書' },
    { id: 'empty', label: '空' },
  ],
  variables: [
    {
      id: 'books',
      group: 'catalog',
      label: '蔵書',
      signature: 'BookId -> Book',
      tags: ['catalog'],
      fields: [{ name: 'id', type: 'BookId', key: true }],
    },
    {
      id: 'members',
      label: '会員',
      signature: 'MemberId -> Member',
      tags: ['people'],
      fields: [{ name: 'id', type: 'MemberId', key: true }],
    },
    {
      id: 'loans',
      label: '貸出',
      signature: 'LoanId -> Loan',
      tags: ['loan'],
      fields: [{ name: 'bookId', type: 'BookId', ref: 'books.id' }],
    },
  ],
  actions: [
    {
      id: 'lend',
      kind: 'step',
      params: 'bookId: BookId',
      tags: ['loan'],
      guards: [{ key: 'available', target: 'books', label: '貸出可能' }],
      effects: [
        { key: 'status', target: 'books', label: '貸出中にする' },
        { key: 'add', target: 'loans', label: '貸出を作る' },
      ],
    },
    {
      id: 'join',
      kind: 'step',
      tags: ['people'],
      guards: [{ key: 'new', target: 'members', label: '未登録' }],
      effects: [{ key: 'add', target: 'members', label: '会員を足す' }],
    },
  ],
  invariants: [
    { id: 'one', title: '本の状態は 1 つ', scope: 'local', refs: ['books'], tags: ['catalog'] },
    { id: 'cross', title: '貸出の本は蔵書', scope: 'cross', refs: ['loans.bookId', 'books.id'], tags: ['loan'] },
  ],
  machines: [
    {
      id: 'loan',
      name: '貸出の状態',
      variable: 'loans',
      states: [
        { id: 'a', name: '貸出可能', kind: 'initial' },
        { id: 'b', name: '貸出中' },
      ],
      transitions: [{ id: 't', from: 'a', to: 'b', title: '貸す' }],
    },
  ],
};

const data = (): FormalModelData => parseFormalModel(raw);
const m = formalModelMessages('en');

describe('panes', () => {
  it('offers States only with a machine and Code only with source', () => {
    expect(panesOf(data())).toEqual(['model', 'states']);
    expect(panesOf({ ...data(), machines: [], code: null })).toEqual(['model']);
    expect(panesOf({ ...data(), code: { text: 'x', filename: null, language: 'quint' } })).toEqual([
      'model',
      'states',
      'code',
    ]);
  });

  it('falls back to a pane that exists', () => {
    expect(currentPane(['model', 'states'], 'states')).toBe('states');
    expect(currentPane(['model'], 'states')).toBe('model');
    expect(currentPane(['model', 'code'], 'code')).toBe('code');
  });

  it('cycles within the offered panes only', () => {
    expect(nextPane('ArrowRight', 'model', ['model', 'states'])).toBe('states');
    expect(nextPane('ArrowRight', 'states', ['model', 'states'])).toBe('model');
    expect(nextPane('ArrowLeft', 'model', ['model', 'states'])).toBe('states');
    expect(nextPane('Home', 'states', ['model', 'states', 'code'])).toBe('model');
    expect(nextPane('End', 'model', ['model', 'states', 'code'])).toBe('code');
    expect(nextPane('a', 'model', ['model'])).toBeNull();
  });
});

describe('variableGroups', () => {
  it('puts each group in declared order, then the ungrouped variables, and skips an empty group', () => {
    const groups = variableGroups(data());
    expect(groups.map((entry) => [entry.group?.id ?? null, entry.variables.map((variable) => variable.id)])).toEqual([
      ['catalog', ['books']],
      [null, ['members', 'loans']],
    ]);
  });
});

describe('invariants', () => {
  it('splits local invariants per variable and cross ones apart', () => {
    expect(localInvariants(data(), 'books').map((invariant) => invariant.id)).toEqual(['one']);
    expect(localInvariants(data(), 'members')).toEqual([]);
    expect(crossInvariants(data()).map((invariant) => invariant.id)).toEqual(['cross']);
  });
});

describe('accessOf', () => {
  it('marks a field read by a guard, written by an effect, or both', () => {
    expect([...accessOf(data(), 'lend')]).toEqual([
      ['books', 'RW'],
      ['loans', 'W'],
    ]);
    expect([...accessOf(data(), 'join')]).toEqual([['members', 'RW']]);
    expect(accessOf(data(), 'ghost').size).toBe(0);
  });

  it('names the variables an action touches', () => {
    expect([...touchedVariables(data(), 'lend')].sort()).toEqual(['books', 'loans']);
  });
});

describe('statelessVariables', () => {
  it('lists the variables no machine draws', () => {
    expect(statelessVariables(data()).map((variable) => variable.id)).toEqual(['books', 'members']);
  });
});

describe('machineMeta', () => {
  it('lists the variable, the initial and the terminal states', () => {
    expect(machineMeta(data().machines[0]!)).toEqual({ variables: ['loans'], initial: ['貸出可能'], terminal: [] });
  });
});

describe('visibleModel', () => {
  it('keeps everything while no tag is active', () => {
    const visible = visibleModel(data(), { active: [], match: 'all' });
    expect(visible.variables).toHaveLength(3);
  });

  it('hides what does not carry the active tags', () => {
    const visible = visibleModel(data(), { active: ['loan'], match: 'all' });
    expect(visible.variables.map((variable) => variable.id)).toEqual(['loans']);
    expect(visible.actions.map((action) => action.id)).toEqual(['lend']);
    expect(visible.invariants.map((invariant) => invariant.id)).toEqual(['cross']);
  });

  it('never leaves the reader with an empty model', () => {
    const visible = visibleModel(data(), { active: ['nothing'], match: 'all' });
    expect(visible.variables).toHaveLength(3);
    expect(visible.actions).toHaveLength(2);
  });
});

describe('targetsOf', () => {
  it('names every commentable part, and never a state or transition (the nested board owns those)', () => {
    const targets = targetsOf(data(), m);
    const values = targets.map((target) => `${target.kind}/${targetSegments(target).join('/')}`);
    expect(values).toEqual([
      'group/catalog',
      'var/books',
      'field/books/id',
      'var/members',
      'field/members/id',
      'var/loans',
      'field/loans/bookId',
      'invariant/one',
      'invariant/cross',
      'action/lend',
      'guard/lend/available',
      'effect/lend/status',
      'effect/lend/add',
      'action/join',
      'guard/join/new',
      'effect/join/add',
      'machine/loan',
    ]);
    expect(values.some((value) => value.startsWith('node/') || value.startsWith('edge/'))).toBe(false);
  });

  it('labels an access with its action, the word and the sentence', () => {
    const targets = targetsOf(data(), m);
    const guard = targets.find((target) => target.kind === 'guard' && target.key === 'available');
    expect(guard?.label).toBe('lend · guard · 貸出可能');
    expect(kindLabel(m, 'init')).toBe('init');
  });

  it('adds a Code target only with source', () => {
    expect(targetsOf({ ...data(), code: { text: 'x', filename: null, language: 'quint' } }, m).at(-1)).toEqual({
      kind: 'code',
      label: m.paneCode,
    });
  });

  it('has no duplicate values', () => {
    const values = targetsOf(data(), m).map((target) => `${target.kind}/${targetSegments(target).join('/')}`);
    expect(new Set(values).size).toBe(values.length);
  });
});
