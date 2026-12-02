# dpk-comment-panel

The review panel: the list of draft actions and comments, the stale markers, editing and deletion, and the copy hand-off for the agent. It is a Shadow DOM component, and the only place the framework renders content-specific text — through `describe()` and `serialize()`.

Every view and board uses the shared panel. Every page shows it in two places, closed by default and opened by two buttons of the floating menu. **Review comments** (the comment icon) is the `comments` section of the side panel (`docs/components/panel-section.md`): the comments for the agent and the composer, under the panel's section switch with no heading of its own. It stays open while the reader works on the page (a comment often points at what they click next), and closes from the pressed toggle, the panel's × or Escape in the panel; text half written survives closing it. **Activity log** (the history icon) shows the structural changes of the draft in a popover of its own beside the floating menu, on the side of the menu with more room wherever the menu is docked; it closes from the pressed toggle, a press outside it or Escape, and leaves the side panel as it is. Each toggle's badge counts its part of the draft, and hovering or focusing an icon button names it. A page with questions gets a third toggle after them for the questions themselves (section `questions`), with an `answered / total` badge (`docs/index.md`, Questions (grill)).

Review comments are requests to the agent ("fix this here"): they live in the draft and leave with the hand-off. They are not the comments a view or board keeps as part of its content, such as the comments on a user story map's story (`docs/views/usm.md`), which are base data.

## Rendering contract

Action rows are rendered by the content's `describe()` / `serialize()`, and the target choices by `commentTargets()` / `pageTarget()` / `currentTarget()`. `describe()` must not throw when the target has disappeared — stale actions are rendered too, with a `target-missing` / `constraint-violated` / `unsupported-action-type` badge. These hooks are framework internals, not part of the page contract.

## Composer

The composer dispatches a core `comment` action:

```json
{ "type": "comment", "target": "step:google-auth", "payload": { "body": "…" } }
```

A comment written on a selection carries the words it is about as `payload.quote`, and one written in [element comment mode](../index.md#element-comment-mode) carries them with the picked element's tag as `payload.element.tag`; both are optional, so a draft written before them loads unchanged. Such a comment shows the words under its target line, with the element's tag in front when it has one.

| State                                             | Target                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| an explicit request is pending                    | that target (shown as a chip you can clear)                                                                   |
| the "attach to the whole document" checkbox is on | `wholeTarget`, which an app names `app:app`                                                                   |
| otherwise                                         | the page as a whole: `pageTarget(state, nav)`, else `page:<content name>` (qualified `@<page>` inside a page) |

The checkbox appears inside an app, where it moves the note off the page shown and onto the whole document; in a content that holds no pages it appears when the content implements `currentTarget()`, and moves the note onto what the reader is looking at (a prototype's step, say) instead of the page as a whole. `requestComment(target, { quote })` on the view or board element (or `data-dpk-comment="step:id"` in author markup) pre-fills the composer with that exact target, and shows `quote` above the text box when the comment is about selected words, which is how per-element comment buttons work; the chip shows where the note will land, and clearing it returns to the checkbox. The page's [text submit key](../index.md#text-submit-key) (`Ctrl`/`Cmd`+Enter by default) submits, except during IME composition; any other Enter inserts a line break. The `onComment` callback returns the dispatch outcome: a rejected submission retains its text and a successful one clears it.

## Editing a comment

A posted comment has an edit button beside its delete button. It turns the comment into an editor holding its text: `Save` (or the page's [text submit key](../index.md#text-submit-key)) replaces the comment's body, `Cancel` (or Escape) leaves it as it was, and neither fires during IME composition. A blank text cannot be saved; delete the comment instead. An edit changes only the body: the comment keeps its id, target, time and place in the draft, and the stored draft keeps its format, so drafts saved before editing existed load and edit as usual. One comment is edited at a time, separately from the composer's unsent text. Only comments are editable; a structural change is undone by deleting it and making it again. The panel calls `onEditComment(id, body)`; a rejected edit keeps the editor and its text. Without that callback there is no edit button. On a view or board, `element.api.editComment(id, body)` does the same.

Board-element requests use the same composer, with component labels and stable `element:` references; see `docs/boards/index.md`. They do not create a separate comment history.

## Hand-off

| Button                    | Payload                                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `Send to Claude`          | inside a Claude Artifact only: the brief, posted as a comment sent to Claude (`docs/index.md`)            |
| `Copy changes & comments` | the brief — markdown: template, version, navigation, comments, requested changes, then the canonical JSON |
| `Clear all`               | asks first, then removes every draft action, changes and review comments alike; not undoable              |

A comment card leads with the target it was left on, on one line: a long label gives up the context it starts with — the page, the section — before the part that names the target, so a diff line keeps its file and line number, and the whole label is the line's tooltip. Under that line, a comment written on a selection shows the quoted words, quieter than the comment itself and clamped to three lines, and the brief repeats them on a `quote:` line above the comment body.

The hand-off and `Clear all` act on the whole draft whichever section the panel shows. `Copy changes & comments` and `Send to Claude` are disabled while the draft is empty. While the side panel shows no part of the review and there is a draft, the shell floats the same two buttons at the bottom right, so the review can be handed off without opening it.

`element.api.exportBrief()` returns the same markdown as `Copy changes & comments` (including the stale count), and `element.api.exportDraft()` returns the JSON with `template`, `frameworkVersion` and `exportedAt`. Both are produced from the draft only; the agent receives the base HTML separately, so it can diff intent against the current base.

## Standalone use

The panel is a normal custom element, but it expects a derivation, not a state: assign `definition`, `state`, `navigation` and `derivation`, and re-assign `derivation` after every change. Inside a view or board the base element does that for you.

| Property (attribute: false)                            | Type                                                   | Purpose                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `definition`                                           | `ViewDefinition`                                       | `describe` / `serialize` / `commentTargets`                                         |
| `state`                                                | derived state                                          | passed to `describe`                                                                |
| `navigation`                                           | `Navigation`                                           | passed to `commentTargets`                                                          |
| `derivation`                                           | `Derivation`                                           | the draft, comments, stale list                                                     |
| `issues`                                               | `ValidationIssue[]`                                    | last rejected dispatch, rendered as an inline alert                                 |
| `pendingTarget`                                        | `string \| null`                                       | target ref focused by `requestComment()`                                            |
| `pendingQuote`                                         | `string \| null`                                       | the words the pending comment is about, shown above its text box                    |
| `exportBrief`                                          | `() => string`                                         | optional canonical host brief (shared fallback otherwise)                           |
| `sendToClaude`                                         | `() => Promise<{ ok: true } \| { ok: false, reason }>` | shows the `Send to Claude` button and runs it; left unset outside a Claude Artifact |
| `onDelete` / `onClear` / `onComment` / `onEditComment` | callbacks                                              | the only way the panel changes anything                                             |
| `authorOf`                                             | `(id) => string \| undefined`                          | the name shown beside an entry's target, for a draft shared between readers         |
| `canEditComment`                                       | `(id) => boolean`                                      | which comments get an edit button; all of them when unset                           |

The boolean `embedded` property/attribute hides the panel heading and its copy button when the enclosing view or board supplies those controls. The composer, draft rows and Clear button remain unchanged.

The `section` property/attribute picks the part of the draft the panel lists: `changes` lists the structural changes alone, without the composer; `comments` lists the review comments with the composer; anything else (the default) lists both, review comments first, each under its own heading. `headless` hides that heading alone, for a host that names the section itself; the counts, the copy and the send stay.
