import { describe, expect, it } from 'vitest';

import type { ActionInput, DraftAction, Navigation } from '../../core/types';

import { patchNavigation } from '../../core/navigation';
import { parseTargetRef } from '../../core/target';
import { prototypeAction } from './actions';
import { applyPrototypeAction } from './apply';
import { prototypeDefinitionFor } from './definition';
import { prototypeMessages } from './messages';
import { findStep, parsePrototypeBase, stepRef, type PrototypeState } from './model';
import {
  describePrototypeAction,
  prototypeLinkProblem,
  prototypeMailHeader,
  prototypeNavigationHierarchy,
  prototypePageHeading,
  prototypePreviewUrl,
  prototypeStageFrames,
  prototypeStageTargets,
  resolvePrototypeNavigation,
  serializePrototypeAction,
} from './present';
import { prototypeStyles } from './styles';

const m = prototypeMessages('en');

const state = (): PrototypeState => {
  return parsePrototypeBase({
    title: 'Demo',
    apps: [
      {
        id: 'app',
        name: 'App',
        screens: [{ id: 'screen-a', title: 'A', previews: [{ id: 'a-mobile', kind: 'browser', viewport: 'mobile' }] }],
      },
    ],
    activities: [
      {
        id: 'onboarding',
        name: 'Onboarding',
        stories: [
          {
            id: 'account',
            name: 'Account',
            steps: [
              { id: 'a', name: 'A', panes: [{ screen: 'screen-a' }] },
              { id: 'b', name: 'B' },
              { id: 'c', name: 'C' },
            ],
          },
          { id: 'profile', name: 'Profile', steps: [{ id: 'p', name: 'P' }] },
        ],
      },
      {
        id: 'daily',
        name: 'Daily',
        stories: [{ id: 'notes', name: 'Notes', steps: [{ id: 'n', name: 'N' }] }],
      },
    ],
  });
};

const action = (input: ActionInput): DraftAction => {
  return {
    id: input.id ?? 'test',
    type: input.type,
    target: typeof input.target === 'string' ? { type: 'step', id: input.target } : input.target,
    payload: input.payload ?? {},
    createdAt: '2026-01-01T00:00:00.000Z',
  };
};

const stepIds = (next: PrototypeState, storyId = 'account'): string[] =>
  next.activities
    .flatMap((activity) => activity.stories)
    .find((story) => story.id === storyId)
    ?.steps.map((step) => step.id) ?? [];

describe('prototype base parsing', () => {
  it('rejects unknown keys so authoring typos are loud', () => {
    expect(() => parsePrototypeBase({ activities: [{ id: 'a', name: 'A', oops: true }] })).toThrow();
    expect(() =>
      parsePrototypeBase({
        activities: [
          {
            id: 'a',
            name: 'A',
            stories: [
              {
                id: 's',
                name: 'S',
                steps: [{ id: 'x', name: 'X', panes: [{ material: {} }] }],
              },
            ],
          },
        ],
      }),
    ).toThrow();
  });

  it('defaults missing collections and preview fields', () => {
    const parsed = parsePrototypeBase({
      activities: [
        {
          id: 'a',
          name: 'A',
          stories: [
            {
              id: 's',
              name: 'S',
              steps: [{ id: 'x', name: 'X', panes: [{ material: { id: 'p' } }] }],
            },
          ],
        },
      ],
    });
    expect(parsed.activities[0]?.stories[0]?.steps[0]?.panes[0]).toMatchObject({
      material: { kind: 'browser', viewport: 'fluid' },
    });
    expect(parsePrototypeBase({})).toEqual({ apps: [], activities: [] });
  });

  it('accepts a plain preview for what is not a screen (a memo, a FAX, a paper form)', () => {
    const parsed = parsePrototypeBase({
      activities: [
        {
          id: 'a',
          name: 'A',
          stories: [
            {
              id: 's',
              name: 'S',
              steps: [{ id: 'x', name: 'X', panes: [{ material: { id: 'memo', kind: 'plain' } }] }],
            },
          ],
        },
      ],
    });
    expect(parsed.activities[0]?.stories[0]?.steps[0]?.panes[0]).toMatchObject({ material: { kind: 'plain' } });
  });
});

const onePreview = (preview: Record<string, unknown>): unknown => ({
  activities: [
    {
      id: 'a',
      name: 'A',
      stories: [{ id: 's', name: 'S', steps: [{ id: 'x', name: 'X', panes: [{ material: preview }] }] }],
    },
  ],
});

