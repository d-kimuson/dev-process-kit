# The pages of a document can also be a resizable column of rows

## Status

accepted

Adds a fourth value to the `page-nav` attribute [ADR: An author can list the pages in a rail under the fixed header](20261127_opt-in-page-rail.md) introduced; that decision is neither superseded nor rewritten. The header switcher stays the base form, and `page-nav="sidebar"` keeps its rail.

## Context

The rail trades width for a list the reader can see at a glance, and its two-line tabs hold the icon of a page next to a name of a few short words. That fits pages named "scope", "domain", "screens". It does not fit a document whose pages are named in longer words — a design doc's "refund rules and the cases they make exceptions for", a task board's "what we ship this week" — because a 56px tab cuts the name to two clamped lines, and a reader scanning for one has to read the titles of all of them.

Two other designs were considered and rejected:

- **A second attribute** (`page-nav-style`, `page-nav-width`) — the rail's ADR recorded that a later nav style has to fit `page-nav` itself, so that one attribute answers "what does this document's page nav look like". A second attribute multiplies the states a reader has to combine.
- **The shell's own sidebar region** (`dpk-internal-layout-sidebar`) — it is the author's region for a page's content, not the app's page nav. It also carries a fold button, keeps its width per template for the whole origin, and switches to a drawer or a stacked bar on a narrow screen, none of which is "the header's switcher takes over under 720px".

## Decision

`page-nav="sidebar-wide"` draws the app's pages one per row — icon, name and the draft's count on one line — in a column before the page shown, in place of the header's switcher.

- **One rendering serves both columns.** The rows and the rail are the same tab list, the same keys and the same intents; only the classes, the wrapping of a name and the label of the "+" differ. A change to adding, renaming or removing a page therefore reaches both columns at once, which the rail's ADR named as its main cost.
- **The reader resizes the column, and the document keeps the width.** The edge between the column and the page is dragged, or focused and moved with the arrow keys, and the width is remembered with the document's own view state (`storage-key`), never in its draft: how wide a column suits a reader is how they look at the document, not a change to it. The width is bounded (160–400px, 220px by default) because a column of names has no use for a template sidebar's 560px, and the page beside it still has to be readable at 720px.
- **The header's switcher returns under 720px**, exactly as it does for the rail: the app has one breakpoint for "a column costs too much width", and a second one would be a second rule to keep in step.

## Consequences

- `page-nav` now has four values (`none`, the header switcher, `sidebar`, `sidebar-wide`). A later nav style still has to fit this one attribute, and a bundle that predates a value falls back to the switcher, which is the base form every document reads without it.
- A long name is cut to one line with an ellipsis, so the whole of it lives in the row's title — the rail's two clamped lines and the row's one line are two answers to the same problem, and a reader learns one of them per document.
- The two columns are one markup, so a style written for a row can reach the rail. The rail's rules stay as they are and the wide column overrides them from its own class, so a change to one column shows up in the diff of that column alone.
- The width is a reader's setting stored per document; a document that turns storage off keeps it only for the page load, like the side panel and the menu's spot.

## Addendum (2026-12-02): the arrangement this column belongs to

This record decides the page nav only. Read with the record it adds to ([20261127_opt-in-page-rail.md](20261127_opt-in-page-rail.md)) and the one before it ([20261029_fixed-header-with-floating-menu.md](20261029_fixed-header-with-floating-menu.md)), the current arrangement of the document's chrome is:

- **A fixed header row across the top.** Brand, page nav, the title, the content's own header controls and the author's header slot, then the language, the theme and the settings. The row takes its height out of the screen and publishes it, so a maximized panel paints clear of it.
- **The page nav is the row's switcher by default, or a column under the row.** `page-nav="sidebar"` draws the rail, `page-nav="sidebar-wide"` the list of rows this record adds, and under 720px the switcher takes either column's place. A document without `page-nav` gets the switcher and `page-nav="none"` draws no page nav at all.
- **A floating menu holds the work's own controls.** Undo and redo, the review's sections, Check Mode and the changes bell are dragged by the reader and dock to the nearest edge, remembered per document. The menu hangs from an edge under the header, never over it.
- **The page's content draws neither of them.** It contributes its controls to the header and its regions to the main column, so the chrome is drawn once per document and never per page.

## References

- [20261127_opt-in-page-rail.md](20261127_opt-in-page-rail.md)
- `docs/page.md`
