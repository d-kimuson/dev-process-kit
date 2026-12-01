import { describe, expect, it } from 'vitest';

import { EMPTY_FORMAL_MODEL, parseFormalModel } from './model';

const base = {
  module: { name: 'lending', source: 'models/lending.qnt' },
  groups: [{ id: 'catalog', label: '蔵書' }],
  variables: [
    {
      id: 'books',
      group: 'catalog',
      label: '蔵書',
      signature: 'BookId -> Book',
      tags: ['catalog'],
      fields: [
        { name: 'id', type: 'BookId', key: true },
        { name: 'status', type: 'LoanStatus', ref: undefined, variants: ['available', 'on_loan'] },
      ],
    },
    {
      id: 'loans',
      label: '貸出',
      signature: 'LoanId -> Loan',
      fields: [{ name: 'bookId', type: 'BookId', ref: 'books.id' }],
    },
  ],
  actions: [
    {
      id: 'lend',
      kind: 'step',
      params: 'bookId: BookId, memberId: MemberId',
      summary: '本を貸し出す',
      guards: [
        { key: 'available', target: 'books.status', label: '貸出可能', expr: 'books.get(bookId).status == available' },
      ],
      effects: [{ key: 'set', target: 'books.status', label: '貸出中にする' }],
      tags: ['loan'],
    },
  ],
  invariants: [
    {
      id: 'one-status',
      title: '本の状態は 1 つ',
      scope: 'local',
      refs: ['books.status'],
      status: 'verified',
    },
    {
      id: 'loan-book-exists',
      title: '貸出の本は蔵書にある',
      scope: 'cross',
      refs: ['loans.bookId', 'books.id'],
      status: 'bounded',
      bound: '12 steps',
    },
  ],
  machines: [
    {
      id: 'loan',
      name: '貸出の状態',
      variable: 'books',
      derive: 'statusOf(book)',
      states: [
        { id: 'available', name: '貸出可能', kind: 'initial' },
        { id: 'on_loan', name: '貸出中' },
      ],
      transitions: [{ id: 'lend-t', from: 'available', to: 'on_loan', title: '貸す' }],
    },
  ],
  code: { text: 'module lending {}', filename: 'lending.qnt', language: 'quint' },
};

describe('parseFormalModel', () => {
  it('maps the authored shape onto the domain, filling the defaults', () => {
    const data = parseFormalModel(base);
    expect(data.module).toEqual({ name: 'lending', source: 'models/lending.qnt' });
    const book = data.variables[0];
    expect(book?.group).toBe('catalog');
    expect(book?.label).toBe('蔵書');
    expect(book?.fields[0]).toMatchObject({ name: 'id', key: true, ref: null });
    expect(book?.fields[1]?.variants).toEqual(['available', 'on_loan']);
    expect(data.variables[1]?.group).toBeNull();
    expect(data.actions[0]?.guards[0]?.expr).toBe('books.get(bookId).status == available');
    expect(data.actions[0]?.effects[0]?.expr).toBeNull();
    expect(data.invariants[0]?.bound).toBeNull();
    expect(data.machines[0]?.states[1]).toMatchObject({ kind: 'normal', questions: null });
    expect(data.machines[0]?.transitions[0]).toMatchObject({ kind: 'normal', tags: [], guard: null });
    expect(data.code).toEqual({ text: 'module lending {}', filename: 'lending.qnt', language: 'quint' });
  });

  it('defaults every optional collection', () => {
    expect(parseFormalModel({ module: { name: 'm' }, variables: [{ id: 'v', signature: 'X' }] })).toEqual({
      module: { name: 'm', source: null },
      groups: [],
      variables: [{ id: 'v', group: null, label: 'v', signature: 'X', fields: [], tags: [] }],
      actions: [],
      invariants: [],
      machines: [],
      code: null,
    });
  });

  it('starts from an empty model', () => {
    expect(EMPTY_FORMAL_MODEL.variables).toEqual([]);
    expect(EMPTY_FORMAL_MODEL.code).toBeNull();
  });

  it.each([
    [
      'a variable with no fields but a bad group',
      { ...base, variables: [{ id: 'v', group: 'ghost', signature: 'X' }] },
    ],
    [
      'a field reference to an unknown variable',
      { ...base, variables: [{ id: 'v', signature: 'X', fields: [{ name: 'f', type: 'X', ref: 'ghost.id' }] }] },
    ],
    [
      'a field reference to an unknown field',
      {
        ...base,
        variables: [{ id: 'v', signature: 'X', fields: [{ name: 'f', type: 'X' }] }],
        actions: [{ id: 'a', effects: [{ key: 'e', target: 'v.ghost', label: 'x' }] }],
      },
    ],
    [
      'an access to an unknown variable',
      { ...base, actions: [{ id: 'a', guards: [{ key: 'g', target: 'ghost', label: 'x' }] }] },
    ],
    [
      'a local invariant spanning two variables',
      {
        ...base,
        invariants: [{ id: 'i', title: 't', scope: 'local', refs: ['books.id', 'loans.bookId'] }],
      },
    ],
    [
      'a machine naming an unknown variable',
      { ...base, machines: [{ id: 'm', name: 'M', variable: 'ghost', states: [{ id: 's', name: 'S' }] }] },
    ],
    [
      'a transition to an unknown state',
      {
        ...base,
        machines: [
          {
            id: 'm',
            name: 'M',
            variable: 'books',
            states: [{ id: 's', name: 'S' }],
            transitions: [{ id: 't', from: 's', to: 'ghost', title: 'go' }],
          },
        ],
      },
    ],
    ['an unknown key', { ...base, extra: true }],
    [
      'a malformed field reference',
      { ...base, variables: [{ id: 'v', signature: 'X', fields: [{ name: 'f', type: 'X', ref: 'a.b.c' }] }] },
    ],
  ])('rejects %s', (_label, input) => {
    expect(() => parseFormalModel(input)).toThrow();
  });

  it('rejects duplicate ids and duplicate field names', () => {
    expect(() => parseFormalModel({ ...base, variables: [base.variables[0], base.variables[0]] })).toThrow(
      'duplicate variable id: books',
    );
    expect(() =>
      parseFormalModel({
        ...base,
        variables: [
          {
            id: 'v',
            signature: 'X',
            fields: [
              { name: 'f', type: 'X' },
              { name: 'f', type: 'Y' },
            ],
          },
        ],
      }),
    ).toThrow('duplicate field (in variable v) id: f');
    expect(() => parseFormalModel({ ...base, actions: [base.actions[0], base.actions[0]] })).toThrow(
      'duplicate action id: lend',
    );
  });
});
