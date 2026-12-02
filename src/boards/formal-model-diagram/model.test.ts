import { describe, expect, it } from 'vitest';

import { EMPTY_FORMAL_MODEL, parseFormalModel } from './model';

const base = {
  module: 'lending',
  source: 'models/lending.qnt',
  bcs: [
    { id: 'collection', label: '蔵書' },
    { id: 'circulation', label: '貸出' },
  ],
  tags: ['貸出'],
  types: [
    { name: 'BookStatus', variants: ['Available', 'OnLoan'] },
    { name: 'Fine', variants: ['Unpaid({ amount: int })', 'Waived'] },
  ],
  models: [
    {
      id: 'books',
      bc: 'collection',
      label: '本',
      signature: 'BookId -> Book',
      fields: [
        { name: 'id', type: 'BookId', key: true },
        { name: 'status', type: 'BookStatus', desc: '貸出の状態' },
      ],
    },
    {
      id: 'loans',
      bc: 'circulation',
      signature: 'LoanId -> Loan',
      tags: ['貸出'],
      fields: [{ name: 'bookId', type: 'BookId', ref: 'books.id' }],
    },
    {
      id: 'fines',
      bc: 'circulation',
      signature: 'MemberId -> Fine',
      variants: [{ name: 'Unpaid', fields: [{ name: 'amount', type: 'int' }] }, { name: 'Waived' }],
    },
  ],
  actions: [
    {
      id: 'lend',
      params: 'loanId: LoanId, bookId: BookId',
      summary: '本を貸し出す',
      tags: ['貸出'],
      guards: [
        { key: 'available', field: 'books', at: 'books.status', label: '貸出可能', expr: 'status == Available' },
      ],
      writes: [
        { key: 'onLoan', field: 'books', at: 'books.status', label: '貸出中にする' },
        { key: 'add', field: 'loans', label: '貸出を作る' },
      ],
    },
  ],
  invariants: [
    { id: 'one-status', scope: 'local', model: 'books', title: '本の状態は 1 つ', refs: ['books.status'] },
    {
      id: 'loan-book-exists',
      scope: 'cross',
      title: '貸出の本は蔵書にある',
      refs: ['loans.bookId', 'books.id'],
      status: 'bounded',
      bound: '12 steps',
    },
  ],
  machines: [
    {
      id: 'bookStatus',
      name: '本の状態',
      model: 'books',
      derive: 'books.get(id).status',
      states: [
        { id: 'available', name: '貸出可能', kind: 'initial' },
        { id: 'onLoan', name: '貸出中' },
      ],
      transitions: [{ id: 'lend', from: 'available', to: 'onLoan', title: '貸す' }],
    },
  ],
  code: { text: 'module lending {}', filename: 'lending.qnt' },
};

describe('parseFormalModel', () => {
  it('reads the source page shape: bcs, models with fields, actions with guards and writes', () => {
    const data = parseFormalModel(base);
    expect(data.module).toBe('lending');
    expect(data.source).toBe('models/lending.qnt');
    expect(data.bcs.map((bc) => bc.id)).toEqual(['collection', 'circulation']);
    expect(data.models.map((model) => [model.id, model.bc])).toEqual([
      ['books', 'collection'],
      ['loans', 'circulation'],
      ['fines', 'circulation'],
    ]);
    const lend = data.actions[0];
    expect(lend?.name).toBe('lend');
    expect(lend?.kind).toBe('command');
    expect(lend?.guards[0]).toEqual({
      key: 'available',
      field: 'books',
      at: 'books.status',
      label: '貸出可能',
      expr: 'status == Available',
    });
    expect(lend?.writes[1]?.at).toBeNull();
  });

  it('fills the defaults a page may leave out', () => {
    const data = parseFormalModel(base);
    const loans = data.models.find((model) => model.id === 'loans');
    expect(loans?.label).toBe('loans');
    expect(loans?.variants).toBeNull();
    expect(data.invariants[0]?.status).toBe('planned');
    expect(data.invariants[1]?.model).toBeNull();
    expect(data.code).toEqual({ text: 'module lending {}', filename: 'lending.qnt', language: 'quint' });
    expect(data.machines[0]?.transitions[0]?.kind).toBe('normal');
  });

  it('flattens a model split into variants, each field keeping its variant', () => {
    const fines = parseFormalModel(base).models.find((model) => model.id === 'fines');
    expect(fines?.variants).toEqual(['Unpaid', 'Waived']);
    expect(fines?.fields).toEqual([
      { name: 'amount', type: 'int', key: false, ref: null, variants: [], desc: null, variant: 'Unpaid' },
    ]);
  });

  it('returns an empty model with no source or code', () => {
    expect(EMPTY_FORMAL_MODEL.models).toEqual([]);
    expect(EMPTY_FORMAL_MODEL.code).toBeNull();
  });

  it('rejects a model in a BC that does not exist', () => {
    expect(() => parseFormalModel({ ...base, models: [{ ...base.models[0], bc: 'ghost' }] })).toThrow('unknown bc');
  });

  it('rejects an anchor to a field the model does not have', () => {
    const actions = [{ ...base.actions[0], guards: [{ key: 'g', field: 'books', at: 'books.ghost', label: 'x' }] }];
    expect(() => parseFormalModel({ ...base, actions })).toThrow('unknown field');
  });

  it('rejects a write on a model that does not exist', () => {
    const actions = [{ ...base.actions[0], writes: [{ key: 'w', field: 'ghosts', label: 'x' }] }];
    expect(() => parseFormalModel({ ...base, actions })).toThrow('unknown model');
  });

  it('rejects a reference to a field that does not exist', () => {
    const models = [
      base.models[0],
      { ...base.models[1], fields: [{ name: 'bookId', type: 'BookId', ref: 'books.isbn' }] },
      base.models[2],
    ];
    expect(() => parseFormalModel({ ...base, models })).toThrow('unknown field');
  });

  it('asks a local invariant for its model', () => {
    const invariants = [{ id: 'x', scope: 'local', title: 'x' }];
    expect(() => parseFormalModel({ ...base, invariants })).toThrow('names its model');
  });

  it('rejects duplicate ids and step keys', () => {
    expect(() => parseFormalModel({ ...base, models: [base.models[0], base.models[0]] })).toThrow('duplicate model');
    const actions = [
      {
        ...base.actions[0],
        writes: [
          { key: 'available', field: 'books', label: 'x' },
          { key: 'add', field: 'loans', label: 'y' },
        ],
      },
    ];
    expect(() => parseFormalModel({ ...base, actions })).toThrow('duplicate step key');
  });

  it('rejects a machine on an unknown model or a transition to an unknown state', () => {
    const machine = base.machines[0];
    expect(() => parseFormalModel({ ...base, machines: [{ ...machine, model: 'ghosts' }] })).toThrow('unknown model');
    const transitions = [{ id: 't', from: 'available', to: 'lost', title: 'x' }];
    expect(() => parseFormalModel({ ...base, machines: [{ ...machine, transitions }] })).toThrow(
      'unknown transition target',
    );
  });

  it('rejects a key the contract does not define', () => {
    expect(() => parseFormalModel({ ...base, groups: [] })).toThrow();
    expect(() => parseFormalModel({ ...base, models: [{ ...base.models[0], group: 'x' }] })).toThrow();
  });
});
