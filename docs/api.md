# Attributes, persistence, navigation, and Element API

Read this page when configuring root attributes, relying on storage or URL hash navigation, or driving a view or board from JavaScript.

## Persistence

Drafts live in `LocalStorage`, so a reload keeps the review in progress, unless a host shares the draft among readers ([sync.md](sync.md)). A stored draft is ignored when its view does not match or when it is not version 1; an action that no longer validates is dropped on its own, not with the rest of the draft. Drafts are per-browser, and nothing is uploaded anywhere unless the page shares them.

Text the reader has typed but not sent yet — a comment in a composer, a name in an inline edit, any text field the kit renders — is kept in `sessionStorage` (key `<storage key>:unsent-text`) for the tab's session. When a reload, a republished page or a stray `Esc` closes the field, opening the same field again puts the text back, as long as the field starts from the same text it did then. Sending the text into the draft, or pressing a Cancel button beside the field, forgets it. Your own markup (a prototype's mock form) is left alone. Under `storage="off"` / `"memory"` it is kept for this page load only.

| Attribute     | Values                           | Meaning                                                                                                     |
| ------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `storage-key` | string                           | LocalStorage key override (recommended for anything a human will re-open)                                   |
| `storage`     | `off` \| `memory`                | persistence mode (default: `localStorage`)                                                                  |
| `hash`        | `off`                            | leaves `location.hash` alone (neither read nor written); navigation stays in memory (default: the hash)     |
| `notes`       | `on` \| `changes` \| `questions` | opens the side panel on load at the review comments or the questions, or the activity log (default: closed) |
| `theme`       | `light` \| `dark`                | the default color scheme (see [Color scheme](styling.md#color-scheme))                                      |

## Navigation

Navigation is the URL hash and is completely separate from draft actions: selecting an activity, story, step or note is not a page change.

- The hash is the single source of truth: sidebar selection, internal links, browser back/forward and deep links all agree.
- The element canonicalizes the hash — missing keys are filled from the content's defaults and written back with `replaceState` — so the URL is always shareable. After a draft removes the current target, the hash is re-canonicalized to something that still exists.
- Inside a Claude Artifact all of this works within the page; only a deep link from outside does not reach it ([claude-artifact.md](claude-artifact.md)).
- `data-dpk-navigate="step=next"` on any element inside the content element navigates on click; `data-dpk-comment="step:google-auth"` focuses the review composer for that target.

### Hash links

An `<a href="#...">` whose fragment contains `=` is followed as navigation (including under `hash="off"`, where the root handles plain left-clicks in memory; fragments without `=` such as `#heading` stay normal DOM anchors). Unlike `data-dpk-navigate`, an `<a href>` replaces the whole navigation rather than patching it, and the key shape depends on whether the view sits inside `<dpk-app>`:

| Context                          | `<a href>` form                                             | `data-dpk-navigate` form                                                      |
| -------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Standalone view (no `<dpk-app>`) | `#view=app&screen=cart`, `#step=google-auth`, `#tab=list`   | `view=app&screen=cart`, `step=google-auth`                                    |
| Inside `<dpk-app>`               | `#page=flow&flow.view=app&flow.screen=cart`, `#page=domain` | `view=app&screen=cart` (same page), `page=flow&flow.screen=cart` (cross-page) |

Inside `<dpk-app>`, `<a href>` must carry `page=<name>` and prefix each page's own keys with `<name>.` (an unprefixed `#screen=cart` does not match a page's navigation). `data-dpk-navigate` inside a page automatically prefixes unprefixed keys with its own page and passes `page=` and `<other>.<key>=` through unchanged. From JavaScript, `el.api.hashFor(patch)` builds a canonical `#…` link preserving other keys.

## Element API

Reach the facade with `element.api`, and wait for `element.api.ready` before the first read. A page's content answers it once the app has handed that page its part of the draft and the navigation it shows, so `comments`, `actions` and `navigation` are already the page's own (see [page.md](page.md#events)):

```js
const el = document.querySelector('dpk-view-prototype');
await el.api.ready;

el.api.state; // derived meaning state (read-only)
el.api.base; // base state, drafts not applied
el.api.actions; // draft actions
el.api.comments; // draft comments
el.api.stale; // [{ action, reason }] not applicable to the base
el.api.navigation; // resolved navigation from the hash
el.api.issues; // issues from the last rejected dispatch

el.api.dispatch({ type: 'SET_STEP_NAME', target: 'landing', payload: { name: 'LP' } });
el.api.comment('step:landing', 'ここに説明がほしい');
el.api.editComment(id, '言い直したコメント'); // new body; the comment keeps its target and place
el.api.dispatchBatch(inputs); // compound command, committed atomically
el.api.removeAction(id);
el.api.clearActions();
el.api.importDraft(actions); // replace the whole draft (exported JSON)

el.api.navigate({ step: 'google-auth' });
el.api.hashFor({ step: 'google-auth' }); // canonical "#activity=…&step=…"

el.api.snapshot(); // { base, state, navigation, actions, comments, stale, issues }
el.api.exportDraft(); // { template, frameworkVersion, exportedAt, actions }
el.api.exportBrief(); // markdown hand-off for the agent
el.api.subscribe(fn); // returns an unsubscribe function
```

`dispatch()` returns `{ ok: true, id }` or `{ ok: false, issues }`; `dispatchBatch()` returns `{ ok: true, ids }` or `{ ok: false, issues }`, and any failure rejects the whole batch. `subscribe(fn)` observes the complete snapshot — draft changes, navigation changes and rejected-dispatch issues — and a subsequent successful change clears previous issues before notifying. Navigation does not emit `dpk-change` and does not persist a draft.

Slot content reaches the page through this public API and DOM events, never through framework internals: read `state` / `base` / `actions` as immutable values, change things only with `dispatch()` / `comment()` / `navigate()`, and re-render on `dpk-change` and `dpk-navigate`.

| Event          | Detail           | Fired when                                                      |
| -------------- | ---------------- | --------------------------------------------------------------- |
| `dpk-change`   | snapshot         | draft changed / derived state changed                           |
| `dpk-navigate` | `{ navigation }` | navigation changed (a page's content element gets its own, too) |
| `dpk-error`    | `{ issues }`     | a dispatch was rejected                                         |
| `dpk-commit`   | `{ value }`      | from `dpk-inline-edit` (bubbles, composed)                      |

All events bubble and are composed.

Inside `<dpk-page>`, the app fires `dpk-navigate` on the page's content element whenever that page's part of the navigation changes — its own `api.navigate()`, another page, or the hash — with the page's own navigation as `detail.navigation`. `dpk-change` stays on the app. [page.md](page.md#events) spells both out.
