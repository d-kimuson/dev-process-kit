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
      diff: 'same',
      before: null,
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
    expect(data.machines[0]?.transitions[0]?.kind).toBe('normal');
  });

  it('flattens a model split into variants, each field keeping its variant', () => {
    const fines = parseFormalModel(base).models.find((model) => model.id === 'fines');
    expect(fines?.variants).toEqual(['Unpaid', 'Waived']);
    expect(fines?.fields).toEqual([
      {
        name: 'amount',
        type: 'int',
        key: false,
        ref: null,
        variants: [],
        desc: null,
        variant: 'Unpaid',
        diff: 'same',
        before: null,
      },
    ]);
  });

  it('returns an empty model with no source', () => {
    expect(EMPTY_FORMAL_MODEL.models).toEqual([]);
    expect(EMPTY_FORMAL_MODEL.source).toBeNull();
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

  it('accepts `{ after }` without `before` as a plain model with no diff', () => {
    const data = parseFormalModel({ after: base });
    expect(data.hasDiff).toBe(false);
    expect(data.models.every((model) => model.diff === 'same')).toBe(true);
    expect(data.actions.every((action) => action.diff === 'same')).toBe(true);
    expect(data.invariants.every((invariant) => invariant.diff === 'same')).toBe(true);
    expect(data.machines.every((machine) => machine.diff === 'same')).toBe(true);
  });

  it('derives added, removed and changed models, fields, BCs, invariants, actions and machines', () => {
    const after = {
      ...base,
      bcs: [
        { id: 'collection', label: '蔵書' },
        { id: 'circulation', label: '貸出' },
        { id: 'billing', label: '請求' },
      ],
      models: [
        {
          id: 'books',
          bc: 'collection',
          label: '本',
          signature: 'BookId -> Book',
          fields: [
            { name: 'id', type: 'BookId', key: true },
            { name: 'status', type: 'LoanStatus', desc: '説明だけ変更' },
            { name: 'isbn', type: 'str' },
          ],
        },
        {
          id: 'loans',
          bc: 'circulation',
          signature: 'LoanId -> ActiveLoan',
          tags: ['貸出'],
          fields: [{ name: 'bookId', type: 'BookId', ref: 'books.id' }],
        },
        {
          id: 'invoices',
          bc: 'billing',
          signature: 'InvoiceId -> Invoice',
          fields: [{ name: 'id', type: 'InvoiceId', key: true }],
        },
      ],
      actions: [
        {
          id: 'lend',
          params: 'loanId: LoanId, bookId: BookId, days: int',
          summary: '本を貸し出す',
          tags: ['貸出'],
          guards: [
            { key: 'available', field: 'books', at: 'books.status', label: '貸出可能', expr: 'status == Ready' },
            { key: 'hasIsbn', field: 'books', at: 'books.isbn', label: 'ISBN あり' },
          ],
          writes: [{ key: 'onLoan', field: 'books', at: 'books.status', label: '貸出中にする' }],
        },
        {
          id: 'invoice',
          summary: '請求を作る',
          writes: [{ key: 'add', field: 'invoices', label: '請求を追加' }],
        },
      ],
      invariants: [
        {
          id: 'one-status',
          scope: 'local',
          model: 'books',
          title: '本の状態は 1 つ',
          status: 'verified',
          refs: ['books.status'],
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
            { id: 'lost', name: '紛失', kind: 'terminal' },
          ],
          transitions: [{ id: 'lend', from: 'available', to: 'onLoan', title: '貸す' }],
        },
      ],
    };

    const data = parseFormalModel({ before: base, after });
    expect(data.hasDiff).toBe(true);

    expect(data.bcs.map((bc) => [bc.id, bc.diff])).toEqual([
      ['collection', 'same'],
      ['circulation', 'same'],
      ['billing', 'added'],
    ]);

    expect(data.models.map((model) => [model.id, model.diff])).toEqual([
      ['books', 'changed'],
      ['loans', 'changed'],
      ['fines', 'removed'],
      ['invoices', 'added'],
    ]);

    const books = data.models.find((model) => model.id === 'books');
    expect(books?.fields.map((field) => [field.name, field.diff])).toEqual([
      ['id', 'same'],
      ['status', 'changed'],
      ['isbn', 'added'],
    ]);
    expect(books?.fields.find((field) => field.name === 'status')?.before?.type).toBe('BookStatus');

    const loans = data.models.find((model) => model.id === 'loans');
    expect(loans?.before?.signature).toBe('LoanId -> Loan');

    const fines = data.models.find((model) => model.id === 'fines');
    expect(fines?.fields.every((field) => field.diff === 'removed')).toBe(true);

    const invoices = data.models.find((model) => model.id === 'invoices');
    expect(invoices?.fields.every((field) => field.diff === 'added')).toBe(true);

    expect(data.invariants.map((inv) => [inv.id, inv.diff])).toEqual([
      ['one-status', 'changed'],
      ['loan-book-exists', 'removed'],
    ]);
    expect(data.invariants.find((inv) => inv.id === 'one-status')?.before?.status).toBe('planned');

    expect(data.actions.map((action) => [action.id, action.diff])).toEqual([
      ['lend', 'changed'],
      ['invoice', 'added'],
    ]);
    const lend = data.actions.find((action) => action.id === 'lend');
    expect(lend?.before?.params).toBe('loanId: LoanId, bookId: BookId');
    expect(lend?.guards.map((step) => [step.key, step.diff])).toEqual([
      ['available', 'changed'],
      ['hasIsbn', 'added'],
    ]);
    expect(lend?.guards[0]?.before?.expr).toBe('status == Available');
    expect(lend?.writes.map((step) => [step.key, step.diff])).toEqual([
      ['onLoan', 'same'],
      ['add', 'removed'],
    ]);

    expect(data.machines.map((machine) => [machine.id, machine.diff])).toEqual([['bookStatus', 'changed']]);
  });

  it('ignores supplementary field desc changes when diffing', () => {
    const after = {
      ...base,
      models: [
        {
          ...base.models[0],
          fields: [
            { name: 'id', type: 'BookId', key: true },
            { name: 'status', type: 'BookStatus', desc: '新しい補足説明' },
          ],
        },
        ...base.models.slice(1),
      ],
    };
    const data = parseFormalModel({ before: base, after });
    expect(data.hasDiff).toBe(false);
    expect(data.models[0]?.diff).toBe('same');
    expect(data.models[0]?.fields[1]?.diff).toBe('same');
  });

  it('validates before and after snapshots independently so removed anchors still pass', () => {
    const after = {
      ...base,
      models: [base.models[0], base.models[2]],
      actions: [],
      invariants: [base.invariants[0]],
    };
    const data = parseFormalModel({ before: base, after });
    expect(data.models.find((model) => model.id === 'loans')?.diff).toBe('removed');
    expect(data.actions.find((action) => action.id === 'lend')?.diff).toBe('removed');
    expect(data.invariants.find((inv) => inv.id === 'loan-book-exists')?.diff).toBe('removed');
  });

  it('rejects unknown keys in the diff envelope', () => {
    expect(() => parseFormalModel({ before: base, after: base, extra: true })).toThrow();
  });
});