describe('prototype preview links', () => {
  const link = (navigate: string | null, href: string | null = null) =>
    prototypeLinkProblem(state(), { href, navigate });

  it('accepts a link to a step, a story, an activity or a preview the page has', () => {
    expect(link('step=b')).toBeNull();
    expect(link('b')).toBeNull();
    expect(link('story=profile')).toBeNull();
    expect(link('story=onboarding.profile')).toBeNull();
    expect(link('activity=daily&story=notes')).toBeNull();
    expect(link('preview=a-mobile')).toBeNull();
    expect(link(null, '#step=c')).toBeNull();
    expect(link(null, 'https://example.com/help')).toBeNull();
  });

  it('flags a link that names no destination', () => {
    expect(link(null, null)).toBe('no-destination');
    expect(link(null, '#')).toBe('no-destination');
    expect(link(null, '')).toBe('no-destination');
    expect(link(null, 'javascript:void(0)')).toBe('no-destination');
  });

  it('flags a link to something the page does not have', () => {
    expect(link('step=nope')).toBe('unknown-target');
    expect(link('story=billing')).toBe('unknown-target');
    expect(link('foo=bar')).toBe('unknown-target');
    expect(link(null, '#step=nope')).toBe('unknown-target');
  });
});

describe('prototype situation', () => {
  it('keeps the situation of a step and rejects an empty one', () => {
    const withSituation = (situation: string): unknown => ({
      activities: [
        { id: 'a', name: 'A', stories: [{ id: 's', name: 'S', steps: [{ id: 'x', name: 'X', situation }] }] },
      ],
    });
    expect(parsePrototypeBase(withSituation('A FAX arrives')).activities[0]?.stories[0]?.steps[0]?.situation).toBe(
      'A FAX arrives',
    );
    expect(() => parsePrototypeBase(withSituation(''))).toThrow();
  });
});

describe('prototype mail preview', () => {
  it('parses the envelope of a mail preview', () => {
    const parsed = parsePrototypeBase(
      onePreview({
        id: 'm',
        kind: 'mail',
        mail: { from: 'Shop <no-reply@shop.example>', to: 'me@example.com', subject: 'Refunded' },
      }),
    );
    expect(parsed.activities[0]?.stories[0]?.steps[0]?.panes[0]).toEqual({
      material: {
        id: 'm',
        kind: 'mail',
        viewport: 'fluid',
        mail: { from: 'Shop <no-reply@shop.example>', to: 'me@example.com', subject: 'Refunded' },
      },
    });
  });

  it('rejects an envelope on a preview that is not a mail, and unknown envelope keys', () => {
    expect(() => parsePrototypeBase(onePreview({ id: 'm', kind: 'browser', mail: { subject: 'x' } }))).toThrow(/mail/);
    expect(() => parsePrototypeBase(onePreview({ id: 'm', kind: 'mail', mail: { title: 'x' } }))).toThrow();
  });

  it('presents the header rows in mail-client order and only those given', () => {
    const header = prototypeMailHeader(m, {
      id: 'm',
      kind: 'mail',
      viewport: 'fluid',
      mail: {
        from: 'Sora Market <info@sora.example>',
        to: 'hanako@example.com',
        date: '2025/09/19 10:02',
        cc: 'ops@sora.example',
      },
    });
    expect(header.subject).toBeUndefined();
    expect(header.sender).toBe('Sora Market');
    expect(header.initial).toBe('S');
    expect(header.rows).toEqual([
      { label: m.mailFrom, value: 'Sora Market <info@sora.example>' },
      { label: m.mailTo, value: 'hanako@example.com' },
      { label: m.mailCc, value: 'ops@sora.example' },
      { label: m.mailDate, value: '2025/09/19 10:02' },
    ]);
    const bare = prototypeMailHeader(m, { id: 'm', kind: 'mail', viewport: 'fluid' });
    expect(bare).toEqual({ rows: [] });
  });
});

