# dev-process-kit

A one-page design system and review loop for the single HTML files an agent writes and a human
reviews. The public contract is custom elements, attributes, properties, DOM events and slots —
Lit is an implementation detail.

```text
Document = Base Data (JSON baked into the HTML)
         + Page content (a view or a board: meaning model + action vocabulary)
         + Draft Actions (the human's change requests, persisted in LocalStorage)
         + Navigation State (URL hash, never a draft action)
         + Slots (author-owned light DOM UI)
```

## The three tiers

```text
dpk-app              one document: title, floating menu, review, draft, storage, hash, undo/redo
  dpk-page           one switchable subject: its name and label
    dpk-view-*       page-only content: owns the whole page, cannot be embedded
    dpk-board-*      embeddable content: can sit inside a view, or be a page
  dpk-*              a component inside the content or your own markup
```

- **A view** owns the whole page and cannot be embedded.
- **A board** is a self-contained visual surface. It can be embedded inside a view, and it can be
  the content of a page. The same element is used two ways; placement decides which.
- **A component** is embeddable only and never fills a page.

Each has a page of its own under `docs/views/`, `docs/boards/` and `docs/components/`; a component
such as [`dpk-alternatives`](components/alternatives.md), for instance, lays out the options a
decision weighed and which one it took.

The page content owns meaning: what a "step", a "story" or a sticky note _is_, and which actions
apply to it. Your HTML owns the content.

## Choose a root

A document has exactly one root element, directly in `body`:

| Root          | Use it when                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `<dpk-app>`   | the page is a view or a board, or several of them as pages: the kit draws the title, the sidebar of pages and each content            |
| `<dpk-plain>` | you write the whole page yourself, layout and navigation included: the kit adds only the floating menu, the side panel and the review |

