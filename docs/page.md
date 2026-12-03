# App and pages

Every document is one `<dpk-app>` holding one or more `<dpk-page>` elements. A page is one
switchable subject; its content is exactly one **view** (`dpk-view-*`, page-only) or **board**
(`dpk-board-*`, embeddable and page-capable). The app owns the title, the sidebar of pages, the
floating menu, the review, one draft, one storage record, the hash and undo/redo; a page owns its
name, its content and its side panel.

Most documents hold one page, and read as that view or board alone. When the reader has to agree
on more than one subject at once — the scope (`usm`), the domain events (`event-storming`) and the
screens (`prototype`) of one feature — they are more pages of the same app, with one review for
all of them: a comment can point from one page to another.

A page you lay out entirely yourself, with no sidebar of pages or title from the kit, is a
`<dpk-plain>` instead of an app ([views/plain.md](views/plain.md#a-page-of-your-own-dpk-plain)).

```text
dpk-app
  menu     floating: undo / redo, Check Mode, the review's toggles, the side panel's
           sections, sync status (and the bell, gear and theme with page-nav="none")
  sidebar  the document's title (while expanded), the pages, then the bell, gear and
           theme; folded to icons or expanded to rows (none with page-nav="none")
  main     slot="header", then the page shown;
           the others stay mounted, hidden
  panel    the side panel of the page shown, the review comments and questions included
```

The sidebar lists the app's pages on the left of the page shown, one tab per page with its icon and
the count of the draft's changes and comments on it. Folded, it is a column of icons; the toggle at
its top expands it to one row per page — icon, name and count — with every icon where it was, and
folds it again. A click or the arrow keys, Home and End switch pages. Every row is a link to its
page; it becomes that page's name only while the reader renames it: a right-click on the row
opens the context menu with **Rename** ([review.md](review.md#context-menu)), which turns the row into
the name (Enter or blur commits, Escape cancels) and puts it back to a link afterwards. A tab's ×
removes its page, and asks first, since what the draft says about the page goes with it. **+** at
the bottom of the sidebar opens a popover of what a page can be added from.

`page-nav` sets how the sidebar starts: `page-nav="sidebar-wide"` starts it expanded, and any other
value, or none, starts it folded. Choose `sidebar-wide` when page names are long, or when the
reader has to read them rather than recognize icons. The reader's own expand or fold is remembered
per document in `localStorage` (key `<storage-key>:page-nav-expanded`, where `<storage-key>` is the
document's own, or the key the kit derives when it has none — [api.md](api.md#persistence))
and wins over `page-nav` on later visits, unless `storage` is `off` or `memory`.

The reader widens the expanded sidebar by dragging its edge, or by focusing that edge and pressing
the arrow keys (Shift for larger steps, Home and End for the narrowest and widest); a double-click
restores the default width. The width stays between 160px and 400px, starts at 220px, and is
remembered the same way (key `dev-process-kit:sidebar-width:<storage-key>:page-list`). A long name
keeps to one line, cut with an ellipsis; the whole of it is the row's title. On a screen of 720px
or less the folded column stays in place and the expanded sidebar lies over the page, with no
resizable edge.

The app draws no title bar. The document's title stands at the top of the sidebar, beside its
toggle, while the sidebar is expanded; folded, the title stays the page's `h1` but is hidden from
view. The change-notice bell, the settings gear and the light/dark toggle stand at the bottom of the
sidebar, in the column of icons, folded or expanded; the bell's list opens to its right. With
`page-nav="none"` the app has no sidebar, so it shows no title and those three controls stay in the
floating menu ([shell.md](shell.md#framework-chrome)). A direct child of `<dpk-app>` with
`slot="header"` heads the main column: the place for a fixed item of the document's own, such as a
repo or package link. It is the ordinary `header` slot every view exposes
([styling.md](styling.md#slots)).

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

| Where       | Attribute                                  | Meaning                                                                                                                                                                                                                                    |
| ----------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dpk-app`   | JSON child `{ "title" }`                   | The document's title, at the top of the expanded sidebar. Without the JSON child the document is untitled; bundles up to `0.4.1` show a base data error instead, so always write it for them.                                              |
| `dpk-app`   | `storage-key`, `storage`, `notes`, `theme` | As on a view ([api.md](api.md#persistence)): the app owns the draft and the chrome.                                                                                                                                                        |
| `dpk-app`   | `hash="off"`                               | Leaves `location.hash` alone (neither read nor written); pages still switch in memory.                                                                                                                                                     |
| `dpk-app`   | `page-nav="none"`                          | Draws no sidebar of pages, so no "+" and no title: the menu and review still show, for a document embedded where pages are chosen some other way.                                                                                          |
| `dpk-app`   | `page-nav="sidebar"`                       | Starts the sidebar of pages folded to its icons; so does an absent or unknown value (`switcher` and `header` of earlier bundles included).                                                                                                 |
| `dpk-app`   | `page-nav="sidebar-wide"`                  | Starts the sidebar of pages expanded, one row per page in a column the reader can widen.                                                                                                                                                   |
| `dpk-page`  | `name` (required)                          | The page's id: letters, digits, `_`, `-`; unique in the app. Targets and the hash use it.                                                                                                                                                  |
| `dpk-page`  | `label`                                    | The page's name in the sidebar of pages. Without it a page shows the document's title if it comes first and its ordinal (`Page 2`) after that, unless its content names itself (a board's `heading`); the reader can rename it on its row. |
| the content | —                                          | Exactly one `dpk-view-*` or `dpk-board-*`. Its base JSON, slots and light DOM are exactly those of the view or board on its own; `storage-key` is ignored, since the draft is the app's.                                                   |
| `dpk-page`  | `panel`                                    | The page's side panel: `auto` (default), `open` or `none` ([dpk-panel-section](components/panel-section.md#the-owners-panel)).                                                                                                             |

A board inside a view is embedded; a board directly inside a page is the page. There is no
attribute to switch between the two: what encloses it decides ([boards](boards/index.md)). The
sidebar of pages follows document order.

Give `dpk-app` the document's height as you would a view ([index.md](index.md#page-height)). The
root element is `<dpk-app>`, not a view.

### Titles and labels

| Source                       | Where it appears                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `<dpk-app>` base `title`     | Top of the expanded sidebar of pages (visually hidden `h1` while folded; omitted with `page-nav="none"`), and the document heading in the brief.       |
| `<dpk-page label>`           | The page's row in the sidebar of pages, and the page list in the brief.                                                                                |
| `<dpk-board-* heading>`      | Not drawn on the board; used as the page's default name in the sidebar, the target group in the review, and the accessible name under `chrome="none"`. |
| `<dpk-view-*>` base `title`  | Not drawn inside `<dpk-app>`; drawn in the main column's title bar only when the view is used standalone outside `<dpk-app>` (never on `<dpk-plain>`). |
| `<dpk-board-*>` base `title` | Never drawn on screen (even standalone); names the board's `page:<board>` target in the review and brief (only boards whose schema includes `title`).  |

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
document as a whole), into the one **Questions** section of the app's review.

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

Any position of any page can be deep-linked, and `<a href="#page=x&x.screen=y">` or `data-dpk-navigate` links to another page or screen ([api.md](api.md#hash-links)).

## Draft actions

Each page's actions are its content's vocabulary, with the target qualified by the page. The app
adds three of its own, on `app:app`:

| Type          | Payload                                                                                  | Ask                                                                                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ADD_PAGE`    | `{ "page": "<id>", "kind": "view" \| "board", "content": "<name>", "label": "<label>" }` | Add `<dpk-page name="<id>" label="<label>">` whose content is `<dpk-view-<name>>` or `<dpk-board-<name>>`. Its base JSON is the content's empty base with the draft's actions on `@<id>` applied. |
| `REMOVE_PAGE` | `{ "page": "<id>" }`                                                                     | Take that page out of the document, together with everything the draft says about it.                                                                                                             |
| `RENAME_PAGE` | `{ "page": "<id>", "label": "<label>" }`                                                 | Set that page's own name, as the sidebar's inline edit records it.                                                                                                                                |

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
element selected on a board or a view that has one (a Kanban card, a story of a story map). Switching pages
shows that page's panel, each with its own open state and section. The settings gear opens a dialog,
not the panel; its categories include those of the page shown. `page.panelOpen`, `page.panelSection`,
`page.openPanel(section?)`, `page.closePanel()` and the `dpk-panel-change` event are listed in
[dpk-panel-section](components/panel-section.md#the-owners-panel). The review is the app's, and
shows as the **Review comments** and (while there are questions) **Questions** sections of the
panel of the page shown; the **Activity log** opens in its own window beside the floating menu.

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
([Change notices](changes.md)). Qualify each `target` with its page
(`story:checkout.pay@scope`) and write `navigate` with the page key (`page=scope&scope.step=pay`);
both then point into that page when the reader presses **Show**.