describe('prototype sheet preview', () => {
  it('parses the file and the tabs of a sheet', () => {
    const parsed = parsePrototypeBase(
      onePreview({
        id: 's',
        kind: 'sheet',
        sheet: {
          file: '在庫棚卸_2027-01.xlsx',
          tabs: [{ label: '棚卸表', active: true }, { label: '差異一覧' }],
        },
      }),
    );
    expect(parsed.activities[0]?.stories[0]?.steps[0]?.panes[0]).toEqual({
      material: {
        id: 's',
        kind: 'sheet',
        viewport: 'fluid',
        sheet: { file: '在庫棚卸_2027-01.xlsx', tabs: [{ label: '棚卸表', active: true }, { label: '差異一覧' }] },
      },
    });
  });

  it('rejects a sheet on a preview that is not one, and unknown sheet keys', () => {
    expect(() => parsePrototypeBase(onePreview({ id: 's', kind: 'browser', sheet: { file: 'x.xlsx' } }))).toThrow(
      /sheet/,
    );
    expect(() =>
      parsePrototypeBase(onePreview({ id: 's', kind: 'sheet', sheet: { file: 'x.xlsx', frozen: true } })),
    ).toThrow();
    expect(() => parsePrototypeBase(onePreview({ id: 's', kind: 'sheet', sheet: { file: '' } }))).toThrow();
    expect(() =>
      parsePrototypeBase(onePreview({ id: 's', kind: 'sheet', sheet: { tabs: [{ active: true }] } })),
    ).toThrow();
  });

  it('accepts a tab that opens a screen the page has, and rejects one it does not', () => {
    const sheetBase = (screen: string): unknown => ({
      apps: [
        {
          id: 'app',
          name: 'App',
          screens: [
            {
              id: 'stock',
              title: 'Stock',
              previews: [
                {
                  id: 'stock-desktop',
                  kind: 'sheet',
                  sheet: { file: 'a.xlsx', tabs: [{ label: '棚卸表', screen }] },
                },
              ],
            },
            { id: 'log', title: 'Import log', previews: [] },
          ],
        },
      ],
      activities: [],
    });
    const parsed = parsePrototypeBase(sheetBase('log'));
    expect(parsed.apps[0]?.screens[0]?.previews[0]?.sheet?.tabs).toEqual([{ label: '棚卸表', screen: 'log' }]);
    expect(() => parsePrototypeBase(sheetBase('missing'))).toThrow(/missing/);
  });
});

describe('prototype preview url', () => {
  it('derives a placeholder domain from the title instead of a fake protocol', () => {
    expect(prototypePreviewUrl(state(), { id: 'a-mobile', kind: 'browser', viewport: 'mobile' })).toBe(
      'https://demo.example.com/a-mobile',
    );
  });

  it('honours an explicit base url and strips a trailing slash', () => {
    const withBase = { ...state(), baseUrl: 'https://app.kumoma.io/' };
    expect(prototypePreviewUrl(withBase, { id: 'a-mobile', kind: 'browser', viewport: 'mobile' })).toBe(
      'https://app.kumoma.io/a-mobile',
    );
    const bare = { ...state(), baseUrl: 'app.kumoma.io' };
    expect(prototypePreviewUrl(bare, { id: 'a-mobile', kind: 'browser', viewport: 'mobile' })).toBe(
      'https://app.kumoma.io/a-mobile',
    );
  });

  it('lets a preview override the url and falls back to a neutral domain', () => {
    expect(
      prototypePreviewUrl(state(), { id: 'x', kind: 'browser', viewport: 'fluid', url: 'https://a.example.com/x' }),
    ).toBe('https://a.example.com/x');
    expect(prototypePreviewUrl({ apps: [], activities: [] }, { id: 'x', kind: 'browser', viewport: 'fluid' })).toBe(
      'https://page.example.com/x',
    );
  });

  it('resolves a url written as a path against the base url, or else the placeholder domain', () => {
    const at = (url: string, base?: string) =>
      prototypePreviewUrl(base === undefined ? state() : { ...state(), baseUrl: base }, {
        id: 'x',
        kind: 'browser',
        viewport: 'fluid',
        url,
      });
    expect(at('/cart', 'https://shop.example.jp')).toBe('https://shop.example.jp/cart');
    expect(at('/mypage/orders?tab=open', 'shop.example.jp/')).toBe('https://shop.example.jp/mypage/orders?tab=open');
    expect(at('cart', 'https://shop.example.jp/store')).toBe('https://shop.example.jp/store/cart');
    expect(at('/cart')).toBe('https://demo.example.com/cart');
  });

  it('shows a url as written: an absolute one untouched, a path without percent-encoding', () => {
    const at = (url: string) => prototypePreviewUrl(state(), { id: 'x', kind: 'browser', viewport: 'fluid', url });
    expect(at('https://a.example.com')).toBe('https://a.example.com');
    expect(at('/menu/café crème')).toBe('https://demo.example.com/menu/café crème');
  });
});

