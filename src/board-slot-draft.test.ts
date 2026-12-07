// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
/**
 * A board slots what it draws but does not own. What is slotted in still belongs
 * to the enclosing template's draft, and only a real template can show that: a
 * view around the board, or an app whose page the board is the content of. The
 * board under test is `dpk-board-formal-model-diagram`, whose Code pane is the
 * slot; `dpk-diff` is the component that records both a comment and a change.
 */

import './index';

const MODEL = {
  module: 'lending',
  bcs: [{ id: 'collection', label: 'Books' }],
  models: [{ id: 'books', bc: 'collection', signature: 'BookId -> Book' }],
};

const DIFF = `diff --git a/lending.qnt b/lending.qnt
index 3b18e51..a9f2c3d 100644
--- a/lending.qnt
+++ b/lending.qnt
@@ -1,2 +1,2 @@
-pure val MAX_LOANS = 3
+pure val MAX_LOANS = 5
 pure val TERM_DAYS = 14`;

const LINE_ID = 'lending-revision/line/lending.qnt/R2';
const LINE_R2 = `element:${LINE_ID}`;

const BOARD = `<dpk-board-formal-model-diagram id="lending" pane="code">
    <script type="application/json">${JSON.stringify(MODEL)}</script>
    <dpk-diff id="lending-revision" slot="code" view="unified">
      <script type="text/x-diff">${DIFF}</script>
    </dpk-diff>
  </dpk-board-formal-model-diagram>`;

type WithApi = HTMLElement & {
  readonly api: {
    readonly ready: Promise<void>;
    readonly comments: readonly { readonly target: { readonly id: string } }[];
    readonly actions: readonly { readonly type: string; readonly target: { readonly id: string } }[];
    readonly stale: readonly { readonly action: { readonly type: string }; readonly reason: string }[];
  };
};

const settle = async (element: HTMLElement): Promise<void> => {
  for (let index = 0; index < 6; index += 1) {
    await Promise.resolve();
    const updating = Reflect.get(element, 'updateComplete');
    if (updating instanceof Promise) await updating;
  }
};

/**
 * The host is built through the parser, so the markup arrives as nodes and not as a string written into it.
 * The markup is wrapped, since a leading `<script>` would be moved into the document's head.
 */
const mount = async (tag: 'dpk-app' | 'dpk-view-plain', inner: string): Promise<WithApi> => {
  const host = document.createElement(tag);
  host.setAttribute('storage', 'memory');
  const parsed = new DOMParser().parseFromString(`<div>${inner}</div>`, 'text/html');
  const wrapper = parsed.body.firstElementChild;
  host.append(...Array.from(wrapper?.childNodes ?? [], (node) => node.cloneNode(true)));
  document.body.append(host);
  await (host as WithApi).api.ready;
  await settle(host);
  return host as WithApi;
};

const HEAD = '<script type="application/json">{"title":"Lending"}</script>';

const mountView = (): Promise<WithApi> => mount('dpk-view-plain', `${HEAD}${BOARD}`);

const mountApp = (): Promise<WithApi> =>
  mount('dpk-app', `${HEAD}<dpk-page name="lending" label="Lending">${BOARD}</dpk-page>`);

const diffOf = (host: HTMLElement): HTMLElement => {
  const found = host.querySelector('dpk-diff');
  if (!(found instanceof HTMLElement)) throw new Error('no dpk-diff');
  return found;
};

/** The changes the draft holds, as `[type, target id]`: the comments are in `api.actions` too. */
const suggestionsIn = (host: WithApi): readonly (readonly string[])[] =>
  host.api.actions
    .filter((action) => action.type !== 'comment')
    .map((action) => [action.type, action.target.id] as const);

const codePaneOf = (host: HTMLElement): Element | null | undefined =>
  host.querySelector('dpk-board-formal-model-diagram')?.shadowRoot?.querySelector('#fm-pane-code');

