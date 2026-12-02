# Architecture Guideline

## Dependency direction

Each layer may import only the layers to its left:

```text
lib <- core <- components <- boards <- views <- app / page <- entries
```

- **`lib`** holds small helpers that know nothing about dev-process-kit.
- **`core`** owns the draft pipeline, persistence, the shell and the base elements (`ViewElement`, and `<dpk-app>` and `<dpk-page>` in `src/core/app` and `src/core/page`) without knowing any content.
- **`components`** are the embeddable `dpk-*` elements. They never fill a page.
- **`boards`** are the `dpk-board-*` elements: a self-contained surface that can be embedded in a view or be a page's content. `src/boards/base` is the shared base of every board.
- **`views`** are the `dpk-view-*` elements: a content that owns the whole page and cannot be embedded.
- **`src/app` and `src/page`** register `<dpk-app>` and `<dpk-page>` with the list of contents a page can hold.
- **`entries`** assemble the layers into the shipped bundles; nothing imports them back.

Code shared by two contents belongs in a lower layer, never in one content imported by another. `dev/lints/conventions.js` enforces this order: `lib` imports none of the layers, `core` imports only `lib`, `components` import no board, view, `src/app` or `src/page`, `boards` import no view, `src/app` or `src/page`, and `views` import neither `src/app` nor `src/page` (`conventions/lib-boundaries`, `conventions/core-content-boundaries`, `conventions/tier-boundaries`). A view or a board does not import another of its own kind, except a board building on `src/boards/base` (`conventions/content-isolation`). Nothing imports an entry back (`conventions/entrypoint-imports`); the barrels `src/views/index.ts` and `src/boards/index.ts`, which register every content, count as entries.

A board that needs another board to draw part of its subject renders that board's tag in its own shadow root instead of importing it (`conventions/content-isolation` forbids the import; the tag does not violate it). The nested board registers its own comment targets, given distinct ids; embedded in a view the view's scan finds them, and as a page's content the outer board folds them into its own snapshot and forwards their submissions, since the page reads only the outer board ([ADR](../adr/20261202_board-renders-board-by-tag.md)).