Pick `<dpk-app>` unless the page already has a layout of its own that the kit's title and sidebar
would duplicate, such as a landing page or a long document with its own table of contents.
`<dpk-plain>` reads the plain view's base data, and its children are the page as written
([views/plain.md](views/plain.md#a-page-of-your-own-dpk-plain)).

## Choose a view

Pick the one view whose subject is what you need to agree on with the reader.

| Agree on                                   | View                        |
| ------------------------------------------ | --------------------------- |
| Scope and release slicing                  | `dpk-view-usm`              |
| Screen flow and what each step looks like  | `dpk-view-prototype`        |
| An explanation walked through step by step | `dpk-view-slides`           |
| Design docs and the tasks under them       | `dpk-view-task-board`       |
| Who decides what, between two parties      | `dpk-view-delegation-poker` |
| Anything else                              | `dpk-view-plain`            |

## Choose a board

A board can be a page's content, or sit inside a view.

| Agree on                                   | Board                            |
| ------------------------------------------ | -------------------------------- |
| Domain events, commands and causality      | `dpk-board-event-storming`       |
| Rules of a story, with concrete examples   | `dpk-board-example-mapping`      |
| Loose ideas to group, cluster and connect  | `dpk-board-whiteboard`           |
| Schema changes                             | `dpk-board-er-diagram`           |
| States and transitions                     | `dpk-board-state-diagram`        |
| Message order                              | `dpk-board-sequence-diagram`     |
| Dependencies and cycles                    | `dpk-board-dependency-graph`     |
| Services and boundaries                    | `dpk-board-architecture-map`     |
| A business process in pools and lanes      | `dpk-board-bpmn`                 |
| A topic and its subtopics                  | `dpk-board-mind-map`             |
| Cards in columns                           | `dpk-board-kanban`               |
| A formal model: state, actions, invariants | `dpk-board-formal-model-diagram` |

Every page is a `<dpk-page name="…">` inside one `<dpk-app>`. A page holds one view or board; a
board inside a view is embedded, a board directly inside a page is the page. The app has one
title, one review, one draft and one brief for every page, so the reader reviews and hands off
once, and a comment can point from one page to another: see [page.md](page.md).

Decisions you still need from the reader are not a view of their own: any view or board can ask
them with [Questions (grill)](#questions-grill).

## Load it

Load one entry from jsDelivr, with the version pinned: a page has to keep working when a new
version is published, so never generate HTML against a floating URL such as `@latest`.
`<version>` below is the version these docs belong to — the `v<version>` Git tag you are reading
them at.

| Entry                                                                                                                              | Use it when                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `views/usm.js` / `views/prototype.js` / `views/plain.js` / `views/slides.js` / `views/task-board.js` / `views/delegation-poker.js` | the page is that view                                        |
| `boards.js`                                                                                                                        | the page uses a board, embedded or as its content            |
| `components.js`                                                                                                                    | the page uses components without a view                      |
| `sync.js`                                                                                                                          | the page shares its draft among readers ([sync.md](sync.md)) |
| `index.js`                                                                                                                         | one URL for every element (not `sync.js`)                    |

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/views/prototype.js"></script>
```

A view entry registers that view, `<dpk-app>`, `<dpk-page>`, the review and inline editing;
`views/plain.js` registers `<dpk-plain>` too.
Add `boards.js` when the page uses a board — this is how `dpk-board-event-storming`,
`dpk-board-example-mapping`, `dpk-board-whiteboard` and the rest are loaded, embedded in a view or
hosted as a page's content. Add `components.js` when the page uses components the view does not
carry. `index.js` is the union of the element entries; `sync.js` defines no element and is
loaded on its own.

The page sidebar's **+** menu does not need every entry up front: it offers the views and boards
that can be a page of their own, and loads `views/<name>.js` or `boards.js` from the same version
when the reader picks one ([page.md](page.md#load-it)).

## Minimal document

```html
<dpk-app storage-key="my-flow">
  <script type="application/json">
    { "title": "Signup" }
  </script>

  <dpk-page name="flow" label="Flow">
    <dpk-view-prototype>
      <!-- base data: the initial meaning state -->
      <script type="application/json">
        { "title": "Signup", "activities": [] }
      </script>

      <!-- your markup, slotted into framework chrome -->
      <p slot="header">…</p>
      <div slot="main">…</div>
    </dpk-view-prototype>
  </dpk-page>
</dpk-app>
```

One HTML file holds exactly one root: here a `<dpk-app>`. Its sidebar of pages names the document at its top and
lists the pages; the sidebar's **+** adds a page
([page.md](page.md)). What goes inside the base data, and which light DOM a view
matches, is the view's business: each view documents its own shape under `docs/views/`.

## Page height

Every view and board is a bounded shell: the floating menu floats over it, and the sidebar, main
column and side panel each scroll on their own. That
needs the document's height on the root element (`dpk-app` below; the same rule for `dpk-plain`), and the same `<style>` block hides the
element until its custom element is defined, so the light DOM inside (your markup, the base
data's text) does not flash on screen before the kit's own chrome paints over it — `loadKit` /
the jsDelivr `<script type="module">` runs after the document parses, so without this the page is
briefly just your content with none of the kit's UI:

```html
<style>
  html,
  body {
    height: 100%;
    margin: 0;
  }
  dpk-app {
    display: block;
    height: 100%;
  }

  /* Hide the root element until it upgrades, so its light DOM does not flash
     before the kit paints. The animation is a safety net: if the script never
     loads, the content still shows after a couple of seconds instead of
     staying hidden forever. */
  body > :not(:defined) {
    visibility: hidden;
    animation: dpk-reveal 0s 2s forwards;
  }
  @keyframes dpk-reveal {
    to {
      visibility: visible;
    }
  }
</style>
```

Put the element directly in `body`, with no wrapper or padding around it. This one form works in a
local file and inside a Claude Artifact ([claude-artifact.md](claude-artifact.md)); do not size the
element with `100vh` / `100dvh`, which overflows a host that pads the page. Without a height, the
app falls back to the window's height (less a Claude Artifact's safe-area padding), so it still
fills the window. Set the height anyway: the fallback assumes the element is the whole page, and
only the height you give it follows the page you actually wrote.

`body > :not(:defined)` only ever matches the one root element — ordinary elements are always
"defined" — so it works whichever root the page uses (`<dpk-app>`, `<dpk-plain>`, a view or board on its own, or
a component such as `<dpk-board-er-diagram>`), with nothing to rename when you change it.

## Base data

> **Base data comes first.** The base data is the **first** `<script type="application/json">` child of its content element (`<dpk-app>`, `<dpk-view-*>`, `<dpk-board-*>` or a component). The [questions](#questions-grill) block (`data-dpk-grill`) and the [change log](#change-notices) block (`data-dpk-changes`) are written **after** it — either of the two first, but never before the base data. This is the page's contract, not a detail of the current build: released bundles up to `0.2.1` (the latest on npm) read a component's first JSON child as its base data and do not skip the option blocks, so an option block written first opens the page to an error banner such as `Invalid key: Expected "states" but received undefined`. The current sources do skip both blocks, but a page is read by whichever bundle its URL pins, so never rely on that. Write the attribute exactly too — a stray character in `data-dpk-grill` makes the block an ordinary JSON child, which the element then reads as base data. `src/docs-script-order.test.ts` fails if any HTML example in `docs/**` or `README.md` writes an option block first.

The base data is the state the content would render with zero draft actions. It is JSON, baked into the HTML, and it has **no envelope**: the custom element already names the view and the script URL already pins the version, so `{ "activities": [] }` is the whole document, not `{ "view": …, "schema": …, "data": … }`. Keep it free of drafts, revisions and framework metadata.

Each view or board parses its own shape with strict validation: an unknown key is an error, not a silent no-op, and the element renders an error banner and starts from an empty state. Missing optional collections default to empty arrays, so a minimal document is often just `{ "title": "…" }`.

### Escaping inside the JSON script block

The base data lives inside an HTML `<script>` element, so a literal `</script>` anywhere in the text — including inside a JSON string — closes the block early: the tail of the JSON becomes page markup and the page falls back to the error banner. Escape the solidus:

```json
{ "body": "… <script>alert(1)<\/script> …" }
```

`\/` is valid JSON and parses back to `/`. This matters for any view whose bodies contain HTML or code fences (a step description quoting a script tag, for example).

## Ids

Ids come from the HTML and are the contract between the base data and the draft actions. Never generate them randomly at runtime for content that lives in the base: if the concept changes, change the id; if it survives a regeneration, keep it.

- Ids are referenced as `"<type>:<id>"` in DOM attributes and in the review (`step:google-auth`).
- An id has to be unique where it identifies a path element or a slot; a duplicate is a parse error. Which ids that covers, and which characters are allowed, is the content's rule — see its page.
- Ids created _by the UI_ (for example "add step") are generated once from the name and then live inside the draft action, so they are stable from that point on.

## Draft actions

A draft action is a structured change request produced by a human in the browser. It is also the canonical payload handed back to the agent:

```json
{
  "id": "k3f9ab12:7",
  "type": "SET_STEP_NAME",
  "target": { "type": "step", "id": "google-auth" },
  "payload": { "name": "Google でログイン" },
  "createdAt": "2026-02-01T09:12:44.918Z"
}
```

`id` is the action's own identity, written `<writer>:<seq>`: the writer is one random id per browser, kept in `localStorage`, and `seq` counts that browser's actions up from 1. It is used to delete the action and to tell which actions the [change log](#change-notices) says were handled. `createdAt` is set by the browser, and `note` is an optional free-form note. Everything else is the content's vocabulary: there is no generic `SET_FIELD` / `DELETE` / `MOVE`. An action describes the desired end state, so replaying a draft produces the same page every time.

### Targets

A target is `{ "type": …, "id": … }`, written `type:id` in DOM attributes and in the review. Nested entities use a **path** as the id, because a bare name is not unique across parents:

```text
step:onboarding.account.landing
```

The path states _where_ the target lives, which is the difference between "rename the `landing` step" and a wrong guess at which story's `landing` was meant. A bare id is accepted while it resolves uniquely; dispatch stores canonical paths, and ambiguous shorthand never picks the first match. `{ "type": "page", "id": "<view name>" }` means "the page as a whole".

### Validation and staleness

- **Schema validation** at `dispatch()`: unknown action types and malformed payloads are rejected with issues in the `dpk-error` event, and nothing is persisted.
- **Applicability** is checked at derive time: an action that cannot apply is not applied. Once the page has read everything its targets live in (its base, its questions, every page of a `<dpk-app>`), an action whose target no longer exists (`target-missing`) is dropped from the draft automatically — comments included. The exception is a target inside a component (`element:<component>/…`, such as a checklist item or a formal-spec clause), which a component registers on its own schedule: that action stays as **stale**. A stale action (`target-missing`, `constraint-violated`, `unsupported-action-type`) is greyed out in the review with its reason, and the brief lists it in a section of its own ("Not applicable to the current base"), apart from the pending comments and changes.
- A no-op patch — the base already says exactly that — is dropped automatically on the next derive. That is how a draft cleans itself when the agent applies it and regenerates the HTML.
- The draft is the **plain log** of what the reader did, in order: adding a note and deleting it again shows both steps, and so does moving a story away and back. Adjacent patches to the same target still replace one another, so editing a field twice in a row leaves one entry, not one per keystroke.
- The reader can **undo and redo** this log — Cmd+Z/Ctrl+Z and Shift+Cmd+Z/Ctrl+Shift+Z/Ctrl+Y, or the buttons in the floating menu — ignored while focus is in a text field so native text-editing undo keeps working. Undo removes the draft's last entry (comments included) and redo replays it; the entries one `dispatchBatch()` recorded (a Kanban bulk move, say) are undone and redone together; dispatching a new action clears the redo stack. The redo stack does not survive a reload. **Clear all** is not part of the log: it asks first, and neither undo nor redo brings the draft back.
- `comment` actions accumulate. They are draft actions, not a second channel, and their targets are the page's meaning elements — plus, from [element comment mode](#element-comment-mode), one `node:` target per element the reader picked, named by a locator rather than by the page's own model.

## Persistence

Drafts live in `LocalStorage`, so a reload keeps the review in progress, unless a host shares the draft among readers ([sync.md](sync.md)). A stored draft is ignored when its view does not match or when it is not version 1; an action that no longer validates is dropped on its own, not with the rest of the draft. Drafts are per-browser, and nothing is uploaded anywhere unless the page shares them.

Text the reader has typed but not sent yet — a comment in a composer, a name in an inline edit, any text field the kit renders — is kept in `sessionStorage` (key `<storage key>:unsent-text`) for the tab's session. When a reload, a republished page or a stray `Esc` closes the field, opening the same field again puts the text back, as long as the field starts from the same text it did then. Sending the text into the draft, or pressing a Cancel button beside the field, forgets it. Your own markup (a prototype's mock form) is left alone. Under `storage="off"` / `"memory"` it is kept for this page load only.

| Attribute     | Values                           | Meaning                                                                                                     |
| ------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `storage-key` | string                           | LocalStorage key override (recommended for anything a human will re-open)                                   |
| `storage`     | `off` \| `memory`                | persistence mode (default: `localStorage`)                                                                  |
| `hash`        | `off`                            | leaves `location.hash` alone (neither read nor written); navigation stays in memory (default: the hash)     |
| `notes`       | `on` \| `changes` \| `questions` | opens the side panel on load at the review comments or the questions, or the activity log (default: closed) |
| `theme`       | `light` \| `dark`                | the default color scheme (see [Color scheme](#color-scheme))                                                |

## Navigation

Navigation is the URL hash and is completely separate from draft actions: selecting an activity, story, step or note is not a page change.

- The hash is the single source of truth: sidebar selection, internal links, browser back/forward and deep links all agree.
- The element canonicalizes the hash — missing keys are filled from the content's defaults and written back with `replaceState` — so the URL is always shareable. After a draft removes the current target, the hash is re-canonicalized to something that still exists.
- Inside a Claude Artifact all of this works within the page; only a deep link from outside does not reach it ([claude-artifact.md](claude-artifact.md)).
- `data-dpk-navigate="step=next"` on any element inside the content element navigates on click; `data-dpk-comment="step:google-auth"` focuses the review composer for that target.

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

| Event          | Detail           | Fired when                                                      |
| -------------- | ---------------- | --------------------------------------------------------------- |
| `dpk-change`   | snapshot         | draft changed / derived state changed                           |
| `dpk-navigate` | `{ navigation }` | navigation changed (a page's content element gets its own, too) |
| `dpk-error`    | `{ issues }`     | a dispatch was rejected                                         |
| `dpk-commit`   | `{ value }`      | from `dpk-inline-edit` (bubbles, composed)                      |

All events bubble and are composed. `dpk-comment-panel` (the review) and `dpk-inline-edit` (the inline editor, `docs/components/inline-edit.md`) are registered by every entry; a view or a board is page content, not a component — a view owns the page, a board can be embedded or own it — and its comments and element actions go into the page's draft. `dpk-formal-spec` (verified properties restated in plain words, `docs/components/formal-spec.md`) is a component; its comments work the same way. So is `dpk-diff` (the output of `git diff`, GitHub-style, with line comments and suggested changes, `docs/components/diff.md`), and `dpk-video` (a video made of the page's own HTML and CSS on one clock, with comments on a moment, `docs/components/video.md`). `dpk-diagram` (a sketch of boxes and lines composed from `dpk-diagram-node` / `dpk-diagram-edge` / `dpk-diagram-group` children, with comments on each part, `docs/components/diagram.md`) is a component too. `dpk-comment-popover` (`docs/components/comment-popover.md`) is that same contextual composer on its own, for markup that is not one of these: wrap any trigger in it and toggle `open`. `dpk-tooltip` (`docs/components/tooltip.md`) is the kit's own hover card, the one a shortened diagram label is explained in: wrap a trigger in it, or point it at markup with `showFor`. Each view and board has a page under `docs/views/` or `docs/boards/`; each component under `docs/components/`.

Inside `<dpk-page>`, the app fires `dpk-navigate` on the page's content element whenever that page's
part of the navigation changes — its own `api.navigate()`, another page, or the hash — with the
page's own navigation as `detail.navigation`. `dpk-change` stays on the app. [page.md](page.md#events)
spells both out.

## Slots and styling

| Slot         | Notes                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `header`     | appended after the page title, at the head of the main column (see [Framework chrome](#framework-chrome))                                                  |
| `sidebar`    | appended after the view sidebar content                                                                                                                    |
| `panel`      | a section of the side panel: `<dpk-panel-section>` children — see [dpk-panel-section](components/panel-section.md)                                         |
| `aside`      | deprecated: a child with `slot="aside"` becomes a section of the side panel, named by its `aria-label` (or **Notes**)                                      |
| `main`       | appended after the view main content                                                                                                                       |
| `footer`     | appended after the framework footer                                                                                                                        |
| `preview`    | view-specific; the view documents how it matches your markup                                                                                               |
| `supplement` | supporting material (an ERD, a checklist, a sequence diagram), each a section of the side panel named by its `data-name` — see [Supplements](#supplements) |

### Framework chrome

Every page has the same two pieces of chrome, drawn by the element that owns the page: the app, or
the view or board when it is used on its own. They hold no meaning of yours, and neither is a
draft action.

- **The title bar** of a view or board used on its own is the head of the main column, in the
  page's flow: the kit's mark and the page's title as its `h1` (ellipsized, with the whole title
  on hover), then the content's own header controls and your `slot="header"` markup. It scrolls
  away with the page; a content that fills its column (a canvas) keeps it as a row above the
  canvas. `<dpk-app>` draws no title bar: its title is at the top of its sidebar of pages
  ([page.md](page.md)).
- **The floating menu** carries the kit's controls, in one row or one column: the grip, undo and
  redo, Check Mode, [element comment mode](#element-comment-mode) and the changes bell, the
  review's toggles (**Review comments**, **Activity log**, and **Questions** while the page asks
  any), the side panel's sections, the settings gear,
  then where sharing the draft stands (while a host shares it) and the light/dark toggle. When
  `<dpk-app>` draws its sidebar of pages, the bell, the gear and the light/dark toggle stand at the
  bottom of that sidebar instead. The **Review comments** and **Questions** buttons open the [side panel](components/panel-section.md) on that
  section and close it while it shows that section. **Activity log** opens in its own window beside
  the floating menu, on the side of the menu with more room, and closes on a second press, a press
  outside it or Escape; the side panel stays as it is. The side panel's other sections — each
  `slot="panel"` section, supplement and section a component adds — are behind one button that
  opens a menu of them, with their labels and badges. The gear opens the **Settings** (設定) dialog, a modal
  over the page: a column of categories on the left and the chosen one beside it. **General** holds
  the [language](#language), the light/dark choice and the [text submit key](#text-submit-key);
  **Display** holds the page's own switches when it has any; a view adds its own categories (a story
  map's statuses, members, labels). The dialog opens on the first category. Its ×, Escape or a press
  outside it closes it and puts the focus back on the gear. Under 720px wide it fills the screen and
  the categories are a row along its top.

  The menu opens docked at the top of the right edge. The reader drags it by its grip; while it is
  carried, an outline shows the edge it would land on, and on release it snaps to the nearest edge.
  Its orientation follows that edge, so it is one row along the top or bottom and one column along
  the left or right. Focusing the grip and pressing an arrow key docks it to that edge, and Home /
  End send it to the start or the end of the edge it is on. Where it was left is remembered per
  content (`localStorage` key `dev-process-kit:menu:<content>`) and clamped into the window on
  restore and on resize; it is the reader's own state, never part of the draft and never sent to
  the agent. While it is docked to the right edge, the shell publishes the room it takes as
  `--dpk-floating-menu-clearance` (`0px` elsewhere): the title bar keeps a gutter of that width on
  the right, and so does a filled main column on a screen wider than 720px, so the menu does not
  cover them. Use the same property to keep your own right-hand controls clear of it.

  An open [side panel](components/panel-section.md) reaches the right edge of the screen, so the
  menu comes in with it and rests along the panel's left edge, at the right end of the main column:
  the column keeps the menu's room as a gutter there, so neither the menu nor the panel covers the
  page. Closing the panel — or docking the menu to another edge — puts the menu back at the edge of
  the screen.

A page inside `<dpk-app>` draws neither of them: the app owns the screen. Its own header controls
sit in a bar at the top of the page instead, with no title of their own, since the app's title
already names the document and there is one of each of these per screen.

Icon buttons name themselves with a tooltip and an `aria-label`. Everything in the floating menu has
a keyboard path: Tab reaches each button, the shortcut above it works anywhere on the page, and
Escape with the focus in the side panel closes the panel, the review included.

Framework chrome (shell, sidebar, review, preview frames) is Shadow DOM; everything you write stays in the light DOM, so your CSS and JS work normally. The `--dpk-*` custom properties declared on `:host` are inherited into your content, so you can reuse the palette without importing anything:

```text
--dpk-paper --dpk-paper-raised --dpk-paper-sunken --dpk-paper-inset
--dpk-ink --dpk-ink-soft --dpk-ink-faint
--dpk-rule --dpk-rule-strong --dpk-rule-hover
--dpk-accent --dpk-accent-strong --dpk-accent-bright --dpk-accent-soft --dpk-accent-ink
--dpk-blue --dpk-blue-strong --dpk-blue-soft --dpk-green --dpk-green-soft
--dpk-amber --dpk-amber-soft --dpk-violet --dpk-violet-soft
--dpk-danger --dpk-danger-soft --dpk-shade
--dpk-display --dpk-body --dpk-mono
--dpk-text-2xs --dpk-text-xs --dpk-text-sm --dpk-text-md --dpk-text-lg --dpk-text-xl --dpk-text-2xl --dpk-text-3xl
--dpk-radius-xs --dpk-radius-sm --dpk-radius --dpk-radius-lg --dpk-radius-xl
--dpk-shadow-xs --dpk-shadow-sm --dpk-shadow --dpk-shadow-lg --dpk-bevel --dpk-focus
--dpk-ease --dpk-ease-spring --dpk-glass --dpk-dots
```

Your text already inherits `--dpk-ink`, the colour for anything meant to be read: prose, list items, table cells. `--dpk-ink-soft` is for secondary text beside it (captions, meta, labels) and `--dpk-ink-faint` for hints and placeholders; neither is a body-text colour.

`--dpk-bevel` is the top-edge highlight of a raised surface (combine it with a shadow: `box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm)`), `--dpk-glass` a translucent background for floating chrome (pair it with `backdrop-filter`), and `--dpk-dots` a dot-grid `background` layer for canvases.

Slot content reaches the page through the public API and DOM events, never through framework internals: read `state` / `base` / `actions` as immutable values, change things only with `dispatch()` / `comment()` / `navigate()`, and re-render on `dpk-change` and `dpk-navigate`.

### Color scheme

Every view renders light or dark, and the reader flips it with a sun / moon toggle (in the floating menu, or at the bottom of `<dpk-app>`'s sidebar of pages) or in the settings. The scheme is decided in this order, strongest first:

1. the reader's toggle — remembered per browser for every page of the origin (for this page load only under `storage="off"` / `"memory"`); toggling back to the default forgets it
2. the `theme` attribute on the content element
3. `<html data-theme="light|dark">` on the page — how a host such as the Claude Artifact viewer passes its reader's choice down
4. the OS preference (`prefers-color-scheme`)

The app sets `color-scheme` on itself, and the color tokens switch with it, so author content that uses `var(--dpk-*)` follows without extra CSS. Hard-coded colors do not: write page CSS with the tokens, and do not paint `html` / `body` with a fixed background (leave the page ground to the view). A mockup that must stay light can set `color-scheme: light` on its own container. A component used on its own follows the page's `color-scheme` (light when the page declares none).

### Text submit key

Every multi-line text field on the page — comment boxes, review replies and suggestions, speaker
notes, UI notes, a free-text Grill answer, and a `multiline` [inline edit](components/inline-edit.md)
such as a card description — saves on the same key. The reader picks it in the settings'
**General** category, under **Save text with** (テキストフォームの保存):

| Choice                        | Saves on                                                           | Inserts a line break                            |
| ----------------------------- | ------------------------------------------------------------------ | ----------------------------------------------- |
| `Command` + `Enter` (default) | `Command` + `Enter` on Apple platforms, `Ctrl` + `Enter` elsewhere | `Enter`, `Shift` + `Enter`                      |
| `Enter`                       | `Enter`                                                            | `Shift` + `Enter`, `Command` / `Ctrl` + `Enter` |
| `Shift` + `Enter`             | `Shift` + `Enter`                                                  | `Enter`, `Command` / `Ctrl` + `Enter`           |

The choice is named as the reader's keyboard names it (`Command` on Apple platforms, `Ctrl`
elsewhere), and a hint beside a field ("Ctrl + Enter to save") follows it. No key saves while an
input method is composing, including the `Enter` that confirms a conversion. One-line inputs (a
title, a tag, a table cell) keep committing on `Enter`.

The pick is remembered per browser for every page of the origin, like the color scheme
(`localStorage` key `dev-process-kit:text-submit-key`; for this page load only under
`storage="off"` / `"memory"`). Picking the default forgets it. While a page runs, the choice is on
`<html data-dpk-text-submit>` (absent for the default), so components on the page and in other
bundles read the same value.

### Theme

`--dpk-accent*` and `--dpk-blue*` come from two inputs, `--dpk-brand-primary` and `--dpk-brand-secondary`. The kit already redeclares them from these two inputs on every component's host and on the document `:root`, so setting them there is enough — a class in your own page CSS, or an inline `style`, on any ancestor up to and including the `<html>` root. For a point in the tree with neither boundary (light DOM slotted into an already-instantiated component, an app screen a view renders with its own brand), set the two inputs on an element that also carries the `data-dpk-theme` attribute (shipped with the CSS atoms, so it travels with them); every `.dpk-btn`, chip, badge, input, card, link and focus ring under that element then recolors to match, in both color schemes. Leave the inputs unset and an element keeps the kit's own indigo-violet and blue. This is how a prototyped application screen can carry its own brand inside `dpk-view-prototype` while the kit's own chrome stays `dev-process-kit`'s colors (see [Prototype](views/prototype.md)).

### Language

The kit's own text — the review, the kit's chrome, board controls and the titles of draft actions — follows the page's `lang`. Every element uses the closest `lang` attribute: its own, then its ancestors', through shadow roots. Only the primary subtag counts (`ja-JP` is `ja`). The kit ships English (`en`) and Japanese (`ja`); a missing or unsupported `lang` renders English.

```html
<html lang="ja">
  …
  <dpk-app lang="ja">
    <dpk-page label="Checkout">
      <dpk-view-usm storage-key="checkout-usm">…</dpk-view-usm>
    </dpk-page>
  </dpk-app>
</html>
```

Write `lang` on `<html>`, and also on the root (`<dpk-app>` or `<dpk-plain>`) for when you do not control `<html>` (a Claude Artifact wraps your file in its own document). Do not write it on a page or a content element inside the root: the closest `lang` wins, so it would outrank the reader's language pick, which the root applies to itself. The language is read when the element connects; changing `lang` afterwards has no effect.

The reader picks another language the kit ships in the settings' **General** category. The pick switches the app and every element inside it, and is remembered per origin (`localStorage` key `dev-process-kit:locale`) unless `storage` is `off` or `memory`. Picking the page's own language forgets the pick. The app applies a pick by setting its own `lang`, so do not read that attribute back as the page's language. Your content (base data, slot markup, a board's `heading`) is never translated. The hand-off brief keeps its headings and instructions in English for the agent; the action titles in it follow the page's language.

### Sidebar width and folding

The reader can resize the content sidebar by dragging the edge that faces the main column, or by focusing that edge and pressing the arrow keys (they move the edge; Shift for larger steps, Home / End for the narrowest and widest). Double-clicking the edge restores the content's default width. The width stays between 180px and 560px and is remembered per content for the whole app (`localStorage` key `dev-process-kit:sidebar-width:<content>`) unless `storage` is `off` or `memory`. A side with nothing in it has no edge and no button.

The round button on that edge folds the sidebar away entirely; a button floating at that end of the main column brings it back (both are ordinary buttons, so Tab and Enter / Space work, and they carry `aria-expanded`). The folded state is remembered the same way as the width (`localStorage` key `dev-process-kit:sidebar-collapsed:<content>`). Grill has no such button: its own Questions / Review button already folds its rail.

The side panel on the right (the `panel` slot) resizes between 280px and 560px and is kept under its own key; see [dpk-panel-section](components/panel-section.md#reading).

### Version

The page runs the version of `dev-process-kit` its own URL pins, and the settings offer no
other: a page defines a custom element once, so switching versions needs a fresh page. A
`?dpk-version=<version>` on the page's URL hands the page to that version instead — the entry the page
loads imports that version's same entry from jsDelivr and defines nothing itself. Nothing else about
the page changes — the markup and base data stay the ones you wrote, so a version older than the page
may not render everything in it.

- Only an exact version is honoured (`1.2.3`, `1.2.3-beta.1`); anything else, or the version already running, leaves the page on its pinned version. When the version asked for cannot be loaded (it does not exist, or lacks that entry), the pinned version runs the page and logs why.
- A version from before this switch was built in renders no control of its own; the entry that handed the page over then puts a select into the content's `header` slot. It lists the published versions, and `Pinned by the page` while the URL asks for another one, so the reader can always come back.
- Your pinned URL stays the contract: never write `?dpk-version=` into a link to make a page run another version, and never load `@latest`. The parameter is for the reader trying a version out by hand.
- `window.devProcessKit` names the version that defined the elements (`version`), the views it registered (`views`), and the query parameter above (`versionParam`).

### Supplements

Slot each piece of supporting material as its own element with a `data-name`:

```html
<section slot="supplement" data-name="ERD"><dpk-board-er-diagram>…</dpk-board-er-diagram></section>
<section slot="supplement" data-name="Checklist">
  <ul>
    …
  </ul>
</section>
<section slot="supplement" data-name="Sequence">
  <dpk-board-sequence-diagram>…</dpk-board-sequence-diagram>
</section>
```

Each supplement is a section of the side panel, labelled by its `data-name` (one without a name is labelled **Notes**), after **Detail** and in the order written together with the `slot="panel"` sections, and before the review's sections. The floating menu's panel button lists the supplement, and picking it opens the panel on it (see [Framework chrome](#framework-chrome)). The panel shows one section at a time and follows supplements added later; in a [`<dpk-page>`](page.md) the page's panel shows its content's supplements after its own sections. A supplement may hold the boards (load `components.js` too). Selecting an element of a board in the supplement on show turns the panel to its **Detail**, which leads back to that supplement (`Back to <name>`, or `Esc` in the detail).

The `memo` slot is gone: content left in `slot="memo"` is not shown, and the console says so. Wrap it in a `slot="supplement"` element instead.

## Review and the hand-off

The review's `Copy changes & comments` button puts the hand-off brief on the clipboard: readable markdown that ends with the canonical draft JSON. A comment written on a selection names the quoted words on a `quote:` line above the comment body, so the agent reads the comment against the words it is about. A comment's card names where it was left, and that name is a button while the page marks the target: pressing it takes the reader there — the same move as a change's **Show** ([Change notices](#change-notices)), including a target a pane or a tab keeps out of sight and a target of another page of an app. A comment on the whole page keeps the name as a label, since there is nowhere to go. Once there is a draft, the same `Copy changes & comments` (and `Send to Claude`, below) also floats at the bottom right while the side panel shows no part of the review, so a reader who only wants to hand the review back does not have to open it. Hand the brief to the agent: it applies the requested end state to the base HTML, keeps the ids of the concepts that survived, and drops the draft envelope from the JSON. The page never mutates its own base data, so the HTML the agent writes back is the new source of truth.

The floating menu's Undo/Redo buttons (and Cmd+Z/Ctrl+Z, Shift+Cmd+Z/Ctrl+Shift+Z/Ctrl+Y) step through that log one entry at a time (one batch at a time for the entries a batch recorded); each is disabled when there is nothing to undo or redo. An app with pages shows these once, in the app's own menu: undo and redo apply to the whole app's draft, not to one page at a time.

Inside a Claude Artifact published with the `comments` capability, the review also offers **Send to Claude**: the brief is posted as a comment sent to the Claude session that published the page, pinned to the content element. A brief over the 4 KiB comment limit is stored as a document in the `reviews` collection of the artifact's database (when the page also declares `db`), and the comment points at it; the document holds `brief` (the same markdown) and `draft` (the canonical JSON). The button appears only when the viewer can send to Claude right now; a failed send says why and leaves the copy button as the way on. Elsewhere nothing changes.

## Questions (grill)

Any view can ask the reader questions — decisions you still need from them — alongside its usual content. Put them in a script of their own, another child of the content element, **after** its [base data](#base-data) (base data first, always):

```html
<dpk-app storage-key="checkout-usm">
  <script type="application/json">
    { "title": "Checkout" }
  </script>
  <dpk-page name="scope" label="Scope">
    <dpk-view-usm>
      <script type="application/json">
        { "activities": [] }
      </script>
      <script type="application/json" data-dpk-grill>
        {
          "questions": [
            {
              "id": "reservation-table",
              "ref": "Q1",
              "title": "在庫予約テーブルは本当に必要？",
              "description": "在庫数を直接減らす案と比べて、予約を第一級の概念にするかを決めます。",
              "note": "予約が残ったまま消えると、在庫が永久に引当たままになる。",
              "options": [
                { "id": "own-table", "label": "専用テーブルで予約を持ち、有効期限と解放を明示的に管理する" },
                { "id": "counter", "label": "在庫テーブルに確保数のカラムを足し、予約は持たない" }
              ]
            }
          ]
        }
      </script>
    </dpk-view-usm>
  </dpk-page>
</dpk-app>
```

Leave the block out until there is a question to ask. A malformed block renders an error banner; the base data keeps working regardless.

On an [app with pages](page.md#questions), each page keeps its questions in a block of its own, and the app asks them all in one panel.

| Field         | Required | Meaning                                          |
| ------------- | -------- | ------------------------------------------------ |
| `questions[]` | yes      | The current round's questions, in reading order. |
| `history[]`   | no       | Earlier rounds, oldest first (see below).        |

Per question:

| Field         | Required | Meaning                                                               |
| ------------- | -------- | --------------------------------------------------------------------- |
| `id`          | yes      | Stable key. It is what an answer or a comment targets (`grill:<id>`). |
| `ref`         | no       | Display label (`Q1`). Defaults to the 1-based position.               |
| `title`       | yes      | The question.                                                         |
| `description` | no       | Why it matters; shown when the question is open.                      |
| `note`        | no       | One-line provocation shown with the description.                      |
| `options`     | no       | `[{ id, label }]`, rendered as `(a)`, `(b)`, … choices.               |
| `freeText`    | no       | `false` renders a select-only question (default `true`).              |

Duplicate question ids and duplicate option ids are errors. Answers to the current questions never appear in the base JSON — they are what the reader produced.

### Earlier rounds (`history`)

When you revise the page with the next round of questions, move the answered round into `history` instead of dropping it, so the reader can look back at what was already decided:

```json
{
  "questions": [{ "id": "refund-failure", "title": "返金が失敗し続けたらどうする？", "options": [] }],
  "history": [
    {
      "label": "v1",
      "questions": [
        {
          "id": "reservation-table",
          "title": "在庫予約テーブルは本当に必要？",
          "options": [],
          "answer": { "kind": "option", "optionId": "own-table" }
        }
      ]
    }
  ]
}
```

`label` names the round in the round select (defaults to `v1`, `v2`, … by position), and each question carries the same fields as above plus `answer` (the recorded `option` / `free` payload, copied from the reader's `answer` action; omit when left unanswered). An earlier round is read-only — nothing can answer or comment on it, and it is not part of the hand-off — and its question ids may repeat ids of other rounds (ids are unique within a round). An `answer` naming an unknown option is an error.

### Marking what a question is about

Mark page content a question is about with `data-grill-questions="Q1 Q4"` (space-separated refs), either in your own light DOM markup or, inside a board's data, on a node, field or message that supports it (see `docs/boards/index.md`, `docs/boards/kanban.md`, `docs/boards/mind-map.md`, `docs/components/table.md`), or on a card a view or board renders from its base data: give the card `questions` (`"Q1 Q4"`) as its own page lists (usm, task-board, delegation-poker; event-storming, example-mapping, whiteboard). The shell lays a badge for each reference over the main column — just right of your own markup, level with its first line; on the corner of a board node (following its pan and zoom) or of a view's card. A reference no question matches is ignored, and pressing a badge opens that question.

### The questions toggle

A question-mark toggle appears in the floating menu after **Review comments** and **Activity log**, but only while the page has questions; its badge reads `answered / total`. It opens the side panel on its **Questions** section instead of the comments; `notes="questions"` on the content element opens the panel there on load (alongside the existing `"on"` / `"comments"`, and `"changes"` for the activity log). With `history`, the section is a round select — current questions first, then earlier rounds newest first, each read-only.

### Answers

An answer is a core-owned draft action, `answer`, targeting `grill:<id>`:

```json
{
  "type": "answer",
  "target": { "type": "grill", "id": "reservation-table" },
  "payload": { "kind": "option", "optionId": "own-table" }
}
```

The payload is `{ kind: 'option', optionId }`, `{ kind: 'free', text }` or `{ kind: 'clear' }`. One answer per question: answering again replaces the previous answer, and `clear` returns it to unanswered. An answer naming a question or option that is gone in the next version is **stale**, exactly like any other draft action. Questions are also comment targets, so a reviewer can leave a note on one without answering it. Answers are exported in the brief with the hand-off, alongside the other requested changes.

On the next round, move the questions the reader answered into `history` together with their `answer`, and put the new round in `questions`.

## Change notices

When you regenerate a page at the reader's request, tell them what changed. Put a change log **after** the [base data](#base-data) — base data first, always — as another child of the content element. It is the page's history: **each regeneration appends one version at the end**, and earlier versions stay as they were. Written before the base data, it is read as the base data by a released bundle that does not skip option blocks, and the page opens to the error banner.

```html
<dpk-view-usm storage-key="checkout-usm">
  <script type="application/json">
    { "activities": [] }
  </script>
  <script type="application/json" data-dpk-changes>
    {
      "addressed": "k3f9ab12:1-14,x7a2c0d9:1-3",
      "revisions": [
        {
          "revision": "2026-10-12.1",
          "changes": [{ "id": "flow", "title": "Split checkout into address and payment" }]
        },
        {
          "revision": "2026-10-13.1",
          "changes": [
            {
              "id": "guest-pay",
              "title": "Added guest checkout",
              "body": "Per the comment on step:pay.",
              "target": "story:checkout.pay.guest"
            },
            { "id": "copy", "title": "Tightened the wording on every step" }
          ]
        }
      ]
    }
  </script>
</dpk-view-usm>
```

- `revisions` lists the versions **oldest first**; the last one is this version of the page. On each regeneration, add a new entry at the end with a new `revision` name (unique in the log) and **only the changes made in that regeneration**. Do not edit, merge or repeat the changes of earlier versions. You may drop versions from the start once the log gets long.
- Each change has a `title`, and optionally a `body`, an `id` (unique within its version; the position is used when omitted, so give ids when the list can be reordered), a `target` (`type:id`, as in [Targets](#targets)) and a `navigate` (hash syntax, `view=flow&screen=cart`) for where it is seen when the target alone does not say.
- `addressed` (optional, at the top level) names every draft action the page has handled so far, all regenerations included, as `writer:from-to` ranges joined by commas (`k3f9ab12:1-14,x7a2c0d9:1-3`). Each reader's page drops what it names from its draft — in a [shared draft](sync.md), from everyone's — so a handled request does not come back. Do not work it out yourself: the brief prints the next value (the current one grown by the draft it hands over), and you **replace** the old value with it. To leave a request for a later round, split its id out of its range (`k3f9ab12:1-4,k3f9ab12:6-14` leaves `k3f9ab12:5` in the draft). An action id of the older UUID form is never named, and stays until the reader removes it.
- Leave the block out until there is something to announce. A log of one version may also be written as `{ "revision": "…", "changes": [ … ] }` (with `addressed` beside them).
- The change log is not base data: the view never reads it, and a malformed log shows a banner without touching the page.
- Inside an [app](page.md), the log goes **directly under `<dpk-app>`**, not on a page's view or board: a page's content draws no shell, so a log there is ignored (and reported on the console). Qualify each `target` with its page (`story:checkout.pay@scope`) and write `navigate` with the page key (`page=scope&scope.step=pay`).

The floating menu gets a bell after Check Mode (at the bottom of the sidebar of pages instead, when `<dpk-app>` draws one; its list opens to the bell's right), and each reader is told only what is new to them:

- A reader who opens the page for the first time is told only this version's changes, not the whole history.
- A returning reader is told every version since the one they left unread changes in. If that version has been dropped from the log, they are told every version kept.
- Only this version's unread changes pop up as toasts (three at a time; each fades after a few seconds unless pointed at). Older unread changes wait on the bell.
- The bell's badge counts every unread change. Opening the bell lists every version kept, newest first, and clears the toasts.
- Each change is marked as seen on its own. One with a **Show** is seen when the reader follows it, from its toast or its card. One without a **Show** is seen when the list shows its card.
- A toast that is closed or fades away, and a card whose **Show** is not followed, leave their change on the badge.
- **Mark all as read** (in the list, and under the toasts when there are several) clears every unread change at once.
- Where the reader is in the history is remembered in `localStorage` under the key `<storage key>:seen-changes`. Under `storage="off"` / `"memory"` it lasts only for this page load, so every load counts as a first visit.

**Show** (on a toast or in the list) navigates to where the target is seen, brings it into view and highlights it for a few seconds. Views and boards mark the elements their targets render as; each view page lists the targets it can show. In your own markup — the plain view's sections, a prototype's slotted screens — mark the element yourself with `data-dpk-target="type:id"` (space-separated when one element stands for several targets). A change with only `navigate` just navigates; one with neither has no **Show**.

A marked element may be out of sight — in a pane, a tab or a fold that is closed. Before scrolling, **Show** asks whatever hides it to show it: the target's ancestors receive a cancelable, bubbling, composed `dpk-reveal-target` event (`detail.ref` is the target), and one that shows its part calls `preventDefault()`; the reveal then waits a few frames for the draw before it scrolls and highlights. `dpk-tabs` and `dpk-board-formal-model-diagram` already answer it, and a component of your own does so with one listener ([boards](boards/index.md#custom-component-providers) step 8); a target nothing shows is left alone.

## Check Mode

A toggle in the floating menu, before the review's own sections, lets the reader tally what they have already looked over during a long review, independent of comments or questions. Turning it on shows a small badge at the corner of every element already marked `data-dpk-target` — the same marker [Change notices](#change-notices)' **Show** and the [context menu](#context-menu) use, so most views need no change to support it: a content page's own [targets](#targets) list is what Check Mode covers. Clicking a badge marks it checked; clicking again clears it.

A badge is a child of the box its target is laid out in, so it travels with the target — a scroll of its own column, a diagram pan, a zoom, a maximized panel — instead of being pinned over the page. A target panned out of a diagram's canvas takes its badge out of view with it.

Not everything marked for **Show** is a unit the reader works through. A diagram's relation lines and links, a message, and a board's axis heads — a USM activity's column head, a step's head, a milestone row's head — keep the target so **Show** can point at them, and say `data-dpk-check="off"` to opt out of Check Mode; a badge on a header that stays on screen while its cards scroll under it would tally the axis, not the work. The attribute opts out the whole subtree below the element that carries it, and any other value still counts as a target. In your own markup, use it the same way — checkable items do not need it, and a container of them must not carry it.

A checked element that a later change log entry targets (its `target` matching the same ref) shows "(?)" instead, until the reader checks it again — Check Mode reuses the change log already on the page rather than tracking changes on its own, so a page with no change log never goes stale, only checked or not.

This state is entirely the reader's: it lives in `localStorage` under `<storage key>:check-mode`, the same way the change notices' own read history does, and it is never written into the draft or the hand-off brief — the agent never sees it. Turning Check Mode off clears every mark, so the reader is asked to confirm first, with the same prompt as `docs/components/confirm-dialog.md` — unless nothing is checked yet, in which case it turns off at once.

## Element comment mode

A second toggle in the floating menu, beside [Check Mode](#check-mode), lets the reader leave a review comment on any element of the page rather than only on what the page marked as a target. Pressing it (the pointer icon) turns the mode on; pressing it again, or Escape, turns it off. Only one of Check Mode and element comment mode is on at a time: turning one on turns the other off (Check Mode asks first when it has marks to clear).

While the mode is on, the element under the pointer is outlined and named by a small label, and a click picks it instead of running it — a link does not navigate, a button does not fire, so a mock that does something on click can still be commented on. Picking opens the same tooltip-like composer the per-element comment buttons use, anchored at the element; the comment lands in the draft as an ordinary review comment on that element, appears in **Review comments**, and leaves with the hand-off. Comments already left this way show as numbered pins on their elements while the mode is on; a pin whose element the page no longer has stays hidden.

Every element of the page's content can be picked, including inside a view's or board's Shadow DOM and inside a same-origin frame. The kit's own chrome — the floating menu, the review panel, dialogs, menus and the composer itself — is not: a click there works as usual while the mode is on. Text fields and editable regions keep the browser's own behaviour.

The target is chosen so that the agent can find the element again after it rewrites the page: the nearest `data-dpk-target` / `data-dpk-comment` element wins (the same target that element's own **Review comment** uses), then an element with an `id`, and otherwise a locator built from the nearest stable ancestor plus a structural path and the element's own words:

```json
{
  "type": "comment",
  "target": { "type": "node", "id": "main > button.save \"Pay now\"" },
  "payload": { "body": "…", "quote": "Pay now", "element": { "tag": "button" } }
}
```

The locator is a `>`-chained selector, with `>>>` where it crosses into a Shadow DOM or a same-origin frame, and the words in quotes at its end, so the brief reads `page › "Pay now"` and names both the path and the words the agent must find. Inside a page of an app the stored target carries that page the way every page target does (`node:main > button.save "Pay now"@shop`), and the page's own markup, pin and card name it without the qualifier. A comment whose element is gone keeps its locator in the draft — the review still lists it — and only its pin goes away. This state is the reader's view state, like Check Mode: turning the mode on or off is never a draft action.

An element comment carries what the reader picked the way a comment on a selection carries the words it is about. `payload.quote` is what the element reads as — its text, its label, a field's placeholder, an image's alt — collapsed and shortened like the composer's label, so a `p`, a `button` and a `td` that read the same stay apart by it alone; `payload.element.tag` is the element's kind, for what the words cannot say. The composer shows the words above its text box while the reader writes, the review card shows them under the target line with the kind, and the brief prints them above the comment as `- element:` and `- quote:` lines, so the agent reads the comment against the element that was picked. An element that says nothing — a bare image, an icon — carries its tag alone. Both fields are the reader's note about the element, not the way back to it: after a reload the pin still finds its element through the target's locator.

## Context menu

A plain right-click anywhere on the page opens a menu instead of the browser's own, with whatever applies to what was clicked: **Copy text** (when it is one of the content's targets — the same ones `data-dpk-target`/[Targets](#targets) mark), **Review comment** (when that target accepts comments — feedback to the agent, distinct from any comments a page keeps of its own, and the same wording a component's own item uses), and **Reset view** on a board, regardless of target. A view, board or component may add its own entries (for example, "Duplicate" or "Delete" where supported); its own page says so when it does. Labels stay short — this is not where explanations live.

With text selected on the page, a right-click inside the selection adds **Review comment** at the top: it opens the review panel's composer on the nearest comment target that contains the selection (the page when there is none), with the selected words quoted above the text box. The quote travels with the comment — `payload.quote` — so it survives a reload, shows quietly on the comment's card under its target line, and appears in the brief above the comment. Choosing a comment on a target that has its own **Review comment** entry keeps the quote there too, so either entry writes the same comment.

Shift+right-click, and a plain right-click inside a text field or an editable region being edited, always get the browser's own menu (cut/paste and spellcheck need it); a read-only field gets the custom menu. Where a board says so, Shift+F10 or the ContextMenu key on a focused item opens the same menu. Inside the custom menu: arrow keys move, Enter/Space runs the highlighted entry, Escape or a click elsewhere closes it.

Your own markup can add entries too, without writing a component: wrap it in `<dpk-extend-right-click>` and list the selectors and entries in a JSON child ([extend-right-click.md](components/extend-right-click.md)). It needs a `dpk-view-*` above it, which is where the menu lives.

## Read next

| Question                          | Read                                                                                                                                                                                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The view or board I am using      | `docs/views/<name>.md` (usm / prototype / plain / slides / task-board / delegation-poker) or `docs/boards/<name>.md` (ER / state / sequence / dependency / architecture / BPMN / mind map / event storming / example mapping / whiteboard / kanban) |
| The component I am actually using | `docs/components/<name>.md` (comment-panel / diagram / inline-edit / comment-thread / formal-spec / diff / video / line-chart / code-group / table / select / alternatives / tooltip / extend-right-click / …)                                      |
| Several pages in one app          | `docs/page.md`                                                                                                                                                                                                                                      |
| Sharing a draft among readers     | `docs/sync.md`                                                                                                                                                                                                                                      |
| Publishing as a Claude Artifact   | `docs/claude-artifact.md`                                                                                                                                                                                                                           |

Read the page for what you are actually using, plus this one.
