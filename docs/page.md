# App and pages

Every document is one `<dpk-app>` holding one or more `<dpk-page>` elements. A page is one
switchable subject; its content is exactly one **view** (`dpk-view-*`, page-only) or **board**
(`dpk-board-*`, embeddable and page-capable). The app owns the header, the floating menu, the review,
one draft, one storage record, the hash and undo/redo; a page owns its name and its content.

Most documents hold one page, and read as that view or board alone. When the reader has to agree
on more than one subject at once — the scope (`usm`), the domain events (`event-storming`) and the
screens (`prototype`) of one feature — they are more pages of the same app, with one review for
all of them: a comment can point from one page to another.

```text
dpk-app
  header  the document's title; the page switcher, then slot="header"; language, theme, gear
  menu    undo / redo, the review's sections, Check Mode, the changes bell
  main    the page shown; the others stay mounted, hidden
          (page-nav="sidebar" / "sidebar-wide": a column of the pages stands before it,
          in place of the switcher)
```

The header carries the switcher ahead of the title, and the settings gear at its end
([index.md](index.md#framework-chrome)). The switcher is one icon; its own label names the page
shown, so nothing in the header shifts as a page is added or renamed. Hover, click or keyboard focus
opens a popover listing the app's pages (the one shown checked, with a × beside each to remove it)
and, last, **+** to add one. The page shown is renamed in that list, in place, on its own row:
Enter or blur commits, Escape cancels.
Removing a page asks first, since what the draft says about the page goes with it.

A document of many pages can also list them in a rail: `<dpk-app page-nav="sidebar">` draws a
column on the left of the page shown, one tab per page with its icon, its name and the count of the
draft's changes and comments on it. A click or the arrow keys, Home and End switch pages. The rail
stands in for the switcher, which the header then does not draw; the rest of the header is the same.
The page shown is renamed on its tab, a tab's × removes its page, and **+** under the tabs adds one.
Under 720px of width the rail is not drawn and the header's switcher takes its place. Choose the rail when
the reader moves between four or more pages again and again, or has to see where the pending changes
are; one or two pages read better without it.

The same pages also come as a wider column of rows: `<dpk-app page-nav="sidebar-wide">` lists them
one per row — icon, name and the count of the draft's changes and comments — in a column the reader
widens by dragging its edge, or by focusing that edge and pressing the arrow keys (Shift for larger
steps, Home and End for the narrowest and widest); a double-click restores the default width. The
width stays between 160px and 400px, starts at 220px, and is remembered per document in
`localStorage` (key `dev-process-kit:sidebar-width:<storage-key>:page-list`, where `<storage-key>`
is the document's own, or the key the kit derives when it has none —
[index.md](index.md#persistence)) unless `storage` is `off` or `memory`. A long name keeps to one
line, cut with an ellipsis; the whole of it is the row's title. Everything else is the rail's: the
page shown is renamed on its row, a row's × removes its page, **+** adds one, and under 720px of
width the header's switcher takes the column's place. Choose it over the rail when page names are
long, or when the reader has to read them rather than recognize icons.

The header names the document. A direct child of `<dpk-app>` with `slot="header"` joins it
after the title and before the kit's own language, theme and settings controls: the place for a
fixed item of the document's own, such as a repo or package link. It is the ordinary `header` slot
every view exposes ([index.md](index.md#slots-and-styling)).

## Load it

Every view entry registers `<dpk-app>` and `<dpk-page>`. Load the entries of the views and boards
the document holds, or `index.js` for all of them. The **+** offers the views and boards that can
be a page of their own — the USM view, and the boards a reader can start from empty (Whiteboard,
Example Mapping, Event Storming, Kanban) — whether or not their entry is loaded: picking one loads
`views/<name>.js` or `boards.js` from the same version, next to the entry already running
([index.md](index.md#load-it)).

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/index.js"></script>
```

## Markup

```html
<dpk-app storage-key="sora-market-checkout">
  <script type="application/json">
    { "title": "Sora Market — checkout" }
  </script>

  <dpk-page name="scope" label="スコープ">
    <dpk-view-usm>
      <script type="application/json">
        { "title": "購入者のストーリーマップ", "activities": [] }
      </script>
    </dpk-view-usm>
  </dpk-page>

  <dpk-page name="domain" label="ドメイン">
    <dpk-board-event-storming>
      <script type="application/json">
        { "title": "注文", "elements": [] }
      </script>
    </dpk-board-event-storming>
  </dpk-page>

  <dpk-page name="notes" label="メモ">
    <dpk-view-plain>
      <script type="application/json">
        { "sections": [{ "id": "decision", "title": "決めたこと" }] }
      </script>
      <section slot="main" data-dpk-target="section:decision">…</section>
    </dpk-view-plain>
  </dpk-page>
</dpk-app>
```

| Where       | Attribute                                  | Meaning                                                                                                                                                                                  |
| ----------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dpk-app`   | JSON child `{ "title" }`                   | The document's title, in the header. Without the JSON child the document is untitled; bundles up to `0.4.1` show a base data error instead, so always write it for them.                 |
| `dpk-app`   | `storage-key`, `storage`, `notes`, `theme` | As on a view ([index.md](index.md#persistence)): the app owns the draft and the chrome.                                                                                                  |
| `dpk-app`   | `hash="off"`                               | Leaves `location.hash` alone (neither read nor written); pages still switch in memory.                                                                                                   |
| `dpk-app`   | `page-nav="none"`                          | Draws no switcher or "+": the app's own header, menu and review still show, for a document embedded where pages are chosen some other way.                                               |
| `dpk-app`   | `page-nav="sidebar"`                       | Lists the app's pages in a rail on the left of the page shown, in place of the header's switcher (which returns under 720px).                                                            |
| `dpk-app`   | `page-nav="sidebar-wide"`                  | Lists the app's pages one per row in a column the reader can widen, in place of the header's switcher (which returns under 720px).                                                       |
| `dpk-page`  | `name` (required)                          | The page's id: letters, digits, `_`, `-`; unique in the app. Targets and the hash use it.                                                                                                |
| `dpk-page`  | `label`                                    | The page's name in the switcher (and in its trigger's label). Defaults to the content's name; the reader can rename it in place.                                                         |
| the content | —                                          | Exactly one `dpk-view-*` or `dpk-board-*`. Its base JSON, slots and light DOM are exactly those of the view or board on its own; `storage-key` is ignored, since the draft is the app's. |
| `dpk-page`  | `panel`                                    | The page's side panel: `auto` (default), `open` or `none` ([dpk-panel-section](components/panel-section.md#the-owners-panel)).                                                           |

A board inside a view is embedded; a board directly inside a page is the page. There is no
attribute to switch between the two: what encloses it decides ([boards](boards/index.md)). The
switcher follows document order.

Give `dpk-app` the document's height as you would a view ([index.md](index.md#page-height)). The
root element is `<dpk-app>`, not a view.

## Targets

Inside an app every target names its page after an `@`: `story:checkout.pay@scope`,
`element:paid@domain`. `app:app` is the whole document, and a page content's
`page:<view-or-board>@<page>` is that content as a whole.

Within a page's own markup, write targets as you would on the view or board alone.
`data-dpk-comment="story:checkout.pay"` inside the `scope` page means
`story:checkout.pay@scope`, and so does `page.api.comment("story:checkout.pay", …)`. Qualify a
target only to point at another page: a link in the `domain` page can say
`data-dpk-comment="story:checkout.pay@scope"`.

## Questions

A page asks its questions as its content does on its own: a
`<script type="application/json" data-dpk-grill>` child of the view or board, **after** its base
JSON (the base data is the first JSON child; see [index.md](index.md#base-data)). The app gathers
every page's questions, and those of its own `data-dpk-grill` child (for questions about the
document as a whole), into the one questions panel in the app's review.

A page's question is qualified by its page like any of its targets: question `retry` of the
`scope` page is `grill:retry@scope`, and its ref shows as `Q1@scope`. Within the page's markup,
`data-grill-questions="Q1"` means that page's `Q1` (and the app's own `Q1` when the page has
none); write `Q1@domain` to mark another page's question. Each page numbers its questions on its
own, so ids and refs only need to be unique within one block. A badge on a marked element reads
the token as the mark writes it (`Q1`, or `Q1@domain`); its accessible name keeps the qualified ref.

The hash names the page shown and keeps each page's position under its name:

```text
#page=domain&scope.activity=signup&domain.note=paid
```

Any position of any page can be deep-linked.

## Draft actions

Each page's actions are its content's vocabulary, with the target qualified by the page. The app
adds three of its own, on `app:app`:

| Type          | Payload                                                                                  | Ask                                                                                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ADD_PAGE`    | `{ "page": "<id>", "kind": "view" \| "board", "content": "<name>", "label": "<label>" }` | Add `<dpk-page name="<id>" label="<label>">` whose content is `<dpk-view-<name>>` or `<dpk-board-<name>>`. Its base JSON is the content's empty base with the draft's actions on `@<id>` applied. |
| `REMOVE_PAGE` | `{ "page": "<id>" }`                                                                     | Take that page out of the document, together with everything the draft says about it.                                                                                                             |
| `RENAME_PAGE` | `{ "page": "<id>", "label": "<label>" }`                                                 | Set that page's own name, as the switcher's inline edit records it.                                                                                                                               |

A page the reader adds shows at once and takes changes and comments like any other page; it lives
in the draft until you write it into the HTML. Removing a page the draft added takes back the
`ADD_PAGE` and every action on that page. Removing a page of the HTML records `REMOVE_PAGE` and
hides the page until you take it out. Renaming always records `RENAME_PAGE`, whether the page came
from the HTML or the draft.

An action on a page that is no longer in the app is **stale** (`target-missing`), like an action
on any missing target.

## Review and the hand-off

The brief covers the whole document. It starts with a section listing each page — its id, label,
view-or-board kind and name, and how many changes and comments the draft has for it — then the
usual sections, with every target qualified by its page (answers to a page's questions included:
`grill:<id>@<page>`). Apply each action to the page it names, against that page's base JSON and
vocabulary, with the `@<page>` removed.

## Side panel

Each page owns a side panel on the right of its content. Its sections are the page's own
`<dpk-panel-section slot="panel">` children, written beside the content, and the **Detail** of the
element selected on a board or a view that has one (a Kanban card, a story of a story map). The header's settings gear
opens the panel of the page shown on its **Settings** section; switching pages shows that page's
panel, each with its own open state and section. `page.panelOpen`, `page.panelSection`,
`page.openPanel(section?)`, `page.closePanel()` and the `dpk-panel-change` event are listed in
[dpk-panel-section](components/panel-section.md#the-owners-panel). The review rail stays the app's,
beside the panel.

## Element API

`app.api` is the app's: its snapshot, the whole draft, the brief and the navigation
(`navigate({ page: "domain" })` shows a page). `page.api` keeps the shape the content has on its
own, over that page's part of the draft: its targets have no `@`, and what it dispatches goes into
the app's draft with its page fixed. `page.api.ready` answers only after the app has handed the
page that state — its `comments`, `actions` and `navigation` are the page's own when it resolves,
so a script may read them straight after awaiting it.

## Events

A page's content element keeps the events it has on its own. The app fires `dpk-navigate` on the
content element whenever that page's part of the navigation changes — from its own
`api.navigate()`, a `data-dpk-navigate` click inside it, a patch or link that names this page from
another page, or the hash — with the page's own navigation as `detail.navigation`
(`{ "step": "s2" }`, not `{ "demo.step": "s2" }`). Slot content that listens on the view or board
it is written in keeps re-rendering when the view or board becomes a page's content.

`dpk-change` is the app's: it fires on `<dpk-app>` (and bubbles to `document`) with the document's
snapshot, because one change can touch several pages. Listen for it there rather than on the
content element.

## Change notices

The change log (`data-dpk-changes`) goes **directly under `<dpk-app>`**, as another child of the
app, not on a page's view or board: the app draws the bell and the toasts, and a page's content
draws no shell of its own. A log on a page's content is ignored, with a warning on the console
([Change notices](index.md#change-notices)). Qualify each `target` with its page
(`story:checkout.pay@scope`) and write `navigate` with the page key (`page=scope&scope.step=pay`);
both then point into that page when the reader presses **Show**.