/** What the component does when the reader posts a comment or suggests a change on a line. */
const postComment = (diff: HTMLElement, body: string): boolean =>
  diff.dispatchEvent(
    new CustomEvent('dpk-comment-submit', {
      detail: { target: LINE_R2, body },
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  ) === false;

const suggest = (diff: HTMLElement, text: string): boolean =>
  diff.dispatchEvent(
    new CustomEvent('dpk-element-action', {
      detail: { type: 'SUGGEST_CHANGE', target: LINE_R2, payload: { text } },
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  ) === false;

afterEach(() => {
  document.body.replaceChildren();
});

describe('a board slots a component it does not own', () => {
  it('draws the slot as the Code pane of a board embedded in a view', async () => {
    const view = await mountView();
    expect(codePaneOf(view)?.hasAttribute('hidden')).toBe(false);
    expect(diffOf(view).hasAttribute('slot')).toBe(true);
  });

  it('records a slotted diff’s line comment and suggestion in the view’s draft', async () => {
    const view = await mountView();
    const diff = diffOf(view);

    expect(postComment(diff, '上限は 3 のはず')).toBe(true);
    expect(suggest(diff, 'pure val MAX_LOANS = 4')).toBe(true);
    await settle(view);

    expect(view.api.comments.map((comment) => comment.target.id)).toEqual([LINE_ID]);
    expect(suggestionsIn(view)).toEqual([['SUGGEST_CHANGE', LINE_ID]]);
    // An applied suggestion is not stale: the enclosing template reports what the diff replayed.
    expect(view.api.stale.map((entry) => [entry.action.type, entry.reason])).toEqual([]);
  });

  it('records them in the app’s draft when the board is the page’s content', async () => {
    const app = await mountApp();
    const diff = diffOf(app);
    const board = app.querySelector('dpk-board-formal-model-diagram');
    if (board === null) throw new Error('no board');
    // The app reads only the board's snapshot, and re-derives when the board says its targets moved.
    const announced = vi.fn();
    board.addEventListener('dpk-comment-targets-change', announced);

    expect(postComment(diff, '上限を上げる理由は?')).toBe(true);
    expect(suggest(diff, 'pure val MAX_LOANS = 4')).toBe(true);
    await settle(app);
    // A suggestion leaves the diff's targets as they are, only its results change: the board
    // has to announce that too, or the app keeps listing the change as target-missing.
    expect(announced).toHaveBeenCalled();

    // Inside a page a target ends with the page it points into (docs/boards/index.md).
    expect(app.api.comments.map((comment) => comment.target.id)).toEqual([`${LINE_ID}@lending`]);
    expect(suggestionsIn(app)).toEqual([['SUGGEST_CHANGE', `${LINE_ID}@lending`]]);
    // The board announces the diff's results to the app, or its change reads as target-missing.
    expect(app.api.stale.map((entry) => [entry.action.type, entry.reason])).toEqual([]);
  });

  it('does not rebuild a board’s commentTargets when the app resolves sidebar hashes on navigation', async () => {
    const app = (await mount(
      'dpk-app',
      `${HEAD}<dpk-page name="other" label="Other"><dpk-view-plain><script type="application/json">{"title":"Other"}</script><p>hi</p></dpk-view-plain></dpk-page><dpk-page name="third" label="Third"><dpk-view-plain><script type="application/json">{"title":"Third"}</script><p>hi</p></dpk-view-plain></dpk-page><dpk-page name="lending" label="Lending">${BOARD}</dpk-page>`,
    )) as WithApi & { hashFor(patch: Record<string, string>): string; navigate(patch: Record<string, string>): void };
    const board = app.querySelector('dpk-board-formal-model-diagram');
    if (board === null) throw new Error('no board');
    app.navigate({ page: 'other' });
    await settle(app);

    const spy = vi.spyOn(board as unknown as { commentTargets: readonly unknown[] }, 'commentTargets', 'get');
    for (let i = 0; i < 20; i += 1) {
      expect(app.hashFor({ page: i % 2 === 0 ? 'lending' : 'other' })).toContain('#');
    }
    expect(spy).not.toHaveBeenCalled();
    app.navigate({ page: 'third' });
    await settle(app);
    expect(spy).not.toHaveBeenCalled();
  });
});
