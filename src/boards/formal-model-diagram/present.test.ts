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
  erdModels,
  drawerKeyWidth,
  focusBox,
  innerType,
  layoutWorld,
  localInvariants,
  machineJson,
  machineMeta,
  nextPane,
  panesOf,
  parseErd,
  presentActionDetail,
  presentActions,
  presentStates,
  presentSum,
  presentToolbar,
  presentWorld,
  sameErd,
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
  it('offers State diagram only with a machine and Code only while something is slotted in', () => {
    expect(panesOf(data, false)).toEqual(['model', 'states']);
    expect(panesOf({ ...data, machines: [] }, true)).toEqual(['model', 'code']);
    expect(panesOf({ ...data, machines: [] }, false)).toEqual(['model']);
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
    const targets = targetsOf(data, formalModelMessages('en'), false);
    const keys = targets.map((target) => `${target.kind}:${target.segments.join('/')}`);
    expect(keys.slice(0, 4)).toEqual(['bc:collection', 'model:books', 'field:books/id', 'field:books/status']);
    expect(keys).toContain('guard:lend/available');
    expect(keys).toContain('write:lend/add');
    expect(keys).toContain('machine:bookStatus');
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('picks', () => {
  it('reads a pick from its data-erd value', () => {
    expect(parseErd('field:books.status')).toEqual({ type: 'field', id: 'books.status' });
    expect(parseErd('edge:x')).toBeNull();
    expect(parseErd(undefined)).toBeNull();
    expect(sameErd({ type: 'inv', id: 'a' }, { type: 'inv', id: 'a' })).toBe(true);
    expect(sameErd({ type: 'inv', id: 'a' }, null)).toBe(false);
  });

  it('reaches the card, the field’s model, or the models an invariant names', () => {
    expect(erdModels(data, { type: 'field', id: 'books.status' })).toEqual(new Set(['books']));
    expect(erdModels(data, { type: 'inv', id: 'loan-book' })).toEqual(new Set(['loans', 'books']));
    expect(erdModels(data, null)).toBeNull();
  });
});

describe('the world view', () => {
  const lend = deriveAction(data, data.actions[0]!);
  const idle = { query: '', tagFilter: { active: [], match: 'all' as const }, action: null, erd: null, locked: null };
  const card = (view: ReturnType<typeof presentWorld>, id: string) => view.cards.find((entry) => entry.id === id)!;
  const field = (view: ReturnType<typeof presentWorld>, model: string, name: string) =>
    card(view, model).fields.find((entry) => entry.name === name)!;

  it('marks the fields an action reads and writes, and the invariants it can break', () => {
    const view = presentWorld(data, null, { ...idle, action: lend });
    expect(field(view, 'books', 'status')).toMatchObject({ mark: 'rw', className: 'qc-field is-rw' });
    expect(card(view, 'members').head).toBe('r');
    expect(card(view, 'books').className).toBe('qc-card is-related');
    expect(card(view, 'books').invariants[0]?.className).toBe('qc-inv is-inv-hit');
    expect(view.cross.map((invariant) => invariant.className)).toEqual(['qc-cross-card is-inv-hit', 'qc-cross-card']);
  });

  it('marks a picked invariant, the fields it reads and presses only the locked pick', () => {
    const pick = { type: 'inv' as const, id: 'loan-book' };
    const view = presentWorld(data, null, { ...idle, erd: pick, locked: pick });
    expect(field(view, 'loans', 'bookId').className).toBe('qc-field is-inv-ref');
    expect(field(view, 'books', 'id').className).toBe('qc-field is-inv-ref');
    expect(view.cross[0]).toMatchObject({
      className: 'qc-cross-card is-active',
      pressed: true,
      refs: ['loans', 'books'],
    });
    const hovered = presentWorld(data, null, { ...idle, erd: pick });
    expect(hovered.cross[0]?.pressed).toBe(false);
  });

  it('fades what lies outside the focused BC and what the search misses', () => {
    const focused = presentWorld(data, null, { ...idle, tagFilter: { active: ['BC:circulation'], match: 'all' } });
    expect(card(focused, 'books').style).toContain('opacity:0.24;');
    expect(card(focused, 'loans').style).toContain('opacity:1;');
    expect(focused.cross.map((invariant) => invariant.style)).toEqual(['opacity:1', 'opacity:0.24']);
    const searched = presentWorld(data, null, { ...idle, query: 'memberid' });
    expect(card(searched, 'members').className).toBe('qc-card is-search-hit');
    expect(card(searched, 'books').style).toContain('opacity:0.3;');
  });

  it('places the cards and frames from the layout, and at the origin before one', () => {
    expect(presentWorld(data, null, idle).frames[0]?.style).toBe('left:0;top:0;width:0;height:0');
    const layout = layoutWorld(data, () => 100, 80);
    const view = presentWorld(data, layout, idle);
    expect(card(view, 'books').style).toBe(
      `width:${WORLD.cardW}px;left:${WORLD.x0}px;top:${WORLD.cardTop}px;opacity:1;`,
    );
    expect(view.bandStyle).toBe(`left:${WORLD.x0}px;top:${layout.band.y}px;width:${worldWidth(2) - WORLD.x0 * 2}px`);
  });

  it('spells out an enum-typed field and a sum’s payloads', () => {
    expect(field(presentWorld(data, null, idle), 'books', 'status').sum).toEqual({
      kind: 'enum',
      tags: ['Available', 'OnLoan'],
    });
    const fine = presentSum(data.types, sumOf(data.types, 'Fine')!, new Set(['loanId']));
    expect(fine).toEqual({
      kind: 'sum',
      variants: [
        { tag: 'Unpaid', payload: null, fields: [{ name: 'amount', type: { text: 'int', enumTags: null } }] },
        { tag: 'Waived', payload: null, fields: [] },
      ],
    });
  });
});

describe('the drawer view', () => {
  const derivedOf = (id: string) => {
    const action = data.actions.find((entry) => entry.id === id);
    return action === undefined ? null : deriveAction(data, action);
  };
  const idle = {
    query: '',
    tagFilter: { active: [], match: 'all' as const },
    locked: null,
    hovered: null,
    erd: null,
  };

  it('lists each action with its R / W chips by aggregate name', () => {
    const [lend] = presentActions(data, derivedOf, idle);
    expect(lend?.params).toEqual(['loanId: LoanId', 'due: Option[{ day: int, month: int }]']);
    expect(lend?.chips.map((chip) => `${chip.label} ${chip.name}`)).toEqual(['R·W Book', 'R Member', 'W Loan']);
    expect(lend?.className).toBe('qc-action-item');
  });

  it('marks the actions a canvas pick reaches, only while no action is in hand', () => {
    const erd = { type: 'model' as const, id: 'members' };
    expect(presentActions(data, derivedOf, { ...idle, erd })[0]?.className).toBe('qc-action-item is-erd-hit');
    expect(presentActions(data, derivedOf, { ...idle, erd, hovered: 'lend' })[0]?.className).toBe(
      'qc-action-item is-active',
    );
    expect(presentActions(data, derivedOf, { ...idle, locked: 'lend' })[0]).toMatchObject({
      locked: true,
      className: 'qc-action-item is-locked',
    });
  });

  it('hides the actions without the picked label and dims those outside the focused BC', () => {
    const hidden = presentActions(data, derivedOf, { ...idle, tagFilter: { active: ['蔵書'], match: 'all' } });
    expect(hidden[0]?.hidden).toBe(true);
    const focused = presentActions(data, derivedOf, {
      ...idle,
      tagFilter: { active: ['BC:circulation'], match: 'all' },
    });
    expect(focused[0]?.className).toBe('qc-action-item');
    expect(focused[0]?.chips.map((chip) => chip.focused)).toEqual([false, false, true]);
  });

  it('details what an action reads and writes, and what it leaves alone', () => {
    const m = formalModelMessages('en');
    const detail = presentActionDetail(derivedOf('lend'), m);
    expect(detail?.meta).toBe(m.allUpdated);
    expect(detail?.sections.map((section) => [section.tone, section.steps.map((step) => step.target)])).toEqual([
      ['read', ['books.status', 'members']],
      ['write', ['books.status', 'loans']],
    ]);
    expect(presentActionDetail(null, m)).toBeNull();
  });
});

describe('the toolbar and the other panes', () => {
  const state = {
    current: 'model' as const,
    ready: true,
    chromeless: false,
    code: false,
    tagFilter: { active: [], match: 'all' as const },
    search: 'x',
  };

  it('offers the filter and the search only on a drawn Model pane with chrome', () => {
    expect(presentToolbar(data, state)).toMatchObject({ panes: ['model', 'states'], search: 'x' });
    expect(presentToolbar(data, { ...state, code: true }).panes).toEqual(['model', 'states', 'code']);
    expect(presentToolbar(data, state).tags).toHaveLength(4);
    expect(presentToolbar(data, { ...state, chromeless: true })).toMatchObject({ tags: [], search: null });
    expect(presentToolbar(data, { ...state, current: 'states' })).toMatchObject({ tags: [], search: null });
    expect(presentToolbar({ ...data, machines: [] }, state).panes).toEqual([]);
    expect(presentToolbar({ ...data, machines: [] }, { ...state, code: true }).panes).toEqual(['model', 'code']);
  });

  it('names each nested state diagram after the outer provider', () => {
    const json = new Map([['bookStatus', '{}']]);
    const view = presentStates(data, 'page', json);
    expect(view?.machines[0]).toMatchObject({ nestedId: 'page__bookStatus', json: '{}', initial: ['貸出可能'] });
    expect(view?.stateless).toEqual([
      { label: 'members', signature: 'MemberId -> Member' },
      { label: 'loans', signature: 'LoanId -> Loan' },
    ]);
    expect(presentStates(data, null, json)?.machines[0]?.nestedId).toBeNull();
    expect(presentStates({ ...data, machines: [] }, 'page', json)).toBeNull();
  });

  it('hands the nested board its states and transitions without the empty keys', () => {
    expect(JSON.parse(machineJson(data.machines[0]!))).toEqual({
      states: [
        { id: 'available', name: '貸出可能', kind: 'initial' },
        { id: 'lost', name: '紛失', kind: 'terminal' },
      ],
      transitions: [],
    });
  });

  it('names the models no machine draws', () => {
    expect(presentStates({ ...data, machines: [] }, 'model', new Map())).toBeNull();
  });
});

describe('diff presentation', () => {
  const before = {
    module: 'lending',
    bcs: [{ id: 'collection', label: '蔵書' }],
    models: [
      {
        id: 'books',
        bc: 'collection',
        signature: 'BookId -> Book',
        fields: [
          { name: 'id', type: 'BookId', key: true },
          { name: 'status', type: 'str' },
        ],
      },
      {
        id: 'legacy',
        bc: 'collection',
        signature: 'LegacyId -> Legacy',
        fields: [{ name: 'id', type: 'LegacyId', key: true }],
      },
    ],
    actions: [
      {
        id: 'lend',
        summary: '古い貸出',
        guards: [{ key: 'ok', field: 'books', at: 'books.status', label: '利用可能', expr: 'status == "ok"' }],
        writes: [
          { key: 'set', field: 'books', at: 'books.status', label: '貸出中にする' },
          { key: 'legacyWrite', field: 'legacy', label: '旧記録' },
        ],
      },
      {
        id: 'drop',
        summary: '廃止された操作',
        writes: [{ key: 'rm', field: 'legacy', label: '消す' }],
      },
    ],
    invariants: [
      {
        id: 'one-status',
        scope: 'local' as const,
        model: 'books',
        title: '状態は 1 つ',
        status: 'planned',
        refs: ['books.status'],
      },
    ],
  };

  const after = {
    module: 'lending',
    bcs: [{ id: 'collection', label: '蔵書' }],
    models: [
      {
        id: 'books',
        bc: 'collection',
        signature: 'BookId -> CatalogBook',
        fields: [
          { name: 'id', type: 'BookId', key: true },
          { name: 'status', type: 'BookStatus' },
          { name: 'isbn', type: 'str' },
        ],
      },
    ],
    actions: [
      {
        id: 'lend',
        summary: '新しい貸出',
        guards: [{ key: 'ok', field: 'books', at: 'books.status', label: '貸出可能', expr: 'status == Available' }],
        writes: [{ key: 'set', field: 'books', at: 'books.status', label: '貸出中にする' }],
      },
    ],
    invariants: [
      {
        id: 'one-status',
        scope: 'local' as const,
        model: 'books',
        title: '本の状態は 1 つ',
        status: 'verified',
        refs: ['books.status'],
      },
    ],
  };

  const diffData = parseFormalModel({ before, after });

  it('derives diff classes, symbols and previous values on cards, fields and invariants', () => {
    const world = presentWorld(diffData, null, {
      query: '',
      tagFilter: { active: [], match: 'all' },
      action: null,
      erd: null,
      locked: null,
    });
    const books = world.cards.find((card) => card.id === 'books');
    expect(books).toMatchObject({
      diff: 'changed',
      hasDiff: true,
      symbol: '~',
      beforeSignature: 'BookId -> Book',
    });
    expect(books?.className).toContain('is-changed');
    expect(books?.className).toContain('has-diff');
    expect(books?.fields.map((field) => [field.name, field.diff, field.symbol, field.beforeType])).toEqual([
      ['id', 'same', '', null],
      ['status', 'changed', '~', 'str'],
      ['isbn', 'added', '+', null],
    ]);
    expect(books?.invariants[0]).toMatchObject({
      diff: 'changed',
      symbol: '~',
      beforeTitle: '状態は 1 つ',
      beforeStatus: 'planned',
    });

    const legacy = world.cards.find((card) => card.id === 'legacy');
    expect(legacy).toMatchObject({ diff: 'removed', hasDiff: true, symbol: '−' });
    expect(legacy?.className).toContain('is-removed');
  });

  it('ignores removed steps when deriving a changed action, and keeps them for a removed action', () => {
    const lend = diffData.actions.find((action) => action.id === 'lend')!;
    const drop = diffData.actions.find((action) => action.id === 'drop')!;

    expect(deriveAction(diffData, lend).access.map((entry) => entry.id)).toEqual(['books']);
    expect(deriveAction(diffData, drop).access.map((entry) => entry.id)).toEqual(['legacy']);

    const detail = presentActionDetail(deriveAction(diffData, lend), formalModelMessages('en'));
    expect(detail).toMatchObject({ diff: 'changed', symbol: '~', beforeSummary: '古い貸出' });
    expect(detail?.sections[0]?.steps[0]).toMatchObject({
      diff: 'changed',
      symbol: '~',
      beforeLabel: '利用可能',
      beforeExpr: 'status == "ok"',
    });
    expect(detail?.sections[1]?.steps.map((step) => [step.key, step.diff, step.symbol])).toEqual([
      ['set', 'same', ''],
      ['legacyWrite', 'removed', '−'],
    ]);
  });

  it('excludes removed models from statelessModels', () => {
    expect(statelessModels(diffData).map((model) => model.id)).toEqual(['books']);
  });
});
