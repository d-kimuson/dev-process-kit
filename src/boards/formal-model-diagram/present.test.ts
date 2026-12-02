import { describe, expect, it } from 'vitest';

import { formalModelMessages } from './messages';
import { parseFormalModel } from './model';
import {
  DRAWER,
  WORLD,
  aggregateNameOf,
  anchorMarks,
  clampDrawer,
  crossInvariants,
  currentPane,
  deriveAction,
  drawerKeyWidth,
  focusBox,
  innerType,
  layoutWorld,
  localInvariants,
  machineMeta,
  nextPane,
  panesOf,
  splitTagState,
  splitTop,
  statelessModels,
  sumOf,
  tagOptions,
  targetsOf,
  worldWidth,
} from './present';

const data = parseFormalModel({
  module: 'lending',
  bcs: [
    { id: 'collection', label: '蔵書' },
    { id: 'circulation', label: '貸出' },
  ],
  tags: ['貸出'],
  types: [
    { name: 'BookStatus', variants: ['Available', 'OnLoan'] },
    { name: 'Fine', variants: ['Unpaid({ amount: int, loanId: LoanId })', 'Waived'] },
    { name: 'Option[a]', variants: ['Some(a)', 'None'] },
  ],
  models: [
    {
      id: 'books',
      bc: 'collection',
      signature: 'BookId -> Book',
      tags: ['蔵書'],
      fields: [
        { name: 'id', type: 'BookId', key: true },
        { name: 'status', type: 'BookStatus' },
      ],
    },
    { id: 'members', bc: 'collection', signature: 'MemberId -> Member', fields: [{ name: 'id', type: 'MemberId' }] },
    {
      id: 'loans',
      bc: 'circulation',
      signature: 'LoanId -> Loan',
      tags: ['貸出'],
      fields: [{ name: 'bookId', type: 'BookId', ref: 'books.id' }],
    },
  ],
  actions: [
    {
      id: 'lend',
      params: 'loanId: LoanId, due: Option[{ day: int, month: int }]',
      tags: ['貸出'],
      guards: [
        { key: 'available', field: 'books', at: 'books.status', label: '貸出可能' },
        { key: 'member', field: 'members', label: '会員である' },
      ],
      writes: [
        { key: 'onLoan', field: 'books', at: 'books.status', label: '貸出中にする' },
        { key: 'add', field: 'loans', label: '貸出を作る' },
      ],
    },
  ],
  invariants: [
    { id: 'one-status', scope: 'local', model: 'books', title: '本の状態は 1 つ', refs: ['books.status'] },
    { id: 'loan-book', scope: 'cross', title: '貸出の本は蔵書にある', refs: ['loans.bookId', 'books.id'] },
    { id: 'members-only', scope: 'cross', title: '会員だけが借りる', refs: ['members.id'] },
  ],
  machines: [
    {
      id: 'bookStatus',
      name: '本の状態',
      model: 'books',
      states: [
        { id: 'available', name: '貸出可能', kind: 'initial' },
        { id: 'lost', name: '紛失', kind: 'terminal' },
      ],
    },
  ],
});

describe('panes', () => {
  it('offers State diagram only with a machine and Code only with the source', () => {
    expect(panesOf(data)).toEqual(['model', 'states']);
    expect(panesOf({ ...data, machines: [], code: { text: 'x', filename: null, language: 'quint' } })).toEqual([
      'model',
      'code',
    ]);
    expect(currentPane(['model', 'states'], 'code')).toBe('model');
  });

  it('moves with the arrow keys, wrapping, and jumps with Home / End', () => {
    const panes = ['model', 'states', 'code'] as const;
    expect(nextPane('ArrowRight', 'code', panes)).toBe('model');
    expect(nextPane('ArrowLeft', 'model', panes)).toBe('code');
    expect(nextPane('End', 'model', panes)).toBe('code');
    expect(nextPane('Enter', 'model', panes)).toBeNull();
  });
});

describe('the world', () => {
  it('stacks each BC column from the measured card heights and puts the cross band under the tallest', () => {
    const layout = layoutWorld(data, (id) => (id === 'books' ? 200 : 100), 80);
    expect(layout.cards.get('books')).toEqual({ x: WORLD.x0, y: WORLD.cardTop });
    expect(layout.cards.get('members')).toEqual({ x: WORLD.x0, y: WORLD.cardTop + 200 + WORLD.cardGap });
    expect(layout.cards.get('loans')?.x).toBe(WORLD.x0 + WORLD.cardW + WORLD.colGap);
    const collection = layout.frames.get('collection');
    const bottom = WORLD.cardTop + 200 + WORLD.cardGap + 100;
    expect(collection?.h).toBe(bottom - WORLD.frameTop + WORLD.framePad);
    expect(layout.band.y).toBe(bottom + WORLD.framePad + WORLD.crossGap);
    expect(layout.world.w).toBe(worldWidth(2));
    expect(layout.world.h).toBe(layout.band.y + 80 + WORLD.bottomPad);
  });

  it('keeps the cross band at least 620px wide', () => {
    expect(worldWidth(1)).toBe(WORLD.x0 * 2 + 620);
  });

  it('focuses the picked BC frames, or the whole world with none', () => {
    const layout = layoutWorld(data, () => 100, 80);
    const frame = layout.frames.get('circulation');
    expect(focusBox(layout, ['circulation'])).toEqual({ x: frame?.x, y: frame?.y, width: frame?.w, height: frame?.h });
    expect(focusBox(layout, [])).toEqual({ x: 0, y: 0, width: layout.world.w, height: layout.world.h });
  });
});

