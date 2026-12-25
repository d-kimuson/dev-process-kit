# dev-process-kit

A one-page design system and review loop for single HTML files an agent writes and a human reviews. The public contract is custom elements, attributes, properties, DOM events, and slots; Lit is an implementation detail.

```text
dpk-app              one document: title, floating menu, review, draft, storage, hash, undo/redo
  dpk-page           one switchable subject: name and label
    dpk-view-*       page-only content: owns the whole page, cannot be embedded
    dpk-board-*      embeddable visual surface: sits inside a view, or is the page's content
  dpk-*              embeddable component: never fills a page
```

A page consists of base data (JSON baked into the HTML), page content (a view or board with its meaning model and action vocabulary), draft actions (human change requests in `localStorage`), navigation state (URL hash, separate from drafts), and slots (author-owned light DOM).

## Choose a root

Place one root element directly inside `<body>`:

| Root          | Use it when                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<dpk-app>`   | the page is a view or board (or several as pages); the kit draws the title, sidebar of pages, and content ([page.md](page.md))                                    |
| `<dpk-plain>` | you lay out the entire page yourself; the kit adds only the floating menu, side panel, and review ([views/plain.md](views/plain.md#a-page-of-your-own-dpk-plain)) |

## Choose a view

Pick the view matching what you need to agree on with the reader:

| Agree on                                   | View                        | Docs                                                   |
| ------------------------------------------ | --------------------------- | ------------------------------------------------------ |
| Scope and release slicing                  | `dpk-view-usm`              | [views/usm.md](views/usm.md)                           |
| Screen flow and what each step looks like  | `dpk-view-prototype`        | [views/prototype.md](views/prototype.md)               |
| An explanation walked through step by step | `dpk-view-slides`           | [views/slides.md](views/slides.md)                     |
| Design docs and the tasks under them       | `dpk-view-task-board`       | [views/task-board.md](views/task-board.md)             |
| Who decides what, between two parties      | `dpk-view-delegation-poker` | [views/delegation-poker.md](views/delegation-poker.md) |
| Anything else                              | `dpk-view-plain`            | [views/plain.md](views/plain.md)                       |
| A persona or a storyboard                  | `dpk-view-plain` + atoms    | [recipes.md](recipes.md)                               |

## Choose a board

A board can be a `<dpk-page>`'s sole content or embedded inside a view; placement decides which. Shared board contract: [boards/index.md](boards/index.md).

| Agree on                                          | Board                            | Docs                                                             |
| ------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------- |
| Domain events, commands and causality             | `dpk-board-event-storming`       | [boards/event-storming.md](boards/event-storming.md)             |
| Rules of a story, with concrete examples          | `dpk-board-example-mapping`      | [boards/example-mapping.md](boards/example-mapping.md)           |
| Loose ideas to group, cluster and connect         | `dpk-board-whiteboard`           | [boards/whiteboard.md](boards/whiteboard.md)                     |
| Schema changes                                    | `dpk-board-er-diagram`           | [boards/er-diagram.md](boards/er-diagram.md)                     |
| States and transitions                            | `dpk-board-state-diagram`        | [boards/state-diagram.md](boards/state-diagram.md)               |
| Message order                                     | `dpk-board-sequence-diagram`     | [boards/sequence-diagram.md](boards/sequence-diagram.md)         |
| Dependencies and cycles                           | `dpk-board-dependency-graph`     | [boards/dependency-graph.md](boards/dependency-graph.md)         |
| Services and boundaries                           | `dpk-board-architecture-map`     | [boards/architecture-map.md](boards/architecture-map.md)         |
| A system at the C4 model's levels                 | `dpk-board-c4`                   | [boards/c4.md](boards/c4.md)                                     |
| A business process in pools and lanes             | `dpk-board-bpmn`                 | [boards/bpmn.md](boards/bpmn.md)                                 |
| A topic and its subtopics                         | `dpk-board-mind-map`             | [boards/mind-map.md](boards/mind-map.md)                         |
| Component tree or sitemap                         | `dpk-board-tree-diagram`         | [boards/tree-diagram.md](boards/tree-diagram.md)                 |
| How the branches forked and merged                | `dpk-board-git-graph`            | [boards/git-graph.md](boards/git-graph.md)                       |
| Cards in columns                                  | `dpk-board-kanban`               | [boards/kanban.md](boards/kanban.md)                             |
| Rows × columns: risk, access, coverage, confusion | `dpk-board-matrix`               | [boards/matrix.md](boards/matrix.md)                             |
| A formal model: state, actions, invariants        | `dpk-board-formal-model-diagram` | [boards/formal-model-diagram.md](boards/formal-model-diagram.md) |

Multiple subjects belong as `<dpk-page name="…">` children inside one `<dpk-app>`, sharing one title, review, draft, and hand-off brief ([page.md](page.md)).

## Choose a component

Embeddable elements for use inside a view, board slot, or custom markup:

| Category           | Components                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Content and review | [`dpk-alternatives`](components/alternatives.md), [`dpk-checklist`](components/checklist.md), [`dpk-code`](components/code.md), [`dpk-code-group`](components/code-group.md), [`dpk-diagram`](components/diagram.md), [`dpk-diff`](components/diff.md), [`dpk-formal-spec`](components/formal-spec.md), [`dpk-line-chart`](components/line-chart.md), [`dpk-matrix`](components/matrix.md), [`dpk-table`](components/table.md), [`dpk-video`](components/video.md) |
| Commenting & menus | [`dpk-comment-panel`](components/comment-panel.md), [`dpk-comment-popover`](components/comment-popover.md), [`dpk-comment-thread`](components/comment-thread.md), [`dpk-commentable`](components/commentable.md), [`dpk-extend-right-click`](components/extend-right-click.md)                                                                                                                                                                                     |
| Layout & overlays  | [`dpk-confirm-dialog`](components/confirm-dialog.md), [`dpk-dialog-panel`](components/dialog-panel.md), [`dpk-panel-section`](components/panel-section.md), [`dpk-selection-bar`](components/selection-bar.md), [`dpk-tooltip`](components/tooltip.md)                                                                                                                                                                                                             |
| Inputs & filters   | [`dpk-combobox`](components/combobox.md), [`dpk-inline-edit`](components/inline-edit.md), [`dpk-select`](components/select.md), [`dpk-tag-filter`](components/tag-filter.md)                                                                                                                                                                                                                                                                                       |

## Load it

Load entries from jsDelivr with an exact pinned `<version>` (the `v<version>` Git tag of these docs). Never use a floating specifier such as `@latest`.

| Entry                                                                                                                              | Registers                                                                                                                                                                                                                                       | Use it when                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `views/usm.js` / `views/prototype.js` / `views/plain.js` / `views/slides.js` / `views/task-board.js` / `views/delegation-poker.js` | That view, `<dpk-app>`, `<dpk-page>`, `dpk-comment-panel`, `dpk-inline-edit` (`views/plain.js` adds `<dpk-plain>`; `views/usm.js` adds `dpk-comment-thread`, `dpk-matrix`, `dpk-table`, `dpk-diagram`; `views/task-board.js` adds `dpk-select`) | The page uses that view                                                                |
| `boards.js`                                                                                                                        | Every `dpk-board-*`, **every `dpk-*` component**, `<dpk-app>`, `<dpk-page>`                                                                                                                                                                     | The page uses any board (embedded or as page content); makes `components.js` redundant |
| `components.js`                                                                                                                    | Every `dpk-*` component, `<dpk-app>`, `<dpk-page>`                                                                                                                                                                                              | The page uses components not bundled by its view (and no boards)                       |
| `index.js`                                                                                                                         | Every view, every board, every component, `<dpk-app>`, `<dpk-page>`, `<dpk-plain>`                                                                                                                                                              | One URL for all elements (excludes `sync.js`)                                          |
| `sync.js`                                                                                                                          | No custom elements (exports sync helpers only)                                                                                                                                                                                                  | Loaded alongside an element entry to share drafts among readers ([sync.md](sync.md))   |

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/views/prototype.js"></script>
```