describe('prototype applyAction', () => {
  it('is pure: the input state is never mutated', () => {
    const base = state();
    const snapshot = JSON.stringify(base);
    applyPrototypeAction(base, action(prototypeAction.setStepName('a', 'Renamed')));
    applyPrototypeAction(base, action(prototypeAction.reorderStep('a', 'c')));
    applyPrototypeAction(base, action(prototypeAction.deleteStep('a')));
    expect(JSON.stringify(base)).toBe(snapshot);
  });

  it('renames through nested levels', () => {
    const next = applyPrototypeAction(state(), action(prototypeAction.setStepName('p', 'Profile step')));
    expect(next?.activities[0]?.stories[1]?.steps[0]?.name).toBe('Profile step');
  });

  it('is idempotent: applying the same patch twice gives the same page', () => {
    const once = applyPrototypeAction(state(), action(prototypeAction.reorderStep('a', 'c')));
    const twice = applyPrototypeAction(once ?? state(), action(prototypeAction.reorderStep('a', 'c')));
    expect(stepIds(once ?? state())).toEqual(['b', 'c', 'a']);
    expect(JSON.stringify(twice)).toBe(JSON.stringify(once));
  });

  it('reorders with an idempotent anchor (after = null means first)', () => {
    const next = applyPrototypeAction(state(), action(prototypeAction.reorderStep('c', null)));
    expect(stepIds(next ?? state())).toEqual(['c', 'a', 'b']);
  });

  it('moves a step into another story', () => {
    const next = applyPrototypeAction(state(), action(prototypeAction.moveStep('a', 'profile', null)));
    expect(stepIds(next ?? state(), 'account')).toEqual(['b', 'c']);
    expect(stepIds(next ?? state(), 'profile')).toEqual(['a', 'p']);
  });

  it('returns null for unknown targets and anchors', () => {
    expect(applyPrototypeAction(state(), action(prototypeAction.setStepName('ghost', 'X')))).toBeNull();
    expect(applyPrototypeAction(state(), action(prototypeAction.reorderStep('a', 'ghost')))).toBeNull();
    expect(applyPrototypeAction(state(), action(prototypeAction.moveStep('a', 'ghost', null)))).toBeNull();
    expect(applyPrototypeAction(state(), action(prototypeAction.deletePreview('ghost')))).toBeNull();
  });

  it('treats re-adding an existing entity as a no-op', () => {
    const base = state();
    expect(applyPrototypeAction(base, action(prototypeAction.addStep('account', 'a', 'dup')))).toBe(base);
  });

  it('rejects adding a step with a screen the page does not have, and adds one with its panes', () => {
    expect(
      applyPrototypeAction(state(), action(prototypeAction.addStep('account', 'd', 'D', [{ screen: 'ghost' }]))),
    ).toBeNull();
    expect(
      applyPrototypeAction(
        state(),
        action(prototypeAction.addStep('account', 'd', 'D', [{ screen: 'screen-a', preview: 'ghost' }])),
      ),
    ).toBeNull();
    // the same screen twice needs a distinct pinned rendition on each pane
    expect(
      applyPrototypeAction(
        state(),
        action(prototypeAction.addStep('account', 'd', 'D', [{ screen: 'screen-a' }, { screen: 'screen-a' }])),
      ),
    ).toBeNull();
    // a material is checked like a preview of the base: an envelope needs a mail
    expect(
      applyPrototypeAction(
        state(),
        action(
          prototypeAction.addStep('account', 'd', 'D', [
            { material: { id: 'd-memo', kind: 'plain', viewport: 'fluid', mail: {} } },
          ]),
        ),
      ),
    ).toBeNull();
    expect(
      applyPrototypeAction(
        state(),
        action(prototypeAction.addPreview('a', { id: 'a-memo', kind: 'plain', viewport: 'fluid', mail: {} })),
      ),
    ).toBeNull();
    const panes = [
      { material: { id: 'd-memo', kind: 'plain', viewport: 'fluid' } },
      { screen: 'screen-a', preview: 'a-mobile' },
    ] as const;
    const added = applyPrototypeAction(state(), action(prototypeAction.addStep('account', 'd', 'D', panes)));
    expect(added?.activities[0]?.stories[0]?.steps[3]?.panes).toEqual(panes);
  });

  it('adds, updates and deletes a material of a step, leaving its screens in place', () => {
    const added = applyPrototypeAction(
      state(),
      action(prototypeAction.addStep('account', 'd', 'D', [{ screen: 'screen-a' }])),
    );
    expect(stepIds(added ?? state())).toEqual(['a', 'b', 'c', 'd']);
    const withPreview = applyPrototypeAction(
      added ?? state(),
      action(
        prototypeAction.addPreview('d', {
          id: 'd-memo',
          kind: 'plain',
          viewport: 'fluid',
        }),
      ),
    );
    const panesOf = (next: typeof added) => next?.activities[0]?.stories[0]?.steps[3]?.panes;
    expect(panesOf(withPreview)).toEqual([
      { screen: 'screen-a' },
      { material: { id: 'd-memo', kind: 'plain', viewport: 'fluid' } },
    ]);
    const relabeled = applyPrototypeAction(
      withPreview ?? state(),
      action(prototypeAction.setPreviewLabel('d-memo', 'Memo')),
    );
    expect(panesOf(relabeled)?.[1]).toEqual({
      material: { id: 'd-memo', kind: 'plain', viewport: 'fluid', label: 'Memo' },
    });
    const deleted = applyPrototypeAction(withPreview ?? state(), action(prototypeAction.deletePreview('d-memo')));
    expect(panesOf(deleted)).toEqual([{ screen: 'screen-a' }]);
  });

  it('updates and deletes a preview that is a screen rendition, not only a step material', () => {
    const relabeled = applyPrototypeAction(state(), action(prototypeAction.setPreviewLabel('a-mobile', 'Mobile')));
    expect(relabeled?.apps[0]?.screens[0]?.previews[0]).toMatchObject({ label: 'Mobile' });
    const deleted = applyPrototypeAction(state(), action(prototypeAction.deletePreview('a-mobile')));
    expect(deleted?.apps[0]?.screens[0]?.previews).toHaveLength(0);
  });

  it('deletes an activity and everything below it', () => {
    const next = applyPrototypeAction(
      state(),
      action({
        type: 'DELETE_ACTIVITY',
        target: { type: 'activity', id: 'onboarding' },
        payload: {},
      }),
    );
    expect(next?.activities.map((activity) => activity.id)).toEqual(['daily']);
  });
});

