# A board that needs another board draws it by tag

A board that needs another board to draw part of its subject composes the other board as an element in its own shadow root — `<dpk-board-x chrome="none" …>` — and passes it only through its public attributes and properties, never by importing it. The nested board registers its own comment targets; how they reach the draft depends on where the outer board sits.

## Status

accepted

## Context

`dpk-board-formal-model-diagram` reads a formal model and offers a State-diagram pane beside its Model and Code panes. A state diagram already exists as `dpk-board-state-diagram`, with its own data schema, routing, drag, selection, side-panel detail and comment targets. Rebuilding any of that inside the new board would duplicate a solved diagram, and copying its routing into `src/boards/base` would grow the shared base to cover one board's needs.

The lint that keeps the tiers apart (`conventions/content-isolation`) forbids one board from importing another, and for good reason: a board is a shipped element, not a shared module. The rule reads imports, not rendered markup, so a board may still _render_ another board's tag. Until this decision nothing did, so the pattern was unstated and a future author could not tell an oversight from a rule.

The alternative — making the state pane a component, so a component could own the diagram — inverts the dependency: the nesting would be component-renders-board, which the architecture puts the other way (boards may compose components, not the reverse). The state diagram is a board because it can be a page's content; it stays one.

## Decision

- **Compose by tag.** A board that needs another's drawing puts that board's element in its own shadow root. It may set the nested board's public attributes and properties (`id`, `chrome`, `heading`, `subject`, its data) and nothing else: no reaching into its shadow root, no restyling across the boundary.
- **Each board keeps its own comment targets.** The nested board registers its own `element:<nested-id>/…` refs; the outer board registers only what it draws itself, and never repeats a nested ref (two providers that named the same ref would both be dropped as ambiguous). The outer board builds the nested board's provider id from its own (`<outer-id>__<part>`), so the two never collide.
- **How nested targets reach the draft depends on placement, and the outer board bridges it.** Embedded in a view, the view's shadow-root scan finds the nested board and reads its targets and submissions directly. As a page's content, the page reads only the outer board's `componentSnapshot` and does not scan the shadow root, so the outer board folds the nested board's live `commentTargets` into its own snapshot after each render, and accepts a nested `dpk-comment-submit` into its own draft. Only the board that hosts the nested board knows it is there, which is why the bridge is the board's responsibility, not the shell's.
- **A component does not draw a board this way.** The dependency direction stands: a board may compose a component (as every diagram composes `dpk-dialog-panel`), but a component that needs a board's meaning is a board.

## Consequences

- The two boards load together: both are registered by `boards.js`, so a page that loads `boards.js` for the outer board always has the inner one. A page that imports one board's module directly must import the other too; no board in this repository is shipped as its own entry, so this does not arise today.
- A nested board placed inside a `hidden` pane measures at zero width; it re-measures when the pane is shown, through its own `ResizeObserver`. Real-browser QA covers this rather than a unit test.
- The nested board's state (a selection, a dragged position) is the outer board's business to keep alive: the outer board must not recreate the nested element on every render, or it resets them. It stays in the tree and only its data changes.
- Moving the reader's view to a nested target from the review rail needs the target to be visible; a target in a hidden pane is not revealed (the core's reveal gives up on a target it cannot show). This is the same limit `dpk-tabs` has, and it is documented per board.

## References

- [20261023_diagram-as-board.md](20261023_diagram-as-board.md) — why a diagram is a board
- `src/boards/base/element.ts`
- `dev/lints/conventions.js` (`content-isolation`)
