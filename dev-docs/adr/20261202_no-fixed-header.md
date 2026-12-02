# No fixed header; the review comments are part of the side panel

## Status

accepted

Supersedes [ADR: The screen's chrome is a fixed header row and a floating menu](20261029_fixed-header-with-floating-menu.md), [ADR: An author can list the pages in a rail under the fixed header](20261127_opt-in-page-rail.md) and [ADR: The pages of a document can also be a resizable column of rows](20261130_resizable-page-list.md), and the header placement of [ADR: Switch boards from the header, not a rail](20261023_header-board-switcher.md). Supersedes three points of [ADR: The selected element's detail and the author's notes share one side panel](20261128_side-panel-for-selection-detail.md): the review comments and the questions are no longer kept out of the panel, a section no longer gets a button of its own, and the side panel no longer maximizes over the main column. The rest of that record stands.

## Context

The fixed header row and the floating menu split the reader's controls in two by role: language, theme and settings sat in the header, while undo, the review, Check Mode and the notices sat in the menu. In use, that split cost more than it gave:

- **The header took a row from every page** to hold a title and a few rarely used controls, and a template that wanted the top of its column had to work around the row.
- **The split between the two surfaces followed no rule the reader could see.** Language and theme in the header, the notices in the menu: a reader looking for a control had to guess where it lived.
- **The whole review floated as a popover over the page** while the side panel took the right-hand edge too. Two right-hand surfaces had two placements and two clearance rules, and the panel's sections and the review's sections were opened by buttons in different places.
- **Pages had three navigations**: the header switcher, the rail and the wide column. Each drew the same intents (switch, rename, remove, add) in its own place, and the switcher came back under 720px for both columns.

## Decision

The screen has one floating menu, one side panel and, in `<dpk-app>`, one sidebar of pages. There is no fixed header row.

- **`<dpk-app>` draws no title bar.** The document's title stands at the top of the sidebar of pages, beside its fold/expand toggle, while the sidebar is expanded; folded, it stays in the DOM as the page's `h1`, visually hidden. A view or board used on its own has no sidebar, so its title is in-flow at the head of the main column, with the author's `slot="header"` beside it. Either way the title no longer takes a row from the screen.
- **`<dpk-plain>` is a second root for a page whose author writes all of it.** It has no title bar, sidebar of pages or `slot="header"`: its children are the page as written, and the kit adds the floating menu (with the bell, the gear and the theme), the side panel and the review of the plain view. A page with a layout of its own, such as the landing site, no longer nests that layout under the kit's title and sidebar.
- **The floating menu holds the reader's controls for the review and the draft**: undo and redo, Check Mode, the review's toggles, the panel's sections and the sync status. The change notices, the settings gear and the theme are the page's own controls: when `<dpk-app>` draws its sidebar of pages they stand at the bottom of the sidebar, in the column of icons whether folded or expanded, and the notice list opens to the right of the bell; without that sidebar they are in the floating menu. The language has no button: the reader picks it in the settings, as it is chosen rarely. It is docked at the top of the right edge by default and keeps its drag, edge-docking and remembered spot. The panel's sections are one button that opens a menu, so the menu does not widen with the number of sections.
- **The menu publishes the room it takes** as `--dpk-floating-menu-clearance` while it is docked on the right. It floats over the page and takes no width from it: the title bar keeps a gutter of that width so its right-hand controls stay pressable, and content uses the same property for controls of its own parked on the right.
- **The review comments and the questions are sections of the side panel**, with reserved names, opened by the menu's review toggles. One right-hand surface means one placement, one Escape rule and one clearance. A reader who wants a detail and the review side by side switches sections instead.
- **The side panel does not maximize.** On a wide screen it keeps the column beside it and only its edge resizes it, up to 560px; a reader who needs more room for a section reads it at the widest width instead of covering the content. Escape inside the panel no longer has a maximized state to undo first. The bottom sheet on a narrow screen keeps its half and full heights.
- **The activity log keeps its own window.** The menu's history button floats it in a popover beside the floating menu, on the side of the menu with more room wherever the menu is docked, and a press outside it or Escape closes it. The log is read while the reader works: they make a change and glance at the line it added, or delete it there, without the side panel taking its section away from a detail they have open.
- **The settings are a modal dialog, not a section of the side panel.** The gear opens it with the categories in a column on the left (General, Display when the content has switches, then the view's own) and the chosen one beside it; under 720px it fills the screen with the categories as a row on top. Settings are changed rarely and away from the content, so they do not take the panel from a detail or the review, and `panel="none"` no longer has to keep a panel for them.
- **`<dpk-app>` has one sidebar of pages.** It is folded to icons or expanded to rows with names; `page-nav="sidebar-wide"` starts it expanded and any other value except `none` starts it folded. The toggle is at the top of the sidebar, the expanded state is remembered per document as the reader's view state, the expanded sidebar keeps the resizable edge, and on a phone the expanded sidebar lies over the page while the folded one keeps its column. "+" at the bottom lists the contents that can be added.

## Consequences

- A new control has one of two places to go: the floating menu if it acts on the review or the draft, the sidebar's foot if it is the page's own. The menu has to stay short, which is why the panel's sections are a menu of their own and the language moved into the settings.
- A reader of `<dpk-app>` sees the document's title only while the sidebar is expanded, and with `page-nav="none"` not at all. The sidebar's highlighted page, not the title, answers "where am I".
- The review comments and a detail can no longer be read at once; the activity log can be, beside either. A board that wants a reader to compare a detail with a comment has to quote the target in the comment.
- A maximized dialog panel no longer has a header row to keep clear of; `--dpk-header-height` is gone.
- `page-nav` keeps its attribute but now only chooses the start state: `sidebar` and `sidebar-wide` differ in how the sidebar starts, not in what it is. A bundle that predates a value starts folded.
- The sidebar has one rendering of switch, rename, remove and add. Renaming in place happens only while it is expanded, where the name has room.

## References

- [20261029_fixed-header-with-floating-menu.md](20261029_fixed-header-with-floating-menu.md)
- [20261127_opt-in-page-rail.md](20261127_opt-in-page-rail.md)
- [20261130_resizable-page-list.md](20261130_resizable-page-list.md)
- [20261128_side-panel-for-selection-detail.md](20261128_side-panel-for-selection-detail.md)
- `docs/index.md`, `docs/page.md`
