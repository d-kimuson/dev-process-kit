// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DpkInlineEdit } from '../../components/inline-edit';
import type { ContextMenuItem } from '../../core/context-menu/types';
import type { DpkViewPrototype } from './element';

import '../../index';
import { prototypeAction } from './actions';
import { prototypeMessages } from './messages';

const m = prototypeMessages('en');

const base = {
  title: 'Demo',
  apps: [
    {
      id: 'app',
      name: 'App',
      screens: [
        {
          id: 'landing',
          title: 'Welcome',
          previews: [
            { id: 'landing-mobile', kind: 'browser', viewport: 'mobile' },
            { id: 'landing-desktop', kind: 'browser', viewport: 'desktop' },
          ],
        },
        {
          id: 'mail',
          title: 'Mail',
          previews: [{ id: 'mail-inbox', kind: 'mail', mail: { from: 'Demo <hi@demo.example>', subject: 'Welcome' } }],
        },
        { id: 'desk', title: 'Desk', previews: [{ id: 'desk-screen', viewport: 'desktop' }] },
      ],
    },
  ],
  activities: [
    {
      id: 'onboarding',
      name: 'Onboarding',
      actor: 'Visitor',
      stories: [
        {
          id: 'account',
          name: 'Account',
          steps: [
            { id: 'landing', name: 'Landing', panes: [{ screen: 'landing' }] },
            {
              id: 'auth',
              name: 'Auth',
              panes: [{ material: { id: 'auth-native', kind: 'native', viewport: 'mobile' } }],
            },
            {
              id: 'memo',
              name: 'Memo',
              situation: 'The clerk receives a FAX.\nIt is 8 am.',
              panes: [{ material: { id: 'memo-plain', kind: 'plain' } }],
            },
            { id: 'mail', name: 'Mail', panes: [{ screen: 'mail' }] },
            {
              id: 'desk',
              name: 'Desk',
              panes: [{ material: { id: 'desk-memo', kind: 'plain', label: 'Memo in hand' } }, { screen: 'desk' }],
            },
          ],
        },
        { id: 'billing', name: 'Billing', steps: [{ id: 'invoice', name: 'Invoice' }] },
        { id: 'tasks', name: 'Check every task', description: 'All open tasks on one list' },
      ],
    },
  ],
};

const mount = (hash = '', lang = ''): DpkViewPrototype => {
  window.location.hash = hash;
  document.body.innerHTML = `
    <dpk-view-prototype storage="memory"${lang === '' ? '' : ` lang="${lang}"`}>
      <script type="application/json">${JSON.stringify(base)}</script>
      <div slot="preview" data-preview-id="landing-mobile">mobile</div>
    </dpk-view-prototype>`;
  return document.querySelector('dpk-view-prototype') as DpkViewPrototype;
};

const settle = async (el: DpkViewPrototype): Promise<void> => {
  await el.api.ready;
  await el.updateComplete;
  await Promise.resolve();
  await el.updateComplete;
};