Combine entries with multiple `<script type="module">` tags (shared core chunks load once): e.g. `views/<name>.js` + `components.js` for a view with extra components, `views/<name>.js` + `boards.js` for a view with boards (and any components), or `index.js` for multiple views and boards in one tag. `<dpk-plain>` requires `views/plain.js` or `index.js`. The page sidebar's **+** menu lazy-loads `views/<name>.js` or `boards.js` from the same pinned version on demand ([page.md](page.md#load-it)).

## Minimal document

```html
<dpk-app lang="ja" storage-key="my-flow">
  <script type="application/json">
    { "title": "Signup" }
  </script>

  <dpk-page name="flow" label="Flow">
    <dpk-view-prototype>
      <!-- base data: initial meaning state -->
      <script type="application/json">
        { "title": "Signup", "activities": [] }
      </script>

      <!-- author markup, slotted into framework chrome -->
      <p slot="header">…</p>
      <div slot="main">…</div>
    </dpk-view-prototype>
  </dpk-page>
</dpk-app>
```

Inside `<dpk-app>`, a view's base `title` is not drawn on screen — the app's own `title` names the document in the sidebar, and `<dpk-page label>` names the page ([page.md](page.md#titles-and-labels)).

Set `lang` on `<html>` and on the root (`<dpk-app>` or `<dpk-plain>`), never on an inner `<dpk-page>` or content element; the kit ships `en` and `ja` and falls back to `en` ([shell.md#language](shell.md#language)).

## Page height

Views and boards render inside a bounded shell. Place the root element directly inside `<body>` with no wrapper or padding, and include this `<style>` block (works for both local files and [Claude Artifacts](claude-artifact.md)):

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

  /* Hide the root element until it upgrades, preventing a flash of raw light DOM.
     The animation reveals the content after 2s if the script fails to load. */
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

Use `dpk-plain` in place of `dpk-app` when `<dpk-plain>` is the root. Do not use `100vh` or `100dvh`, which overflow hosts that pad the viewport. Without an explicit height, the app falls back to window height (less Claude Artifact safe-area padding). `body > :not(:defined)` matches whichever custom element is the root without renaming.

## Base data

**Base data comes first.** The first `<script type="application/json">` child of `<dpk-app>`, `<dpk-view-*>`, `<dpk-board-*>`, or a component is its base data. Write option blocks (`data-dpk-grill` and `data-dpk-changes`) **after** it with the exact attribute name — never before it, because older pinned bundles read the first JSON child as base data.

- **No envelope:** pass the content's shape directly (e.g. `{ "activities": [] }`), free of drafts, revisions, or framework metadata.
- **Strict validation:** unknown keys render an error banner and start from an empty state; missing optional collections default to empty arrays.
- **Escaping:** escape any literal `</script>` inside a JSON string as `<\/script>` so HTML does not terminate the `<script>` tag early.

## Ids

Ids come from the HTML and link base data to draft actions. Keep ids stable across regenerations for surviving concepts; change an id only when the concept changes, and never generate base ids randomly at runtime.

- Referenced as `<type>:<id>` in DOM attributes and reviews (e.g. `step:google-auth`).
- Must be unique within the scope defined by the content's doc; duplicates are parse errors.
- UI-created ids (such as "add step") are generated once from the name and stored in the draft action.

## Questions (grill)

Ask open decisions on any view or board with a `<script type="application/json" data-dpk-grill>` child placed **after** the base data. See [questions.md](questions.md) for the schema, `history` rounds, `data-grill-questions` badges, and `answer` actions.

## Change notices

When regenerating a page after a review, append a revision in a `<script type="application/json" data-dpk-changes>` child placed **after** the base data (directly under `<dpk-app>` in an app). See [changes.md](changes.md) for the schema, `addressed` ranges, and **Show** targeting.

## Read next

Read only the guides your task needs:

| When you need to                                                                                    | Read                                                          |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Combine multiple pages or configure `<dpk-app>` / `<dpk-page>`                                      | [page.md](page.md)                                            |
| Configure `storage-key`, `storage`, `hash`, `notes`, `theme`, URL hash navigation, or `element.api` | [api.md](api.md)                                              |
| Use slots, `slot="supplement"`, `--dpk-*` tokens, color scheme, or scoped brand theme               | [styling.md](styling.md)                                      |
| Check floating menu clearance, sidebar resizing, `lang`, text submit keys, or `?dpk-version`        | [shell.md](shell.md)                                          |
| Apply a review brief, handle staleness, Check Mode, element comment mode, or context menus          | [review.md](review.md)                                        |
| Ask open questions (`data-dpk-grill`) or carry answered rounds into `history`                       | [questions.md](questions.md)                                  |
| Announce revisions (`data-dpk-changes`), mark `addressed` actions, or wire **Show**                 | [changes.md](changes.md)                                      |
| Share a draft among multiple readers                                                                | [sync.md](sync.md)                                            |
| Publish the page as a Claude Artifact                                                               | [claude-artifact.md](claude-artifact.md)                      |
| Build a persona, a storyboard, or a small component tree from atoms                                 | [recipes.md](recipes.md)                                      |
| Write a specific view, board, or component                                                          | `views/<name>.md`, `boards/<name>.md`, `components/<name>.md` |