The whole-screen layouts (`dpk-internal-layout-*`) live in `src/core/layouts/<name>/`, internal to the shell. An element belongs there when it divides **the whole screen** (the scrolling column, a sidebar on either side of the main column, the side panel, the app's sidebar of pages). They are not documented for authors: a page gets these regions through the slots of its content, a region with no content draws nothing, and what floats over the screen (the floating menu) is one fixed element per screen, drawn by the element that owns the page's chrome ([ADR](../adr/20261022_page-as-the-base-form.md)). Anything that lays out part of the screen (a toolbar, a canvas, a card grid) is a component or an atom class instead. A content asks the shell for a layout through `sidebarLayout`, and a page root through the `mainLayout` of its `PageRoot`, rather than overriding the shell's classes.

## State and actions

A view or board has a base state and an ordered draft of human actions. The visible state is derived by reducing those actions over the base state. UI code must not mutate domain state directly; every human-authored change enters through the action pipeline.

Applying an action is a pure operation. It returns the next state, or `null` when the action cannot apply to the current base. This distinction lets the review preserve and explain stale or incompatible actions instead of silently discarding them.

The draft is the plain log of what the reader did, in order: nothing is dropped because it cancels out with something else, so an addition deleted again still shows both steps, and so does a move and its move back. The core still cleans up two narrower things that are not about history: a patch the base (or an earlier patch) already satisfies is dropped as a no-op, and adjacent patches to the same target replace one another so a draft stays one entry per edit rather than one per keystroke. The reader can undo and redo this log (keyboard shortcuts and the floating menu's buttons, core-owned, not per content); a new action clears the redo stack. See the [ADR](../adr/20261023_draft-is-the-log.md), which supersedes the earlier interpretive-drafts ADR.

Navigation describes what the reader is viewing. It is not a draft action and must not become part of the authored change history.

A content describes navigation with a `hashFor` link (`<a href=${intents.stepHref(id)}>`) or with `navigate()` (`data-dpk-navigate`, `api.navigate()`); `location.hash` is read and written only by the core. A `hashFor` href is a whole navigation, not a patch, and the root follows it on click in both hash modes: under `hash="off"` there is no `hashchange` to hear, so the root moves to that navigation itself instead of writing the URL. A content therefore needs no branch of its own for the hash mode, and a click it did not mean as navigation — a modified click, a `target` or `download` link, a `#heading` anchor — stays the browser's.

## Public boundary

The public contract consists only of Custom Elements and their attributes, properties, events, and slots. Lit and the internal TypeScript modules are implementation details. New behavior should fit this browser-native boundary instead of exposing framework internals.

Validate all data that crosses the public or persistence boundary before it reaches domain logic. Derive static types from the runtime schema so the two contracts cannot drift independently.

## UI responsibilities

Keep state transitions, presentation derivation, rendering, and effects distinct:

- **Model** defines immutable UI state, intents, and transitions.
- **Presentation** derives a view model from domain and UI state without touching the DOM.
- **View** renders the view model and emits intents.
- **Adapter** owns Custom Element lifecycle, state replacement, focus, clipboard access, subscriptions, and external callbacks.

Pass view models to views rather than domain services or content definitions: a view's templates receive a context of `{ vm, intents }`, the view model `present.ts` derived and the intents that build and dispatch the actions the templates emit, and reach neither the state nor the draft on their own. Read event values at the view boundary. Do not clear pending user input when an external callback fails.

Use controllers for the lifetime of observers and subscriptions, not as an alternative home for state transitions. Key editable children by entity identity so unfinished input cannot migrate to another entity after rerendering.

Prefer a shared template inside an existing shadow root when UI must share slots and styling. Adding a nested Custom Element also adds a shadow boundary, which changes slot routing and CSS behavior.

## Content responsibility

A view or board supplies a semantic model and action vocabulary; it does not reimplement the core pipeline. The core owns the app, the page, the shell, the review, persistence, navigation, and preview routing. A content owns parsing its base data, applying and describing its actions, resolving navigation, and rendering its domain regions.

Keep these semantic details in mind:

- Action descriptions receive the state after the draft has been applied. Use the optional base state for a meaningful “before” value. An entity created by the draft has no corresponding value in the base.
- When the state stores an order that the content never shows (for example the global order of stories that are only ever shown per cell), implement `canonicalState` so that two states meaning the same page compare equal. Otherwise a patch that only touches that incidental structure is not recognized as a no-op and lingers in the draft.
- A slot only distributes light DOM belonging to its own host. Author-owned preview content therefore needs a slot in the element that owns that light DOM.
- SVG fragments must be created in the SVG namespace. Keep theme-driven SVG paint in styles rather than relying on CSS variables inside presentation attributes.

A content splits its files along the UI responsibilities above: `model.ts` (state, schema, actions and their application), `present.ts` (view model), `render/` or `view.ts` (templates), and `element.ts` (the Custom Element as adapter). When a board has no `present.ts`, add one rather than another template inside `element.ts`.

## Element actions

An embedded component or board has no draft of its own. Its edits are element actions: core records them in the enclosing content's draft (`src/core/element-actions.ts`), and on every draft change the component replays them over its own base data. This is the second reduce path beside a content's own actions. Replay, stale detection and the comment-target signature are the same for every component, so they belong to core, and a component supplies only how one action applies to its data. `replayElementActions` (`src/core/replay.ts`) folds those actions into the data and reports each one as applied or stale, and `ElementActionHost` (`src/core/element-action-host-controller.ts`) holds a component's assigned actions, replays them and announces its comment targets when they change. Do not copy the replay loop into another component.

## Growing the base classes

`ViewElement` (`src/core/element.ts`) and the board bases (`src/boards/base/element.ts`, `canvas/element.ts` and `graph/element.ts` beside it) are already large. Add a capability as a controller or a function the element composes, not as another protected hook on a base class. A hook that only one subclass overrides belongs in that subclass.

## A component's side panel section

Besides the selected element's detail and the author's `<dpk-panel-section>`, an internal component may add sections of its own to the side panel ([ADR](../adr/20261128_side-panel-for-selection-detail.md)). It is an internal API, not part of the public contract, so it is documented here and not in `docs/`.

- **A board** overrides `panelSections()` in `src/boards/base/element.ts`. The board reads it on every render: a section appears while the method returns it and goes away when it stops, or when the board leaves the DOM. A change of label, badge or `hidden` updates the section in place; a change of the names or their order adds the board's sections anew. State the section draws is ordinary board state: change it and let the board render, and the panel draws the section again.
- **Another component** finds its owner with `panelHostOf` (`src/core/panel/dom/host.ts`) and calls `addSection`, keeping the returned handle: `update` replaces the spec in place, `withdraw` removes it, and `invalidate(source)` redraws the content.
- **`render()` runs in the panel's shadow root**, where the component's styles do not reach. Return an internal element with its own shadow root, as a detail does.
- **Names are the component's own.** A board names its sections uniquely among themselves; the owner keeps sections of different components apart by giving a section whose name is taken `<name>-<n>` when it is added, and the section keeps that name while it stays, so the panel's name (`handle.name`) can differ from the spec's. `showPanelSection(name)` takes the spec's name and turns an open panel to it; a closed panel stays closed, since the header's button is how the reader opens it.
- **Every section gets an entry in the floating menu's panel button**, like an author's section. A component therefore adds a section only for something a reader looks for on its own, not for a transient state that a selection bar or a detail already shows.

`src/boards/base/panel-sections.test.ts` pins this behaviour against the real owner and frame.

## Browser capability assumptions

The DOM type library includes APIs that may exist in only one browser engine. Type acceptance is therefore not evidence of browser support. Treat feature detection and real-browser verification as part of adopting a browser API whose availability is not universal.