describe('<dpk-view-prototype> layout', () => {
  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  it('renders the navigation from the render function', async () => {
    const el = mount();
    await settle(el);
    const root = el.shadowRoot!;
    const triggers = root.querySelectorAll<HTMLButtonElement>('.nav .dpk-rich-select');
    expect(triggers).toHaveLength(2);
    triggers[1]!.click();
    await settle(el);
    expect([...root.querySelectorAll('[role="option"]')].map((o) => o.getAttribute('data-value'))).toEqual([
      'account',
      'billing',
      'tasks',
    ]);
    triggers[1]!.click();
    await settle(el);
    expect(root.querySelectorAll('.step-row')).toHaveLength(5);
    expect(root.querySelector('.step-row[data-current="true"] .step-name')?.textContent).toBe('Landing');
    const editors = root.querySelectorAll<DpkInlineEdit>('.detail dpk-inline-edit');
    expect(editors).toHaveLength(2);
    expect(editors[0]?.hasAttribute('wrap')).toBe(true);
    expect(editors[1]?.hasAttribute('multiline')).toBe(true);
  });

  it('asks the step-name editor to wrap, so a long name reads in full instead of being cut (#19)', async () => {
    const el = mount('#step=landing');
    await settle(el);
    el.api.dispatch(
      prototypeAction.setStepName('onboarding.account.landing', '手渡されたログイン ID と初期パスワードでログインする'),
    );
    await settle(el);
    const editor = el.shadowRoot!.querySelectorAll<DpkInlineEdit>('.detail dpk-inline-edit')[0]!;
    // `wrap` is what lets the column width break the name; `truncate` would cut it
    // back to one line (or a clamp) instead. The field's own rules do the rest.
    expect(editor.hasAttribute('wrap')).toBe(true);
    expect(editor.hasAttribute('truncate')).toBe(false);
  });

  it('renders the stage: tabs, frame, placeholder and parked slots', async () => {
    const el = mount();
    await settle(el);
    const root = el.shadowRoot!;
    expect(root.querySelectorAll('.tabs .tab')).toHaveLength(2);
    const frame = root.querySelector('figure.frame')!;
    expect(frame.getAttribute('data-viewport')).toBe('mobile');
    expect(frame.querySelector('slot')?.getAttribute('name')).toBe('preview:landing-mobile');
    expect(frame.querySelector('.frame-placeholder')).toBeNull();
    const parked = [...root.querySelectorAll('.parked slot')].map((slot) => slot.getAttribute('name'));
    expect(parked).toEqual([
      'preview:landing-desktop',
      'preview:mail-inbox',
      'preview:desk-screen',
      'preview:auth-native',
      'preview:memo-plain',
      'preview:desk-memo',
    ]);
    el.api.navigate({ story: 'billing', step: 'invoice' });
    await settle(el);
    expect(root.querySelector('figure.frame')).toBeNull();
    expect(root.querySelector('.stage .dpk-label')?.textContent).toBe(m.noPreviewMetadata);
  });

  it('heads the stage with who uses the page and its title', async () => {
    const el = mount();
    await settle(el);
    const root = el.shadowRoot!;
    const head = root.querySelector('.stage .page-head')!;
    expect(head.querySelector('.page-actor')?.textContent?.trim()).toBe('Visitor');
    expect(head.querySelector('.page-actor')?.getAttribute('aria-label')).toBe(m.pageActor('Visitor'));
    expect(head.querySelector('.page-title')?.textContent?.trim()).toBe('Welcome');
    el.api.navigate({ step: 'auth' });
    await settle(el);
    expect(root.querySelector('.page-head .page-title')?.textContent?.trim()).toBe('Auth');
  });

  it('shows a placeholder and the native status bar when the preview has no markup', async () => {
    const el = mount('#step=auth');
    await settle(el);
    const root = el.shadowRoot!;
    const frame = root.querySelector('figure.frame')!;
    expect(frame.getAttribute('data-kind')).toBe('native');
    expect(frame.querySelector('.dpk-status-bar')).not.toBeNull();
    expect(frame.querySelector('.frame-placeholder')?.textContent).toContain('auth-native');
    expect(root.querySelector('.tabs')).toBeNull();
  });

  it('draws a mail preview as a message: subject and envelope above the body', async () => {
    const el = mount('#step=mail');
    await settle(el);
    const frame = el.shadowRoot!.querySelector('figure.frame')!;
    expect(frame.getAttribute('data-kind')).toBe('mail');
    expect(frame.querySelector('.dpk-browser-frame-url')).toBeNull();
    expect(frame.querySelector('.dpk-received-mail-subject')?.textContent?.trim()).toBe('Welcome');
    expect([...frame.querySelectorAll('.dpk-received-mail-meta dt')].map((dt) => dt.textContent?.trim())).toEqual([
      m.mailFrom,
    ]);
    expect(frame.querySelector('.dpk-received-mail-meta dd')?.textContent?.trim()).toBe('Demo <hi@demo.example>');
    expect(frame.querySelector('.viewport slot')?.getAttribute('name')).toBe('preview:mail-inbox');
  });

  it('describes the situation of the scene just above the preview', async () => {
    const el = mount('#step=memo');
    await settle(el);
    const root = el.shadowRoot!;
    const situation = root.querySelector('.stage .situation')!;
    expect(situation.querySelector('.situation-label')?.textContent?.trim()).toBe(m.situation);
    expect(situation.querySelector('.situation-text')?.textContent).toBe('The clerk receives a FAX.\nIt is 8 am.');
    expect(situation.previousElementSibling?.classList.contains('stage-bar')).toBe(true);
    expect(situation.nextElementSibling?.classList.contains('canvas')).toBe(true);
    el.api.navigate({ step: 'landing' });
    await settle(el);
    expect(root.querySelector('.stage .situation')).toBeNull();
  });

  it('lays the materials of a step out beside its screen', async () => {
    const el = mount('#step=desk');
    await settle(el);
    const root = el.shadowRoot!;
    expect(root.querySelector('.tabs')).toBeNull();
    const panes = [...root.querySelectorAll('.canvas .pane')];
    expect(panes.map((pane) => pane.querySelector('figure.frame slot')?.getAttribute('name'))).toEqual([
      'preview:desk-memo',
      'preview:desk-screen',
    ]);
    expect(root.querySelector('.canvas')?.getAttribute('data-layout')).toBe('side-by-side');
    expect(panes[0]?.querySelector('.pane-label')?.textContent?.trim()).toBe('Memo in hand');
    expect(panes[1]?.querySelector('.pane-head .pane-label')?.textContent?.trim()).toBe('Desk');
    const parked = [...root.querySelectorAll('.parked slot')].map((slot) => slot.getAttribute('name'));
    expect(parked).not.toContain('preview:desk-memo');
    expect(parked).not.toContain('preview:desk-screen');
  });

  it('draws a plain preview without any device chrome', async () => {
    const el = mount('#step=memo');
    await settle(el);
    const frame = el.shadowRoot!.querySelector('figure.frame')!;
    expect(frame.getAttribute('data-kind')).toBe('plain');
    expect(frame.querySelector('.dpk-browser-frame-bar')).toBeNull();
    expect(frame.querySelector('.dpk-status-bar')).toBeNull();
    expect(frame.querySelector('slot')?.getAttribute('name')).toBe('preview:memo-plain');
  });

  it('navigates through the selects and adds a step', async () => {
    const el = mount();
    await settle(el);
    const root = el.shadowRoot!;
    const storyTrigger = root.querySelectorAll<HTMLButtonElement>('.nav .dpk-rich-select')[1]!;
    storyTrigger.click();
    await settle(el);
    root.querySelector<HTMLElement>('[role="option"][data-value="billing"]')?.click();
    await settle(el);
    expect(location.hash).toContain('story=billing');
    expect(root.querySelectorAll('.step-row')).toHaveLength(1);
    expect(root.querySelector('.step-row[data-current="true"] .step-name')?.textContent).toBe('Invoice');
    [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(m.addStepButton))!.click();
    await settle(el);
    expect(el.api.actions.some((a) => a.type === 'ADD_STEP')).toBe(true);
    expect(root.querySelectorAll('.step-row')).toHaveLength(2);
    expect(location.hash).toContain('step=new-step');
  });

  it('takes a `data-dpk-navigate` story link inside a preview to that story', async () => {
    const el = mount('#step=landing');
    await settle(el);
    const trigger = document.createElement('a');
    trigger.setAttribute('data-dpk-navigate', 'story=billing');
    el.querySelector('[data-preview-id="landing-mobile"]')?.append(trigger);
    trigger.click();
    await settle(el);
    expect(el.api.navigation).toMatchObject({ story: 'billing', step: 'invoice' });
    expect(el.shadowRoot!.querySelector('.step-row[data-current="true"] .step-name')?.textContent).toBe('Invoice');
  });

  it('shows a story that has no steps yet as the story itself', async () => {
    const el = mount('#step=landing');
    await settle(el);
    el.api.navigate({ story: 'tasks' });
    await settle(el);
    const root = el.shadowRoot!;
    expect(el.api.navigation).toEqual({ activity: 'onboarding', story: 'tasks' });
    root.querySelectorAll<HTMLButtonElement>('.nav .dpk-rich-select')[1]!.click();
    await settle(el);
    expect(root.querySelector('[role="option"][aria-selected="true"]')?.getAttribute('data-value')).toBe('tasks');
    root.querySelectorAll<HTMLButtonElement>('.nav .dpk-rich-select')[1]!.click();
    await settle(el);
    expect(root.querySelectorAll('.step-row')).toHaveLength(0);
    const story = root.querySelector('.stage .stage-story')!;
    expect(story.querySelector('.page-title')?.textContent?.trim()).toBe('Check every task');
    expect(story.textContent).toContain('All open tasks on one list');
    expect(story.textContent).toContain(m.storyWithoutSteps);
    expect(root.querySelector('figure.frame')).toBeNull();
  });

  it('formats the descriptions as Markdown, and edits a step description as its source', async () => {
    const el = mount('#step=landing');
    await settle(el);
    el.api.dispatch(
      prototypeAction.setStepDescription('onboarding.account.landing', '**Sign up** first\n- name\n- mail'),
    );
    await settle(el);
    const root = el.shadowRoot!;
    const editor = root.querySelectorAll<DpkInlineEdit>('.detail dpk-inline-edit')[1]!;
    expect(editor.markdown).toBe(true);
    await editor.updateComplete;
    const view = editor.shadowRoot!.querySelector('.view')!;
    expect(view.querySelector('strong')?.textContent).toBe('Sign up');
    expect(view.querySelectorAll('li')).toHaveLength(2);

    el.api.dispatch(prototypeAction.setStoryDescription('onboarding.tasks', 'All open tasks\n\n- **today**\n- later'));
    el.api.navigate({ story: 'tasks' });
    await settle(el);
    const story = root.querySelector('.stage .story-description')!;
    expect(story.querySelector('strong')?.textContent).toBe('today');
    expect(story.querySelectorAll('li')).toHaveLength(2);
  });

  it('renders the ja dictionary text under lang="ja", and en without one', async () => {
    const english = mount();
    await settle(english);
    english.api.navigate({ story: 'billing', step: 'invoice' });
    await settle(english);
    expect(english.shadowRoot!.querySelector('.stage .dpk-label')?.textContent).toBe(m.noPreviewMetadata);

    const japanese = mount('', 'ja');
    await settle(japanese);
    expect(japanese.locale).toBe('ja');
    japanese.api.navigate({ story: 'billing', step: 'invoice' });
    await settle(japanese);
    expect(japanese.shadowRoot!.querySelector('.stage .dpk-label')?.textContent).toBe(
      prototypeMessages('ja').noPreviewMetadata,
    );
  });

  it('warns once on the console about links in the previews that lead nowhere', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    window.location.hash = '';
    document.body.innerHTML = `
      <dpk-view-prototype storage="memory">
        <script type="application/json">${JSON.stringify(base)}</script>
        <div slot="preview" data-preview-id="landing-mobile">
          <a href="#">Home</a><a data-dpk-navigate="step=nope">Next</a><a data-dpk-navigate="story=billing">Billing</a>
        </div>
      </dpk-view-prototype>`;
    const el = document.querySelector('dpk-view-prototype') as DpkViewPrototype;
    await settle(el);
    el.api.navigate({ step: 'auth' });
    await settle(el);
    const warnings = warn.mock.calls.map((call) => String(call[0])).filter((text) => text.includes('lead nowhere'));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('2 link(s)');
    expect(warnings[0]).toContain('landing-mobile: <a> "Home" → # (no-destination)');
    expect(warnings[0]).toContain('landing-mobile: <a> "Next" → step=nope (unknown-target)');
    warn.mockRestore();
  });

  describe('comment on UI', () => {
    const withMock = async (): Promise<DpkViewPrototype> => {
      const el = mount('#step=landing');
      await settle(el);
      el.querySelector('[data-preview-id="landing-mobile"]')!.innerHTML =
        '<nav><a href="#story=billing" data-dpk-navigate="story=billing"><span>Billing</span></a></nav><button class="pay">Pay now</button>';
      return el;
    };
    const toggle = (el: DpkViewPrototype): HTMLButtonElement =>
      el.shadowRoot!.querySelector<HTMLButtonElement>('.ui-comment-toggle')!;

    it('turns the mode on and off from the stage tools, with a hint while it is on', async () => {
      const el = await withMock();
      const root = el.shadowRoot!;
      expect(toggle(el).getAttribute('aria-pressed')).toBe('false');
      expect(root.querySelector('.ui-comment-hint')).toBeNull();
      toggle(el).click();
      await settle(el);
      expect(toggle(el).getAttribute('aria-pressed')).toBe('true');
      expect(root.querySelector('.stage')?.getAttribute('data-ui-comment')).toBe('picking');
      expect(root.querySelector('.ui-comment-hint')?.textContent).toContain(m.uiCommentHint);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await settle(el);
      expect(root.querySelector('.stage')?.getAttribute('data-ui-comment')).toBe('off');
    });

    it('takes a click on the mock as a pick: the link does not navigate and a comment lands on the element', async () => {
      const el = await withMock();
      toggle(el).click();
      await settle(el);
      el.querySelector<HTMLElement>('nav a span')!.click();
      await settle(el);
      expect(el.api.navigation['step']).toBe('landing');
      const root = el.shadowRoot!;
      const composer = root.querySelector('.comment-pop')!;
      expect(composer.querySelector('.comment-target')?.textContent).toBe('landing-mobile › "Billing"');
      const textarea = composer.querySelector('textarea')!;
      textarea.value = 'Should say Invoices';
      textarea.dispatchEvent(new Event('input'));
      await settle(el);
      root.querySelector<HTMLButtonElement>('.comment-pop .dpk-btn--accent')!.click();
      await settle(el);
      expect(el.api.comments.map((action) => [action.target, action.payload])).toEqual([
        [{ type: 'ui', id: 'landing-mobile/a "Billing"' }, { body: 'Should say Invoices' }],
      ]);
      expect(root.querySelector('.comment-pop')).toBeNull();
      expect(root.querySelector('.stage')?.getAttribute('data-ui-comment')).toBe('picking');
      expect(root.querySelector('.ui-pin')?.textContent?.trim()).toBe('1');
      expect(root.querySelector('.ui-pin')?.getAttribute('data-selector')).toBe('a');
      expect(root.querySelector('.step-row[data-current="true"] .step-note')?.textContent).toBe('1');
      expect(el.api.exportBrief()).toContain('**UI · landing-mobile › "Billing"** — `ui:landing-mobile/a "Billing"`');
    });

    it('follows the element being commented on when the mock draws its markup again', async () => {
      const el = await withMock();
      toggle(el).click();
      await settle(el);
      el.querySelector<HTMLElement>('button.pay')!.click();
      await settle(el);
      const preview = el.querySelector('[data-preview-id="landing-mobile"]')!;
      preview.replaceChildren(...[...preview.childNodes].map((node) => node.cloneNode(true)));
      const redrawn = preview.querySelector('button.pay')!;
      redrawn.getBoundingClientRect = () => new DOMRect(40, 120, 80, 32);
      const textarea = el.shadowRoot!.querySelector<HTMLTextAreaElement>('.comment-pop textarea')!;
      textarea.value = 'Too loud';
      textarea.dispatchEvent(new Event('input'));
      await settle(el);
      const box = el.shadowRoot!.querySelector<HTMLElement>('.ui-picked')!;
      expect(box.hidden).toBe(false);
      expect([box.style.left, box.style.top, box.style.width, box.style.height]).toEqual([
        '40px',
        '120px',
        '80px',
        '32px',
      ]);
    });

    it('keeps a note on the element instead of sending feedback, and shows it as a badge', async () => {
      const el = await withMock();
      const root = el.shadowRoot!;
      toggle(el).click();
      await settle(el);
      el.querySelector<HTMLElement>('.pay')!.click();
      await settle(el);
      const kinds = [...root.querySelectorAll<HTMLInputElement>('.comment-pop .comment-kind input')];
      expect(kinds.map((input) => [input.value, input.checked])).toEqual([
        ['feedback', true],
        ['note', false],
      ]);
      expect(
        [...root.querySelectorAll<HTMLLabelElement>('.comment-pop .comment-kind')].map((label) =>
          label.textContent?.trim(),
        ),
      ).toEqual(['Review comment', 'Note']);
      expect(root.querySelector('.comment-kind-hint')?.textContent).toBe(m.uiCommentFeedbackHint);
      kinds[1]!.click();
      await settle(el);
      expect(root.querySelector('.comment-kind-hint')?.textContent).toBe(m.uiCommentNoteHint);
      const submit = root.querySelector<HTMLButtonElement>('.comment-pop .dpk-btn--accent')!;
      expect(submit.textContent?.trim()).toBe(m.uiNoteSubmit);
      const textarea = root.querySelector('textarea')!;
      textarea.value = 'Agreed with legal';
      textarea.dispatchEvent(new Event('input'));
      await settle(el);
      root.querySelector<HTMLButtonElement>('.comment-pop .dpk-btn--accent')!.click();
      await settle(el);

      expect(el.api.comments).toEqual([]);
      expect(el.api.actions.map((action) => action.type)).toEqual(['ADD_UI_NOTE']);
      expect(el.api.actions[0]!.target).toEqual({ type: 'ui', id: 'landing-mobile/button.pay "Pay now"' });
      expect(el.api.actions[0]!.payload).toMatchObject({ id: 'note', body: 'Agreed with legal' });
      expect(root.querySelector('.ui-pin')).toBeNull();
      el.querySelector<HTMLElement>('nav a')!.click();
      await settle(el);
      expect(root.querySelector<HTMLInputElement>('.comment-kind input[value="note"]')?.checked).toBe(true);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await settle(el);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await settle(el);

      const badge = root.querySelector<HTMLButtonElement>('.ui-note-badge')!;
      expect(badge.dataset['selector']).toBe('button.pay');
      expect(badge.textContent?.trim()).toBe('1');
      expect(badge.getAttribute('aria-label')).toBe(m.uiNotesOn('landing-mobile › "Pay now"'));
    });

    it('lists the notes of a badge, deletes one, and closes the list on Escape', async () => {
      const el = await withMock();
      const root = el.shadowRoot!;
      const pay = { previewId: 'landing-mobile', selector: 'button.pay', text: 'Pay now' };
      el.api.dispatch(prototypeAction.addUiNote(pay, 'n1', 'Agreed with legal', '2026-10-01T09:00:00.000Z'));
      el.api.dispatch(prototypeAction.addUiNote(pay, 'n2', 'Ship behind a flag'));
      await settle(el);
      el.querySelector<HTMLElement>('.pay')!.getBoundingClientRect = () => new DOMRect(40, 30, 100, 24);
      window.dispatchEvent(new Event('resize'));
      const badge = (): HTMLButtonElement | null => root.querySelector<HTMLButtonElement>('.ui-note-badge');
      expect(badge()!.hidden).toBe(false);
      expect([badge()!.style.left, badge()!.style.top]).toEqual(['40px', '30px']);
      expect(badge()!.textContent?.trim()).toBe('2');

      badge()!.click();
      await settle(el);
      const pop = (): HTMLElement | null => root.querySelector<HTMLElement>('.ui-notes-pop');
      expect(badge()!.getAttribute('aria-expanded')).toBe('true');
      expect([...pop()!.querySelectorAll('.ui-note-body')].map((body) => body.textContent)).toEqual([
        'Agreed with legal',
        'Ship behind a flag',
      ]);
      expect(pop()!.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-01T09:00:00.000Z');
      expect(root.activeElement).toBe(pop()!.querySelector('[data-role="close-notes"]'));

      pop()!.querySelector<HTMLButtonElement>('li[data-id="n2"] [data-role="delete-note"]')!.click();
      await settle(el);
      expect(el.api.actions.map((action) => action.type)).toEqual(['ADD_UI_NOTE']);
      expect([...pop()!.querySelectorAll('li')].map((li) => li.getAttribute('data-id'))).toEqual(['n1']);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await settle(el);
      expect(pop()).toBeNull();
      expect(root.activeElement).toBe(badge());
      expect(root.querySelector('.stage')?.getAttribute('data-ui-comment')).toBe('off');

      badge()!.click();
      await settle(el);
      toggle(el).click();
      await settle(el);
      expect(pop()).toBeNull();
      expect(badge()).not.toBeNull();
    });

    it('rewrites a note in place from its list', async () => {
      const el = await withMock();
      const root = el.shadowRoot!;
      const pay = { previewId: 'landing-mobile', selector: 'button.pay', text: 'Pay now' };
      el.api.dispatch(prototypeAction.addUiNote(pay, 'n1', 'Agreed with legal'));
      await settle(el);
      root.querySelector<HTMLButtonElement>('.ui-note-badge')!.click();
      await settle(el);
      const pop = (): HTMLElement => root.querySelector<HTMLElement>('.ui-notes-pop')!;
      const editor = (): HTMLTextAreaElement | null => pop().querySelector('li[data-id="n1"] textarea');
      const save = (): HTMLButtonElement => pop().querySelector<HTMLButtonElement>('[data-role="save-note"]')!;
      const type = (value: string): void => {
        editor()!.value = value;
        editor()!.dispatchEvent(new Event('input'));
      };

      pop().querySelector<HTMLButtonElement>('li[data-id="n1"] [data-role="edit-note"]')!.click();
      await settle(el);
      expect(editor()!.value).toBe('Agreed with legal');
      expect(root.activeElement).toBe(editor());
      type('  ');
      await settle(el);
      expect(save().disabled).toBe(true);
      type('Agreed with legal and QA');
      await settle(el);
      save().click();
      await settle(el);
      expect(editor()).toBeNull();
      expect(pop().querySelector('.ui-note-body')?.textContent).toBe('Agreed with legal and QA');
      expect(el.api.actions.map((action) => action.type)).toEqual(['ADD_UI_NOTE', 'SET_UI_NOTE_BODY']);
      expect(root.activeElement).toBe(pop().querySelector('li[data-id="n1"] [data-role="edit-note"]'));

      pop().querySelector<HTMLButtonElement>('[data-role="edit-note"]')!.click();
      await settle(el);
      type('Thrown away');
      editor()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
      await settle(el);
      expect(editor()).toBeNull();
      expect(pop().querySelector('.ui-note-body')?.textContent).toBe('Agreed with legal and QA');
      pop().querySelector<HTMLButtonElement>('[data-role="edit-note"]')!.click();
      await settle(el);
      type('Agreed');
      editor()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true }));
      await settle(el);
      expect(pop().querySelector('.ui-note-body')?.textContent).toBe('Agreed');
      expect(el.api.actions.map((action) => action.type)).toEqual(['ADD_UI_NOTE', 'SET_UI_NOTE_BODY']);
    });

    it('shows the notes in the scenario view only: the app view is the product alone', async () => {
      const el = await withMock();
      el.api.dispatch(prototypeAction.addUiNote({ previewId: 'landing-mobile', selector: 'button.pay' }, 'n1', 'Hi'));
      await settle(el);
      expect(el.shadowRoot!.querySelector('.ui-note-badge')).not.toBeNull();
      el.api.navigate({ view: 'app', screen: 'landing', story: null, step: null, activity: null });
      await settle(el);
      expect(el.shadowRoot!.querySelector('.stage')).not.toBeNull();
      expect(el.shadowRoot!.querySelector('.ui-note-badge')).toBeNull();
    });

    it('leaves the mock working while the mode is off', async () => {
      const el = await withMock();
      el.querySelector<HTMLElement>('nav a span')!.click();
      await settle(el);
      expect(el.api.navigation).toMatchObject({ story: 'billing' });
      expect(el.shadowRoot!.querySelector('.comment-pop')).toBeNull();
    });

    describe('right-click on the stage', () => {
      const itemOf = (el: DpkViewPrototype, origin: Element | null): ContextMenuItem | null => {
        const entry = el.getContextMenuItems({ clientX: 0, clientY: 0, target: null, origin })?.[0]?.entries[0];
        return entry?.kind === 'item' ? entry : null;
      };
      const mode = (el: DpkViewPrototype): string | null =>
        el.shadowRoot!.querySelector('.stage')?.getAttribute('data-ui-comment') ?? null;

      it('offers commenting on an element of a preview', async () => {
        const el = await withMock();
        const groups = el.getContextMenuItems({
          clientX: 0,
          clientY: 0,
          target: null,
          origin: el.querySelector('.pay'),
        });
        expect(groups?.map((group) => group.id)).toEqual(['prototype-ui-comment']);
        expect(groups?.[0]?.entries.map((entry) => [entry.kind, entry.id, entry.label])).toEqual([
          ['item', 'comment-ui-element', m.commentOnElement],
        ]);
        expect(m.commentOnElement).toBe('Comment on element');
        expect(itemOf(el, el.shadowRoot!.querySelector('.stage-tools'))).not.toBeNull();
      });

      it('starts the picking flow from the menu, and stays on when run while picking', async () => {
        const el = await withMock();
        expect(mode(el)).toBe('off');
        itemOf(el, el.querySelector('nav a span'))!.run();
        await settle(el);
        expect(mode(el)).toBe('picking');
        itemOf(el, el.querySelector('nav a'))!.run();
        await settle(el);
        expect(mode(el)).toBe('picking');
        el.querySelector<HTMLElement>('.pay')!.click();
        await settle(el);
        expect(mode(el)).toBe('composing');
        itemOf(el, el.querySelector('nav a'))!.run();
        await settle(el);
        expect(mode(el)).toBe('composing');
      });

      it('offers nothing for a right-click outside the stage', async () => {
        const el = await withMock();
        expect(itemOf(el, el.shadowRoot!.querySelector('.nav'))).toBeNull();
        expect(itemOf(el, document.body)).toBeNull();
        expect(el.getContextMenuItems({ clientX: 0, clientY: 0, target: null, origin: null })).toBeNull();
      });

      it('offers nothing when no preview is on screen', async () => {
        const el = await withMock();
        el.api.navigate({ story: 'billing', step: 'invoice' });
        await settle(el);
        expect(el.shadowRoot!.querySelector('.stage')).not.toBeNull();
        expect(itemOf(el, el.querySelector('[data-preview-id="landing-mobile"]'))).toBeNull();
      });
    });
  });

  describe('maximize', () => {
    let shown: Element[] = [];
    let hidden: Element[] = [];

    beforeEach(() => {
      shown = [];
      hidden = [];
      HTMLElement.prototype.showPopover = function (this: HTMLElement) {
        shown.push(this);
      };
      HTMLElement.prototype.hidePopover = function (this: HTMLElement) {
        hidden.push(this);
      };
    });

    afterEach(() => {
      Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
      Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover');
    });

    const escape = (): void => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    };

    it('fills the tab with the stage and restores it from the same button', async () => {
      const el = mount();
      await settle(el);
      const root = el.shadowRoot!;
      const button = (): HTMLButtonElement => root.querySelector<HTMLButtonElement>('.stage-bar .stage-maximize')!;
      expect(button().textContent).toContain(m.maximize);
      expect(button().getAttribute('aria-pressed')).toBe('false');

      button().click();
      await settle(el);
      const stage = root.querySelector<HTMLElement>('.stage')!;
      expect(stage.classList.contains('is-maximized')).toBe(true);
      // Lifted into the top layer, so no ancestor of the page can clip it.
      expect(stage.getAttribute('popover')).toBe('manual');
      expect(shown).toEqual([stage]);
      // The page keeps the room the stage took, so nothing behind it reflows.
      expect(root.querySelector('.stage-placeholder')).not.toBeNull();
      expect(button().textContent).toContain(m.restore);
      expect(button().getAttribute('aria-pressed')).toBe('true');

      button().click();
      await settle(el);
      expect(root.querySelector('.stage')!.classList.contains('is-maximized')).toBe(false);
      expect(root.querySelector('.stage')!.hasAttribute('popover')).toBe(false);
      expect(root.querySelector('.stage-placeholder')).toBeNull();
    });

    it('restores on Esc', async () => {
      const el = mount();
      await settle(el);
      const root = el.shadowRoot!;
      root.querySelector<HTMLButtonElement>('.stage-maximize')!.click();
      await settle(el);
      escape();
      await settle(el);
      expect(root.querySelector('.stage')!.classList.contains('is-maximized')).toBe(false);
    });

    it('lets Esc end commenting on the UI before it restores', async () => {
      const el = mount('#step=landing');
      await settle(el);
      const root = el.shadowRoot!;
      root.querySelector<HTMLButtonElement>('.stage-maximize')!.click();
      await settle(el);
      root.querySelector<HTMLButtonElement>('.ui-comment-toggle')!.click();
      await settle(el);
      expect(root.querySelector('.stage')?.getAttribute('data-ui-comment')).toBe('picking');

      escape();
      await settle(el);
      expect(root.querySelector('.stage')?.getAttribute('data-ui-comment')).toBe('off');
      expect(root.querySelector('.stage')!.classList.contains('is-maximized')).toBe(true);

      escape();
      await settle(el);
      expect(root.querySelector('.stage')!.classList.contains('is-maximized')).toBe(false);
    });

    it('opens the composer above the maximized stage', async () => {
      const el = mount('#step=landing');
      await settle(el);
      el.querySelector('[data-preview-id="landing-mobile"]')!.innerHTML = '<button class="pay">Pay now</button>';
      const root = el.shadowRoot!;
      root.querySelector<HTMLButtonElement>('.stage-maximize')!.click();
      await settle(el);
      root.querySelector<HTMLButtonElement>('.ui-comment-toggle')!.click();
      await settle(el);
      el.querySelector<HTMLElement>('.pay')!.click();
      await settle(el);
      const composer = root.querySelector('.comment-pop')!;
      // The top layer stacks in the order things entered it: the stage first, the composer over it.
      expect(shown).toEqual([root.querySelector('.stage'), composer]);
      expect(root.activeElement).toBe(composer.querySelector('textarea'));
    });

    it('raises a composer opened before the stage was maximized above it', async () => {
      const el = mount('#step=landing');
      await settle(el);
      el.querySelector('[data-preview-id="landing-mobile"]')!.innerHTML = '<button class="pay">Pay now</button>';
      const root = el.shadowRoot!;
      root.querySelector<HTMLButtonElement>('.ui-comment-toggle')!.click();
      await settle(el);
      el.querySelector<HTMLElement>('.pay')!.click();
      await settle(el);
      const composer = root.querySelector('.comment-pop')!;
      expect(shown).toEqual([composer]);

      root.querySelector<HTMLButtonElement>('.stage-maximize')!.click();
      await settle(el);

      expect(hidden).toEqual([composer]);
      expect(shown).toEqual([composer, root.querySelector('.stage'), composer]);
      expect(root.activeElement).toBe(composer.querySelector('textarea'));
    });

    it('offers no maximize for a step without a preview', async () => {
      const el = mount('#story=billing&step=invoice');
      await settle(el);
      expect(el.shadowRoot!.querySelector('.stage-maximize')).toBeNull();
    });

    it('offers Reset data in app view and demo mode, clearing app storage while keeping kit data', async () => {
      localStorage.setItem('demo-app:cart', '[{"id":1}]');
      localStorage.setItem('dev-process-kit:color-scheme', '"dark"');
      sessionStorage.setItem('demo-app:session', 'active');

      // Scenario view does not show the app-level reset button.
      const scenario = mount('#story=checkout&step=pay');
      await settle(scenario);
      expect(scenario.shadowRoot!.querySelector('.stage-reset-data')).toBeNull();

      // App view shows Reset data in stage tools and in demo controls.
      const el = mount('#view=app&screen=checkout');
      await settle(el);
      const root = el.shadowRoot!;
      const stageReset = root.querySelector<HTMLButtonElement>('.stage-reset-data');
      expect(stageReset).not.toBeNull();

      // Enter demo mode and click Reset data from demo controls.
      root.querySelector<HTMLButtonElement>('.stage-demo')!.click();
      await settle(el);
      const demoReset = root.querySelector<HTMLButtonElement>('.demo-reset-data');
      expect(demoReset).not.toBeNull();

      const wrapper = el.querySelector<HTMLElement>('[data-preview-id="landing-mobile"]')!;
      const resetEvents: string[] = [];
      wrapper.addEventListener('dpk-reset-data', () => resetEvents.push('reset'));
      wrapper.addEventListener('dpk-reload', () => resetEvents.push('reload'));

      // Cancel keeps app storage intact.
      demoReset!.click();
      await settle(el);
      root.querySelector<HTMLButtonElement>('.dpk-confirm-dialog button[value="cancel"]')!.click();
      await settle(el);
      expect(localStorage.getItem('demo-app:cart')).toBe('[{"id":1}]');
      expect(resetEvents).toEqual([]);

      // Confirm clears app storage, preserves kit keys, and notifies previews.
      demoReset!.click();
      await settle(el);
      root.querySelector<HTMLButtonElement>('.dpk-confirm-dialog button[value="confirm"]')!.click();
      await settle(el);
      expect(localStorage.getItem('demo-app:cart')).toBeNull();
      expect(sessionStorage.getItem('demo-app:session')).toBeNull();
      expect(localStorage.getItem('dev-process-kit:color-scheme')).toBe('"dark"');
      expect(resetEvents).toEqual(['reset', 'reload']);

      localStorage.removeItem('dev-process-kit:color-scheme');
    });
  });
});

