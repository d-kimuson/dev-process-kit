// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { derive } from '../../core/derive';
import { coreMessages } from '../../core/messages';
import { tinyBase, tinyDefinition } from '../../core/testing/tiny-template';
import { initialPanelState, reducePanel } from './model';
import { presentPanel } from './present';

const base = tinyBase([{ id: 'a', name: 'Alpha' }]);
const definition = {
  ...tinyDefinition,
  currentTarget: (_state: typeof base, nav: Readonly<Record<string, string>>) =>
    nav['item'] ? { value: `item:${nav['item']}`, label: nav['item'], group: 'Item' } : null,
};
const allItems = (vm: ReturnType<typeof presentPanel>) => vm.groups.flatMap((group) => group.items);
const inputs = {
  definition,
  state: base,
  navigation: { item: 'a' },
  derivation: derive(definition, base, []),
  issues: [],
  locale: 'en' as const,
  submitKey: 'Ctrl + Enter',
};

describe('panel presentation', () => {
  it('derives targets from navigation instead of storing a second copy', () => {
    const ui = reducePanel(initialPanelState(), { kind: 'attach', target: 'current', on: true });
    expect(presentPanel(inputs, ui).target.ref).toBe('item:a');
    expect(presentPanel({ ...inputs, navigation: { item: 'b' } }, ui).target.ref).toBe('item:b');
    expect(presentPanel({ ...inputs, navigation: {} }, ui).target.ref).toBe('page:tiny');
  });
  it('attaches a comment on the whole page to the target the definition names for it', () => {
    const ui = initialPanelState();
    expect(presentPanel({ ...inputs, navigation: {} }, ui).target.ref).toBe('page:tiny');
    const whole = { ...definition, wholeTarget: { type: 'app', id: 'app' } };
    expect(presentPanel({ ...inputs, definition: whole, navigation: {} }, ui).target).toEqual({
      ref: 'app:app',
      label: 'Whole page',
    });
  });
  it('leaves a note on the page the reader sees, and offers the whole document apart from it', () => {
    const app = {
      ...definition,
      wholeTarget: { type: 'app', id: 'app' },
      commentTargets: () => [
        { value: 'app:app', label: 'Whole document' },
        { value: 'page:tiny@first', label: 'First', group: 'Page' },
      ],
      pageTarget: () => ({ value: 'page:tiny@first', label: 'First', group: 'Page' }),
    };
    const ui = initialPanelState();
    expect(presentPanel({ ...inputs, definition: app, navigation: {} }, ui).target).toEqual({
      ref: 'page:tiny@first',
      label: 'Page · First',
    });
    expect(presentPanel({ ...inputs, definition: app, navigation: {} }, ui).attachment).toEqual({
      kind: 'toggle',
      target: 'whole',
      checked: false,
      label: 'Attach to the whole document',
    });
    const whole = reducePanel(ui, { kind: 'attach', target: 'whole', on: true });
    expect(presentPanel({ ...inputs, definition: app, navigation: {} }, whole).target).toEqual({
      ref: 'app:app',
      label: 'Whole document',
    });
  });
  it('names an explicit target the same way whichever path asked for it', () => {
    const app = {
      ...definition,
      commentTargets: () => [
        { value: 'app:app', label: 'Whole document' },
        { value: 'page:plain@doc', label: 'Summary', group: 'Page' },
        { value: 'section:goals@doc', label: 'Goals', group: 'Page · Summary' },
      ],
      pageTarget: () => ({ value: 'page:plain@doc', label: 'Summary', group: 'Page' }),
    };
    const bare = reducePanel(initialPanelState(), { kind: 'target-requested', ref: 'section:goals' });
    expect(presentPanel({ ...inputs, definition: app }, bare).target).toEqual({
      ref: 'section:goals@doc',
      label: 'Page · Summary · Goals',
    });
    const whole = reducePanel(initialPanelState(), { kind: 'target-requested', ref: 'page:plain@doc' });
    expect(presentPanel({ ...inputs, definition: app }, whole).target).toEqual({
      ref: 'page:plain@doc',
      label: 'Page · Summary',
    });
    // A ref that names a page of its own keeps it: it never borrows another page's name.
    const elsewhere = reducePanel(initialPanelState(), { kind: 'target-requested', ref: 'page:plain@elsewhere' });
    expect(presentPanel({ ...inputs, definition: app }, elsewhere).target.label).not.toBe('Page · Summary');
  });
  it('keeps explicit targets stable and derives their label', () => {
    const ui = reducePanel(initialPanelState(), { kind: 'target-requested', ref: 'item:a' });
    expect(presentPanel({ ...inputs, navigation: { item: 'b' } }, ui).target).toEqual({
      ref: 'item:a',
      label: 'Item · Alpha',
    });
  });
  it('supplies pre-draft state to descriptions and formats stale items without the view knowing the domain', () => {
    const actions = [
      {
        id: 'rename',
        type: 'SET_NAME',
        target: { type: 'item', id: 'ghost' },
        payload: { name: 'New' },
        createdAt: 'now',
      },
    ];
    const d = derive(definition, base, actions);
    const vm = presentPanel(
      {
        ...inputs,
        derivation: d,
        definition: {
          ...definition,
          describe: (_action, _state, origin) => ({
            title: origin?.items[0]?.name ?? '',
            targetLabel: 'Ghost',
            tone: 'update',
          }),
        },
      },
      initialPanelState(),
    );
    expect(allItems(vm)[0]).toMatchObject({ title: 'Alpha', stale: 'target-missing' });
  });
  it('names the draft target each card stands for, and moves to it only where the host can', () => {
    const actions = [
      { id: 'c', type: 'comment', target: { type: 'item', id: 'a' }, payload: { body: 'hi' }, createdAt: 'now' },
    ];
    const withDraft = { ...inputs, derivation: derive(definition, base, actions) };
    expect(allItems(presentPanel(withDraft, initialPanelState()))).toMatchObject([
      { target: 'item:a', canShow: false },
    ]);
    const canShow = (ref: string) => ref === 'item:a';
    expect(allItems(presentPanel({ ...withDraft, canShow }, initialPanelState()))).toMatchObject([
      { target: 'item:a', canShow: true },
    ]);
  });
  it('gives up the leading context of a long target, so a file and its line stay on the card', () => {
    const actions = [
      { id: 'c', type: 'comment', target: { type: 'item', id: 'a' }, payload: { body: 'hi' }, createdAt: 'now' },
    ];
    const label = 'Plain · Order totals · src/order/total.ts:3 export const lineTotal = (line: OrderLine)…';
    const item = allItems(
      presentPanel(
        {
          ...inputs,
          derivation: derive(definition, base, actions),
          definition: { ...definition, describe: () => ({ title: 'Comment', targetLabel: label, tone: 'comment' }) },
        },
        initialPanelState(),
      ),
    )[0];
    expect(item?.targetLine).toBe('src/order/total.ts:3 export const lineTotal = (line: OrderLine)…');
    expect(item?.targetLabel).toBe(label);
  });
  it('shows the serialized line for a change but not for a comment, whose body is already shown', () => {
    const actions = [
      { id: 'c', type: 'comment', target: { type: 'page', id: 'tiny' }, payload: { body: 'hi' }, createdAt: 'now' },
      {
        id: 'rename',
        type: 'SET_NAME',
        target: { type: 'item', id: 'a' },
        payload: { name: 'New' },
        createdAt: 'now',
      },
    ];
    const vm = presentPanel({ ...inputs, derivation: derive(definition, base, actions) }, initialPanelState());
    expect(allItems(vm).map((item) => item.code === null)).toEqual([true, false]);
  });
  it('offers the send to Claude only when the host provides it and there is something to send', () => {
    const actions = [
      { id: 'c', type: 'comment', target: { type: 'page', id: 'tiny' }, payload: { body: 'hi' }, createdAt: 'now' },
    ];
    const withDraft = { ...inputs, derivation: derive(definition, base, actions) };
    expect(presentPanel(inputs, initialPanelState()).send).toBe('hidden');
    expect(presentPanel({ ...inputs, sendable: true }, initialPanelState()).send).toBe('disabled');
    expect(presentPanel({ ...withDraft, sendable: true }, initialPanelState()).send).toBe('ready');
    const pending = reducePanel(initialPanelState(), { kind: 'send-started' });
    expect(presentPanel({ ...withDraft, sendable: true }, pending).send).toBe('disabled');
  });
  it('explains a failed send in the flash', () => {
    const ui = reducePanel(reducePanel(initialPanelState(), { kind: 'send-started' }), {
      kind: 'send-finished',
      request: 1,
      outcome: { ok: false, reason: 'too_large' },
    });
    expect(presentPanel(inputs, ui).flash).toBe(coreMessages('en').handoffTooLarge);
  });
  it('offers editing on comments only, and only when the host takes edits', () => {
    const actions = [
      { id: 'c', type: 'comment', target: { type: 'page', id: 'tiny' }, payload: { body: 'hi' }, createdAt: 'now' },
      { id: 'r', type: 'SET_NAME', target: { type: 'item', id: 'a' }, payload: { name: 'New' }, createdAt: 'now' },
    ];
    const withDraft = { ...inputs, derivation: derive(definition, base, actions) };
    const kinds = (vm: ReturnType<typeof presentPanel>) => allItems(vm).map((item) => item.edit.kind);
    expect(kinds(presentPanel(withDraft, initialPanelState()))).toEqual(['none', 'none']);
    expect(kinds(presentPanel({ ...withDraft, editable: true }, initialPanelState()))).toEqual(['available', 'none']);
    const editing = reducePanel(initialPanelState(), { kind: 'edit-start', id: 'c', body: 'hi' });
    expect(allItems(presentPanel({ ...withDraft, editable: true }, editing))[0]?.edit).toEqual({
      kind: 'editing',
      body: 'hi',
      canSave: true,
      hint: 'Ctrl + Enter to save, Esc to close',
    });
    const blank = reducePanel(editing, { kind: 'edit-input', body: ' ' });
    expect(allItems(presentPanel({ ...withDraft, editable: true }, blank))[0]?.edit).toMatchObject({ canSave: false });
  });
  it('names who wrote each entry of a shared draft, and offers editing only where the host takes it', () => {
    const actions = [
      { id: 'mine', type: 'comment', target: { type: 'page', id: 'tiny' }, payload: { body: 'a' }, createdAt: 'now' },
      { id: 'theirs', type: 'comment', target: { type: 'page', id: 'tiny' }, payload: { body: 'b' }, createdAt: 'now' },
    ];
    const vm = presentPanel(
      {
        ...inputs,
        derivation: derive(definition, base, actions),
        editable: true,
        authorOf: (id) => (id === 'mine' ? 'Alice' : 'Bob'),
        canEdit: (id) => id === 'mine',
      },
      initialPanelState(),
    );
    expect(allItems(vm).map((item) => [item.author, item.edit.kind])).toEqual([
      ['Alice', 'available'],
      ['Bob', 'none'],
    ]);
    expect(allItems(presentPanel(inputs, initialPanelState())).map((item) => item.author)).toEqual([]);
  });
  describe('sections', () => {
    const actions = [
      { id: 'c', type: 'comment', target: { type: 'page', id: 'tiny' }, payload: { body: 'hi' }, createdAt: 'now' },
      { id: 'r', type: 'SET_NAME', target: { type: 'item', id: 'a' }, payload: { name: 'New' }, createdAt: 'now' },
    ];
    const withDraft = { ...inputs, derivation: derive(definition, base, actions) };
    const ids = (vm: ReturnType<typeof presentPanel>) =>
      vm.groups.map((group) => [group.kind, group.items.map((item) => item.id)]);

    it('lists the changes and the review comments apart, comments first, when it shows both', () => {
      const vm = presentPanel(withDraft, initialPanelState());
      expect(ids(vm)).toEqual([
        ['comments', ['c']],
        ['changes', ['r']],
      ]);
      expect(vm.composer).toBe(true);
    });
    it('shows only the changes, without a composer, in the changes section', () => {
      let targetCalls = 0;
      const instrumented = {
        ...definition,
        commentTargets: (...args: Parameters<typeof definition.commentTargets>) => {
          targetCalls += 1;
          return definition.commentTargets(...args);
        },
      };
      const vm = presentPanel({ ...withDraft, definition: instrumented, section: 'changes' }, initialPanelState());
      expect(ids(vm)).toEqual([['changes', ['r']]]);
      expect(vm.composer).toBe(false);
      expect(targetCalls).toBe(0);
    });
    it('shows only the review comments and the composer in the comments section', () => {
      const vm = presentPanel({ ...withDraft, section: 'comments' }, initialPanelState());
      expect(ids(vm)).toEqual([['comments', ['c']]]);
      expect(vm.composer).toBe(true);
    });
    it('hands off the whole draft from either section', () => {
      const vm = presentPanel({ ...withDraft, section: 'changes', sendable: true }, initialPanelState());
      expect(vm.send).toBe('ready');
      expect(vm.hasDraft).toBe(true);
      const onlyComment = { ...inputs, derivation: derive(definition, base, actions.slice(0, 1)) };
      expect(presentPanel({ ...onlyComment, section: 'changes' }, initialPanelState())).toMatchObject({
        hasDraft: true,
        groups: [{ kind: 'changes', items: [] }],
      });
    });
  });
});
