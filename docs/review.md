# Review, draft actions, and reader tools

Read this page when applying a review brief, wiring `data-dpk-target` / `data-dpk-check` / context menu entries, or checking how draft actions, staleness, Check Mode, and element comment mode work.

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

`id` is the action's own identity, written `<writer>:<seq>`: the writer is one random id per browser, kept in `localStorage`, and `seq` counts that browser's actions up from 1. It is used to delete the action and to tell which actions the [change log](changes.md) says were handled. `createdAt` is set by the browser, and `note` is an optional free-form note. Everything else is the content's vocabulary: there is no generic `SET_FIELD` / `DELETE` / `MOVE`. An action describes the desired end state, so replaying a draft produces the same page every time.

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
- The reader can **undo and redo** this log — Cmd+Z/Ctrl+Z and Shift+Cmd+Z/Ctrl+Shift+Z/Ctrl+Y, or the buttons in the floating menu (each is disabled when there is nothing to undo or redo) — ignored while focus is in a text field so native text-editing undo keeps working. Undo removes the draft's last entry (comments included) and redo replays it; the entries one `dispatchBatch()` recorded (a Kanban bulk move, say) are undone and redone together; dispatching a new action clears the redo stack. An app with pages shows these once, in the app's own menu: undo and redo apply to the whole app's draft, not to one page at a time. The redo stack does not survive a reload. **Clear all** is not part of the log: it asks first, and neither undo nor redo brings the draft back.
- `comment` actions accumulate. They are draft actions, not a second channel, and their targets are the page's meaning elements — plus, from [element comment mode](#element-comment-mode), one `node:` target per element the reader picked, named by a locator rather than by the page's own model.

## Review and the hand-off

The review's `Copy changes & comments` button puts the hand-off brief on the clipboard: readable markdown that ends with the canonical draft JSON. A comment written on a selection names the quoted words on a `quote:` line above the comment body, so the agent reads the comment against the words it is about. A comment's card names where it was left, and that name is a button while the page marks the target: pressing it takes the reader there — the same move as a change's **Show** ([Change notices](changes.md)), including a target a pane or a tab keeps out of sight and a target of another page of an app. A comment on the whole page keeps the name as a label, since there is nowhere to go. Once there is a draft, the same `Copy changes & comments` (and `Send to Claude`, below) also floats at the bottom right while the side panel shows no part of the review, so a reader who only wants to hand the review back does not have to open it. Hand the brief to the agent: it applies the requested end state to the base HTML, keeps the ids of the concepts that survived, and drops the draft envelope from the JSON. The page never mutates its own base data, so the HTML the agent writes back is the new source of truth.

Inside a Claude Artifact published with the `comments` capability, the review also offers **Send to Claude**: the brief is posted as a comment sent to the Claude session that published the page, pinned to the content element. A brief over the 4 KiB comment limit is stored as a document in the `reviews` collection of the artifact's database (when the page also declares `db`), and the comment points at it; the document holds `brief` (the same markdown) and `draft` (the canonical JSON). The button appears only when the viewer can send to Claude right now; a failed send says why and leaves the copy button as the way on. Elsewhere nothing changes.

## Check Mode

A toggle in the floating menu, before the review's own sections, lets the reader tally what they have already looked over during a long review, independent of comments or questions. Turning it on shows a small badge at the corner of every element already marked `data-dpk-target` — the same marker [Change notices](changes.md)' **Show** and the [context menu](#context-menu) use, so most views need no change to support it: a content page's own [targets](#targets) list is what Check Mode covers. Clicking a badge marks it checked; clicking again clears it.

A badge is a child of the box its target is laid out in, so it travels with the target — a scroll of its own column, a diagram pan, a zoom, a maximized panel — instead of being pinned over the page. A target panned out of a diagram's canvas takes its badge out of view with it.

Not everything marked for **Show** is a unit the reader works through. A diagram's relation lines and links, a message, and a board's axis heads — a USM activity's column head, a step's head, a milestone row's head — keep the target so **Show** can point at them, and say `data-dpk-check="off"` to opt out of Check Mode; a badge on a header that stays on screen while its cards scroll under it would tally the axis, not the work. The attribute opts out the whole subtree below the element that carries it, and any other value still counts as a target. In your own markup, use it the same way — checkable items do not need it, and a container of them must not carry it.

A checked element that a later change log entry targets (its `target` matching the same ref) shows "(?)" instead, until the reader checks it again — Check Mode reuses the change log already on the page rather than tracking changes on its own, so a page with no change log never goes stale, only checked or not.

This state is entirely the reader's: it lives in `localStorage` under `<storage key>:check-mode`, the same way the change notices' own read history does, and it is never written into the draft or the hand-off brief — the agent never sees it. Turning Check Mode off clears every mark, so the reader is asked to confirm first, with the same prompt as [dpk-confirm-dialog](components/confirm-dialog.md) — unless nothing is checked yet, in which case it turns off at once.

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