describe('prototype presentation', () => {
  it('describes rename actions with a before/after summary', () => {
    const description = describePrototypeAction(m, action(prototypeAction.setStepName('a', 'Renamed')), state());
    expect(description.title).toBe(m.renameStep);
    expect(description.targetLabel).toBe('Step · A');
    expect(description.summary).toContain('→');
  });

  it('does not throw for stale targets', () => {
    const stale = action(prototypeAction.setStepName('ghost', 'X'));
    expect(() => describePrototypeAction(m, stale, state())).not.toThrow();
    expect(describePrototypeAction(m, stale, state()).targetLabel).toContain('missing');
  });

  it('serializes to a stable one-liner', () => {
    expect(serializePrototypeAction(action(prototypeAction.setStepName('a', 'X')))).toBe(
      'SET_STEP_NAME step:a {"name":"X"}',
    );
  });

  it('offers comment targets for activity, story, step and screen', () => {
    // Step refs carry the path: a bare step id is not unique across stories.
    expect(
      prototypeDefinitionFor('en')
        .commentTargets(state(), {})
        .map((option) => option.value),
    ).toEqual([
      'activity:onboarding',
      'story:onboarding.account',
      'step:onboarding.account.a',
      'step:onboarding.account.b',
      'step:onboarding.account.c',
      'story:onboarding.profile',
      'step:onboarding.profile.p',
      'activity:daily',
      'story:daily.notes',
      'step:daily.notes.n',
      'screen:screen-a',
    ]);
  });
});