describe('the drawer', () => {
  it('stays between its minimum and 60% of the panel', () => {
    expect(clampDrawer(100, 1440)).toBe(DRAWER.min);
    expect(clampDrawer(900, 1440)).toBe(DRAWER.max);
    expect(clampDrawer(900, 600)).toBe(360);
    expect(clampDrawer(Number.NaN, 1440)).toBe(DRAWER.initial);
  });

  it('widens with ArrowLeft, in bigger steps with Shift', () => {
    expect(drawerKeyWidth('ArrowLeft', false, 400, 1440)).toBe(416);
    expect(drawerKeyWidth('ArrowLeft', true, 400, 1440)).toBe(448);
    expect(drawerKeyWidth('ArrowRight', false, 400, 1440)).toBe(384);
    expect(drawerKeyWidth('Home', false, 400, 1440)).toBe(DRAWER.min);
    expect(drawerKeyWidth('Tab', false, 400, 1440)).toBeNull();
  });
});

describe('models and types', () => {
  it('splits invariants into the ones on a model and the ones across models', () => {
    expect(localInvariants(data, 'books').map((invariant) => invariant.id)).toEqual(['one-status']);
    expect(crossInvariants(data).map((invariant) => invariant.id)).toEqual(['loan-book', 'members-only']);
  });

  it('names a model by its aggregate type', () => {
    expect(aggregateNameOf(data.models[0], 'books')).toBe('Book');
    expect(aggregateNameOf(undefined, 'ghosts')).toBe('ghosts');
  });

  it('splits at the top level only and unwraps containers', () => {
    expect(splitTop('a: Option[{ x: int, y: int }], b: int', ',')).toEqual(['a: Option[{ x: int, y: int }]', 'b: int']);
    expect(innerType('MemberId -> Option[Set[Fine]]')).toBe('Fine');
  });

  it('unfolds an enum and a sum, and never Option', () => {
    expect(sumOf(data.types, 'BookStatus')?.kind).toBe('enum');
    const fine = sumOf(data.types, 'Fine');
    expect(fine?.kind).toBe('sum');
    expect(fine?.variants[0]).toEqual({
      tag: 'Unpaid',
      payload: [
        { name: 'amount', type: 'int' },
        { name: 'loanId', type: 'LoanId' },
      ],
    });
    expect(sumOf(data.types, 'Option')).toBeNull();
  });
});

describe('actions', () => {
  const lend = data.actions[0];
  if (lend === undefined) throw new Error('no action');

  it('marks each model read, written or both, and the models it leaves alone', () => {
    const derived = deriveAction(data, lend);
    expect(derived.access).toEqual([
      { id: 'books', bc: 'collection', kind: 'rw' },
      { id: 'members', bc: 'collection', kind: 'r' },
      { id: 'loans', bc: 'circulation', kind: 'w' },
    ]);
    expect(derived.unchangedModels).toEqual([]);
    expect([...derived.accessBcs]).toEqual(['collection', 'circulation']);
  });

  it('hits the invariants its writes can break, by field or by whole model', () => {
    const ids = deriveAction(data, lend).affectedInvariants.map((invariant) => invariant.id);
    expect(ids).toEqual(['one-status', 'loan-book']);
  });

  it('marks each anchor with the step that reads or writes it', () => {
    const marks = anchorMarks(lend);
    expect(marks.get('books.status')?.kind).toBe('rw');
    expect(marks.get('members')?.kind).toBe('r');
    expect(marks.get('loans')?.write?.key).toBe('add');
  });
});

describe('tags', () => {
  it('lists one chip per BC, then the labels in the declared order', () => {
    expect(tagOptions(data)).toEqual([
      { tag: 'BC:collection', count: 2 },
      { tag: 'BC:circulation', count: 1 },
      { tag: '貸出', count: 2 },
      { tag: '蔵書', count: 1 },
    ]);
  });

  it('splits the picked chips into BCs to focus and labels to filter by', () => {
    expect(splitTagState({ active: ['BC:collection', '貸出'], match: 'all' })).toEqual({
      bcFocus: ['collection'],
      labels: { active: ['貸出'], match: 'all' },
    });
  });
});

describe('the State diagram pane', () => {
  it('lists the models no machine draws, and each machine’s initial and terminal states', () => {
    expect(statelessModels(data).map((model) => model.id)).toEqual(['members', 'loans']);
    expect(machineMeta(data.machines[0]!)).toEqual({ initial: ['貸出可能'], terminal: ['紛失'] });
  });
});

describe('comment targets', () => {
  it('lists every part once, in reading order', () => {
    const targets = targetsOf(data, formalModelMessages('en'));
    const keys = targets.map((target) => `${target.kind}:${target.segments.join('/')}`);
    expect(keys.slice(0, 4)).toEqual(['bc:collection', 'model:books', 'field:books/id', 'field:books/status']);
    expect(keys).toContain('guard:lend/available');
    expect(keys).toContain('write:lend/add');
    expect(keys).toContain('machine:bookStatus');
    expect(new Set(keys).size).toBe(keys.length);
  });
});
