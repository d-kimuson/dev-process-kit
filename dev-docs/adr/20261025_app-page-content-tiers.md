# Split the document into an app, pages and page content

A document is one `<dpk-app>`; a page is one switchable subject inside it, named and holding exactly one view or board; a view or board is what a page shows, and a component never fills a page. Placement, not an attribute, decides whether a board is embedded in a view or is the page's content.

## Status

accepted

Supersedes [20261020_multi-board-pages.md](20261020_multi-board-pages.md), [20261022_page-as-the-base-form.md](20261022_page-as-the-base-form.md), [20260924_dpk-naming.md](20260924_dpk-naming.md), [20261022_drop-component-role-word.md](20261022_drop-component-role-word.md), [20260920_per-template-entries.md](20260920_per-template-entries.md) and [20261023_diagram-as-board.md](20261023_diagram-as-board.md), each only where this record replaces what it decided; each of their statuses says which part of it stands.

## Context

Until this decision the page was the root of a document, and a page held several items, one of them shown at a time ([20261020_multi-board-pages.md](20261020_multi-board-pages.md)). The page owned the header, the review, the draft, its storage, the brief and the hash, so a subject that a reader would agree on separately had to be a child of the page rather than a page of its own. Two shapes followed from that: a page holding several of the items, and — once the page became the base form — a document whose root was a page even when it held one subject.

The same shape made the vocabulary drift. A template tag named an element that a page hosted; a diagram could also act as a board of a page, so it grew an attribute to say whether it was a board that day, and a second attribute to say which board it was ([20261023_diagram-as-board.md](20261023_diagram-as-board.md)). The item's kind, its chrome and its data ownership were then three things to keep in step, and the same element rendered differently depending on two attributes that every author had to remember.

What the reader agrees on is one subject at a time: the scope of a feature, its domain events, its screens. Those subjects are peers of one document. The document is what the reader reviews, drafts, hands off and links to; a subject is not. Keeping the chrome in the page put the review and the draft one level below the thing that owns them, so several subjects either meant several documents, each reviewed separately, or one page whose "page" meant a container of subjects instead of a subject.

Three alternatives were considered. Keeping the page as the root and adding an app only for the multi-subject case would have brought back the two shapes the page-as-the-base-form decision had just removed. Merging views and boards into one element kind would have lost the one thing the tag has to say: whether the element can sit inside another page's content or only fill a page. Keeping the template tags and adding board tags beside them would have left two vocabularies for the same tier, with nothing to say which one a new element should join.

## Decision

- **The document owns the chrome; the page is one subject.** `<dpk-app>` holds one header, one floating menu, one review, one draft, one storage record, one hash, undo and redo, the brief and the hand-off. `<dpk-page name="…">` inside it is one switchable subject with its own name and label, and the app draws the chrome once for the document rather than once per subject.
- **A page holds exactly one view or board.** Its content is one `dpk-view-*` or one `dpk-board-*` element, which owns its meaning model, its actions and its regions. The page contributes its name, its label and its own panel; it is thin by construction.
- **A view is page-only; a board is embeddable and can be a page.** `dpk-view-*` fills the page it is in and cannot be embedded. `dpk-board-*` is a self-contained surface that a view can embed and that can also be the content of a page. Placement decides which the board is that day: there is no `variant` attribute and no board attribute, and an embedded board draws its own frame while the same board as a page's content is the page.
- **A component never fills a page.** `dpk-*` is a component: it is embedded in a view's or a board's content or in the author's own markup, and it has no page contract.
- **Several subjects are several pages of one app.** The reader switches pages; the review, the draft, the brief and the hash span all of them, and a target or a link names the page it belongs to. Adding, removing and renaming a page are the app's own changes of the draft, so they are reviewed and handed off like any other.
- **The tag states the tier.** Page content carries its role word (`view-` or `board-`), a component stays bare, the document is `dpk-app`, the page is `dpk-page`, and a sub-element that a view or board renders for itself stays `dpk-internal-*`.
- **The entries follow the tiers.** A view ships one entry per view, boards ship as one entry, components as another, and the union of them stays one URL. Each entry also registers `<dpk-app>` and `<dpk-page>`, so a page loads the entry of its view, `boards.js` for its boards, or both, and never the views it does not use.
- **No compatibility aliases.** The template tags, a template that is the page root on its own, the board attribute, the variant attribute and the board action vocabulary are removed rather than aliased, as every earlier tag rename in this project was.

## Consequences

- An agent writes one app and one page per subject the reader has to agree on, and the reader reviews and hands off once. A comment can point from one page to another, which a page of several items could do only within itself.
- Every board has to work in two placements: embedded inside a view's content and filling a page. A board cannot assume that it owns the window, and one that measures its layout has to lay out again when its page becomes visible; a view is always the page, which keeps its whole-page layout honest.
- The distinction that used to be two attributes is now in the tag. A page whose subject moves from prose into a page of its own changes the tag, not an attribute, and a component that would like to fill a page has to become a board.
- The app is the largest piece of the shell and a bug in it is a bug on every page, while the page is thin enough to stay a proxy: the page's definition, controller and API are the content's, and the app routes every page's actions.
- A page is no longer a document. Markup that starts at a page is not a document, and a document that held one subject now says so with an app around one page; the docs, the samples and the guidance an agent follows all lead with the app.
- The superseded vocabulary goes without aliases. A page that pinned an earlier version keeps loading the bundle it pinned, and a page generated against this decision or later uses these tags.

## References

- [20261020_multi-board-pages.md](20261020_multi-board-pages.md)
- [20261022_page-as-the-base-form.md](20261022_page-as-the-base-form.md)
- [20261023_diagram-as-board.md](20261023_diagram-as-board.md)
- [20260924_dpk-naming.md](20260924_dpk-naming.md)
- [20260920_per-template-entries.md](20260920_per-template-entries.md)