describe('prototype page heading', () => {
  const heading = parsePrototypeBase({
    apps: [{ id: 'admin-app', name: 'Admin console', screens: [{ id: 'users', title: 'Users' }] }],
    activities: [
      {
        id: 'admin',
        name: 'Admin',
        actor: 'Administrator',
        stories: [
          {
            id: 'users',
            name: 'Users',
            steps: [
              { id: 'list', name: 'Open the user list', panes: [{ screen: 'users' }] },
              { id: 'invite', name: 'Invite a user', actor: 'Owner' },
            ],
          },
          {
            id: 'support',
            name: 'Support',
            actor: 'Support staff',
            steps: [{ id: 'ticket', name: 'Answer a ticket' }],
          },
        ],
      },
      {
        id: 'shop',
        name: 'Shop',
        stories: [{ id: 'buy', name: 'Buy', steps: [{ id: 'cart', name: 'Open the cart' }] }],
      },
    ],
  });
  const of = (stepId: string) => {
    const location = findStep(heading, stepId)!;
    return prototypePageHeading(heading, { kind: 'step', ...location });
  };

  it('shows who uses the page: the nearest actor of step, story and activity', () => {
    expect(of('list')).toEqual({ actor: 'Administrator', title: 'Users' });
    expect(of('invite')).toEqual({ actor: 'Owner', title: 'Invite a user' });
    expect(of('ticket')).toEqual({ actor: 'Support staff', title: 'Answer a ticket' });
  });

  it('falls back to the step name for the title and omits a missing actor', () => {
    expect(of('cart')).toEqual({ title: 'Open the cart' });
  });
});

describe('prototype target refs', () => {
  it('builds a path ref and resolves it back', () => {
    const base = state();
    const location = findStep(base, 'onboarding.account.a');
    expect(location).toBeDefined();
    expect(stepRef(location!)).toBe('onboarding.account.a');
    expect(findStep(base, 'a')?.step.id).toBe('a');
  });

  it('keeps two same-named steps apart', () => {
    const base = parsePrototypeBase({
      activities: [
        { id: 'one', name: 'One', stories: [{ id: 's', name: 'S', steps: [{ id: 'landing', name: 'L1' }] }] },
        { id: 'two', name: 'Two', stories: [{ id: 's', name: 'S', steps: [{ id: 'landing', name: 'L2' }] }] },
      ],
    });
    expect(findStep(base, 'one.s.landing')?.step.name).toBe('L1');
    expect(findStep(base, 'two.s.landing')?.step.name).toBe('L2');
    // A draft action pointed at the path must not leak into the other story.
    const renamed = applyPrototypeAction(
      base,
      action({ type: 'SET_STEP_NAME', target: { type: 'step', id: 'two.s.landing' }, payload: { name: 'Renamed' } }),
    );
    expect(findStep(renamed ?? base, 'one.s.landing')?.step.name).toBe('L1');
    expect(findStep(renamed ?? base, 'two.s.landing')?.step.name).toBe('Renamed');
  });

  it('rejects ids that would make a path ambiguous, and duplicate ids', () => {
    const withDot = { activities: [{ id: 'a.b', name: 'A', stories: [] }] };
    expect(() => parsePrototypeBase(withDot)).toThrow();
    const duplicatePreview = {
      activities: [
        {
          id: 'a',
          name: 'A',
          stories: [{ id: 's', name: 'S', steps: [{ id: 'x', name: 'X', panes: [{ material: { id: 'p' } }] }] }],
        },
        {
          id: 'b',
          name: 'B',
          stories: [{ id: 's', name: 'S', steps: [{ id: 'y', name: 'Y', panes: [{ material: { id: 'p' } }] }] }],
        },
      ],
    };
    expect(() => parsePrototypeBase(duplicatePreview)).toThrow(/duplicate preview id/);
  });
});