describe('<dpk-view-prototype> sheet preview', () => {
  const sheetBase = {
    title: 'Stock count',
    apps: [
      {
        id: 'ops',
        name: 'Ops',
        actor: '倉庫',
        screens: [
          {
            id: 'stock',
            title: '棚卸',
            previews: [
              {
                id: 'stock-sheet',
                kind: 'sheet',
                viewport: 'desktop',
                sheet: {
                  file: '在庫棚卸_2027-01.xlsx',
                  tabs: [
                    { label: '棚卸表', active: true },
                    { label: '差異一覧', screen: 'stock-log' },
                  ],
                },
              },
            ],
          },
          { id: 'stock-log', title: '取込ログ', previews: [] },
        ],
      },
    ],
    activities: [
      {
        id: 'ops-work',
        name: 'Ops work',
        stories: [
          {
            id: 'count',
            name: 'Count the stock',
            steps: [{ id: 'sheet', name: 'Fill the stock count', panes: [{ screen: 'stock' }] }],
          },
        ],
      },
    ],
  };

  const sheetMarkup = `
    <table>
      <thead>
        <tr><th>商品コード</th><th>商品名</th><th>理論在庫</th><th>実在庫</th><th>差異</th></tr>
      </thead>
      <tbody>
        <tr><td>SM-01</td><td>クロス</td><td>120</td><td>118</td><td data-formula="=D2-C2">-2</td></tr>
        <tr><td>SM-02</td><td>マグ</td><td>64</td><td>66</td><td data-formula="=D3-C3">2</td></tr>
        <tr><td>SM-03</td><td>ペーパー</td><td>18</td><td data-cell="error">#REF!</td><td data-cell="note"></td></tr>
      </tbody>
    </table>`;

  const mountSheet = (markup: string = sheetMarkup, hash = '#step=sheet'): DpkViewPrototype => {
    window.location.hash = hash;
    document.body.innerHTML = `
      <dpk-view-prototype storage="memory">
        <script type="application/json">${JSON.stringify(sheetBase)}</script>
        <div slot="preview" data-preview-id="stock-sheet">${markup}</div>
      </dpk-view-prototype>`;
    return document.querySelector('dpk-view-prototype') as DpkViewPrototype;
  };

  beforeEach(() => {
    window.location.hash = '';
    document.body.innerHTML = '';
  });

  it('draws the app around the author table: the file, the letters and the numbers', async () => {
    const el = mountSheet();
    await el.updateComplete;
    layOutSheet(el);
    el.requestUpdate();
    await settle(el);
    const frame = el.shadowRoot!.querySelector('figure.frame')!;
    expect(frame.getAttribute('data-kind')).toBe('sheet');
    expect(frame.querySelector('.dpk-sheet-file')?.textContent?.trim()).toBe('在庫棚卸_2027-01.xlsx');
    expect([...frame.querySelectorAll('.dpk-sheet-cols > span')].slice(0, 5).map((span) => span.textContent)).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
    ]);
    expect([...frame.querySelectorAll('.dpk-sheet-rows > span')].slice(0, 4).map((span) => span.textContent)).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
    // The sheet's own cell styles reach the author's table through the wrapper.
    expect(el.querySelector('[data-preview-id="stock-sheet"]')?.hasAttribute('data-dpk-sheet')).toBe(true);
  });

  /** Gives the drawn sheet the sizes a browser would: five columns, four rows, and a 600x400 port. */
  const layOutSheet = (el: DpkViewPrototype): void => {
    const root = el.shadowRoot!;
    const body = root.querySelector<HTMLElement>('.dpk-sheet-body')!;
    const grid = root.querySelector<HTMLElement>('.dpk-sheet-grid')!;
    Object.defineProperty(body, 'clientWidth', { configurable: true, value: 600 });
    Object.defineProperty(body, 'clientHeight', { configurable: true, value: 400 });
    Object.defineProperty(grid, 'offsetWidth', { configurable: true, value: 340 });
    const box = (left: number, top: number, width: number, height: number): DOMRect =>
      ({
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        x: left,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;
    grid.getBoundingClientRect = () => box(0, 0, 340, 100);
    const widths = [70, 90, 60, 60, 60];
    const table = el.querySelector<HTMLTableElement>('[data-preview-id="stock-sheet"] table')!;
    Array.from(table.rows).forEach((row, index) => {
      row.getBoundingClientRect = () => box(0, index * 25, 340, 25);
      let left = 0;
      for (const [col, cell] of Array.from(row.cells).entries()) {
        const width = widths[col] ?? 60;
        const start = left;
        cell.getBoundingClientRect = () => box(start, index * 25, width, 25);
        left += width;
      }
    });
  };

  it('lays each column letter over its own column, however wide the author’s columns are', async () => {
    const el = mountSheet();
    await el.updateComplete;
    layOutSheet(el);
    el.requestUpdate();
    await settle(el);
    const root = el.shadowRoot!;
    const strip = root.querySelector('.dpk-sheet-cols')!;
    expect(strip.getAttribute('data-measured')).toBe('true');
    const letters = [...strip.querySelectorAll<HTMLElement>('span')].slice(0, 5);
    const headers = [...el.querySelectorAll<HTMLTableCellElement>('thead th')];
    expect(letters.map((letter) => letter.textContent)).toEqual(['A', 'B', 'C', 'D', 'E']);
    for (const [index, letter] of letters.entries()) {
      const width = Number.parseFloat(letter.style.width);
      const left = Number.parseFloat(letter.style.left);
      const header = headers[index]!.getBoundingClientRect();
      expect(width).toBe(header.width);
      expect(left).toBe(header.left);
    }
    // The real widths, not an equal share of the strip: B is the wide one.
    expect(letters.map((letter) => Number.parseFloat(letter.style.width))).toEqual([70, 90, 60, 60, 60]);
  });

  it('keeps the sheet going past the data with empty columns, rows and grid lines', async () => {
    const el = mountSheet();
    await el.updateComplete;
    layOutSheet(el);
    el.requestUpdate();
    await settle(el);
    const root = el.shadowRoot!;
    const letters = [...root.querySelectorAll('.dpk-sheet-cols > span')].map((span) => span.textContent);
    expect(letters).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    const numbers = [...root.querySelectorAll('.dpk-sheet-rows > span')].map((span) => span.textContent);
    expect(numbers.slice(0, 5)).toEqual(['1', '2', '3', '4', '5']);
    expect(numbers.at(-1)).toBe(String(numbers.length));
    // The empty part is not the author's data: no cell of it, and no selection.
    const lattice = root.querySelector('.dpk-sheet-lattice')!;
    expect(lattice).not.toBeNull();
    // The empty part runs to a hair short of the port, so it never adds a scrollbar of its own.
    expect(Number(lattice.getAttribute('width'))).toBeLessThanOrEqual(600 - 1);
    expect(lattice.querySelector('path')?.getAttribute('d')).not.toBe('');
    expect(root.querySelector('.dpk-sheet-address')?.textContent?.trim()).toBe('A1');
  });

  it('shows the workbook tabs, the one the reader is on marked, and links the others', async () => {
    const el = mountSheet();
    await settle(el);
    const tabs = [...el.shadowRoot!.querySelectorAll('.dpk-sheet-tab')];
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['棚卸表', '差異一覧']);
    expect(tabs[0]?.getAttribute('data-current')).toBe('true');
    expect(tabs[0]?.tagName).toBe('SPAN');
    expect(tabs[1]?.getAttribute('data-dpk-navigate')).toBe('screen=stock-log');
    expect(tabs[1]?.getAttribute('data-current')).toBeNull();
  });

  it('starts on the first cell and shows the selected cell’s address and content', async () => {
    const el = mountSheet();
    await settle(el);
    const frame = el.shadowRoot!.querySelector('figure.frame')!;
    expect(frame.querySelector('.dpk-sheet-address')?.textContent?.trim()).toBe('A1');
    expect(frame.querySelector('.dpk-sheet-formula-text')?.textContent?.trim()).toBe('商品コード');
  });

  it('selects the cell the reader clicks, and shows the formula behind its value', async () => {
    const el = mountSheet();
    await el.updateComplete;
    layOutSheet(el);
    el.requestUpdate();
    await settle(el);
    const cell = el.querySelectorAll<HTMLTableRowElement>('tbody tr')[0]!.cells[4]!;
    expect(cell.textContent?.trim()).toBe('-2');
    cell.click();
    await settle(el);
    const frame = el.shadowRoot!.querySelector('figure.frame')!;
    expect(frame.querySelector('.dpk-sheet-address')?.textContent?.trim()).toBe('E2');
    expect(frame.querySelector('.dpk-sheet-formula-text')?.textContent?.trim()).toBe('=D2-C2');
    expect(frame.querySelector('.dpk-sheet-rows > span[data-active="true"]')?.textContent?.trim()).toBe('2');
    expect(frame.querySelector('.dpk-sheet-cols > span[data-active="true"]')?.textContent?.trim()).toBe('E');
  });

  it('moves the selection with the arrow keys, and a merged cell as one', async () => {
    const el = mountSheet();
    await settle(el);
    el.querySelectorAll<HTMLTableRowElement>('tbody tr')[0]!.cells[4]!.click();
    await settle(el);
    const body = el.shadowRoot!.querySelector<HTMLElement>('.dpk-sheet-body')!;
    const press = (key: string): void => {
      body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true }));
    };
    press('ArrowDown');
    await settle(el);
    expect(el.shadowRoot!.querySelector('.dpk-sheet-address')?.textContent?.trim()).toBe('E3');
    press('ArrowDown');
    await settle(el);
    // The last row: the selection stays rather than leaving the table.
    expect(el.shadowRoot!.querySelector('.dpk-sheet-address')?.textContent?.trim()).toBe('E4');
    press('ArrowRight');
    await settle(el);
    expect(el.shadowRoot!.querySelector('.dpk-sheet-address')?.textContent?.trim()).toBe('E4');
    press('ArrowUp');
    await settle(el);
    expect(el.shadowRoot!.querySelector('.dpk-sheet-address')?.textContent?.trim()).toBe('E3');
  });

  it('leaves the keyboard alone until the reader is in the sheet', async () => {
    const el = mountSheet();
    await settle(el);
    const before = el.shadowRoot!.querySelector('.dpk-sheet-address')?.textContent?.trim();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settle(el);
    expect(el.shadowRoot!.querySelector('.dpk-sheet-address')?.textContent?.trim()).toBe(before);
  });

  it('keeps the author table’s own links working inside a cell', async () => {
    const el = mountSheet(
      `<table><tbody><tr><td><a class="to-log" data-dpk-navigate="screen=stock-log">取込ログ</a></td><td>1</td></tr></tbody></table>`,
    );
    await settle(el);
    el.querySelector<HTMLAnchorElement>('a.to-log')!.click();
    await settle(el);
    expect(window.location.hash).toContain('screen=stock-log');
  });
});