describe('prototype navigation', () => {
  it('fills defaults without touching the hash', () => {
    const nav = resolvePrototypeNavigation(state(), {});
    expect(nav).toEqual({
      activity: 'onboarding',
      story: 'account',
      step: 'a',
      preview: 'a-mobile',
    });
  });

  it('resolves a deep link that only carries the step id', () => {
    const nav = resolvePrototypeNavigation(state(), { step: 'n' });
    expect(nav).toMatchObject({ activity: 'daily', story: 'notes', step: 'n' });
  });

  it('follows a story into the activity that holds it', () => {
    expect(resolvePrototypeNavigation(state(), { activity: 'onboarding', story: 'notes' })).toMatchObject({
      activity: 'daily',
      story: 'notes',
      step: 'n',
    });
    // a story id the current activity holds wins over the same id elsewhere
    expect(resolvePrototypeNavigation(state(), { activity: 'onboarding', story: 'profile' })).toMatchObject({
      activity: 'onboarding',
      story: 'profile',
      step: 'p',
    });
  });

  it('lands on a story that has no steps yet', () => {
    const base = parsePrototypeBase({
      activities: [
        {
          id: 'work',
          name: 'Work',
          stories: [
            { id: 'today', name: 'Today', steps: [{ id: 't', name: 'T' }] },
            { id: 'tasks', name: 'Tasks' },
          ],
        },
      ],
    });
    const nav = resolvePrototypeNavigation(base, { activity: 'work', story: 'tasks' });
    expect(nav).toEqual({ activity: 'work', story: 'tasks' });
    expect(resolvePrototypeNavigation(base, nav)).toEqual(nav);
  });

  it('falls back to the first step when the id is unknown', () => {
    const nav = resolvePrototypeNavigation(state(), {
      activity: 'daily',
      step: 'ghost',
    });
    expect(nav).toMatchObject({ activity: 'daily', story: 'notes', step: 'n' });
  });

  it('resolves the preview tab and keeps unrelated keys untouched', () => {
    expect(resolvePrototypeNavigation(state(), { mode: 'walkthrough' })).toMatchObject({ mode: 'walkthrough' });
    expect(resolvePrototypeNavigation(state(), { step: 'a', preview: 'a-mobile' })).toMatchObject({
      preview: 'a-mobile',
    });
    // an unknown preview id falls back to the first preview of the step's screen
    expect(resolvePrototypeNavigation(state(), { step: 'a', preview: 'nope' })).toMatchObject({
      preview: 'a-mobile',
    });
    // a step without a screen drops the key entirely
    expect(resolvePrototypeNavigation(state(), { step: 'b', preview: 'a-mobile' })).not.toHaveProperty('preview');
  });
});

describe('prototype change targets', () => {
  const definition = prototypeDefinitionFor('en');
  /** Where "Show" on a change about `ref` lands, from `from`. */
  const landing = (ref: string, from: Navigation = {}) => {
    const target = parseTargetRef(ref);
    const patch = definition.navigationFor?.(state(), definition.canonicalTarget?.(state(), target) ?? target);
    if (!patch) return null;
    return resolvePrototypeNavigation(state(), patchNavigation(from, patch, prototypeNavigationHierarchy));
  };
  const elsewhere: Navigation = { view: 'app', screen: 'screen-a' };

  it('brings a step, a story or an activity on stage from wherever the reader is', () => {
    expect(landing('step:onboarding.account.c', elsewhere)).toMatchObject({ story: 'account', step: 'c' });
    expect(landing('step:onboarding.account.c', elsewhere)).not.toHaveProperty('view');
    expect(landing('story:onboarding.profile', { step: 'n' })).toMatchObject({ story: 'profile', step: 'p' });
    expect(landing('activity:daily', { step: 'b' })).toMatchObject({ activity: 'daily', step: 'n' });
  });

  it('brings a screen on stage in the view the reader is in', () => {
    expect(landing('screen:screen-a', { step: 'n' })).toMatchObject({ step: 'a' });
    expect(landing('screen:screen-a', elsewhere)).toMatchObject({ view: 'app', screen: 'screen-a' });
  });

  it('marks the stage with what it shows', () => {
    const located = findStep(state(), 'onboarding.account.a');
    if (!located) throw new Error('no step');
    const step = { kind: 'step', ...located } as const;
    expect(prototypeStageTargets(step, prototypeStageFrames(state(), step, {})).split(' ')).toEqual([
      'activity:onboarding',
      'story:onboarding.account',
      'step:onboarding.account.a',
      'screen:screen-a',
    ]);
  });
});

describe('prototype sidebar width', () => {
  it('keeps long story names inside the sidebar grid instead of widening the nav', () => {
    const css = String(prototypeStyles);
    expect(css).toContain('grid-template-columns: minmax(0, 1fr)');
    expect(css).toContain('.field > *');
  });

  it('keeps the page head clear of the button a folded sidebar floats over that corner', () => {
    // The sticky bar spans the column edge to edge, so its leading text has to
    // clear the button by the reach the layout publishes for that side.
    const css = String(prototypeStyles);
    expect(css).toContain('calc(24px + var(--dpk-fold-clearance-left, 0px))');
  });
});
