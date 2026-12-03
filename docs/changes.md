# Change notices

Read this page when regenerating a page after a review to announce what changed (`data-dpk-changes`), mark `addressed` draft actions, or wire **Show** targets.

When you regenerate a page at the reader's request, tell them what changed. Put a change log **after** the [base data](index.md#base-data) — base data first, always — as another child of the content element. It is the page's history: **each regeneration appends one version at the end**, and earlier versions stay as they were. Written before the base data, it is read as the base data by a released bundle that does not skip option blocks, and the page opens to the error banner.

```html
<dpk-view-usm storage-key="checkout-usm">
  <script type="application/json">
    { "activities": [] }
  </script>
  <script type="application/json" data-dpk-changes>
    {
      "addressed": "k3f9ab12:1-14,x7a2c0d9:1-3",
      "revisions": [
        {
          "revision": "2026-10-12.1",
          "changes": [{ "id": "flow", "title": "Split checkout into address and payment" }]
        },
        {
          "revision": "2026-10-13.1",
          "changes": [
            {
              "id": "guest-pay",
              "title": "Added guest checkout",
              "body": "Per the comment on step:pay.",
              "target": "story:checkout.pay.guest"
            },
            { "id": "copy", "title": "Tightened the wording on every step" }
          ]
        }
      ]
    }
  </script>
</dpk-view-usm>
```

- `revisions` lists the versions **oldest first**; the last one is this version of the page. On each regeneration, add a new entry at the end with a new `revision` name (unique in the log) and **only the changes made in that regeneration**. Do not edit, merge or repeat the changes of earlier versions. You may drop versions from the start once the log gets long.
- Each change has a `title`, and optionally a `body`, an `id` (unique within its version; the position is used when omitted, so give ids when the list can be reordered), a `target` (`type:id`, as in [Targets](review.md#targets)) and a `navigate` (hash syntax, `view=flow&screen=cart`) for where it is seen when the target alone does not say.
- `addressed` (optional, at the top level) names every draft action the page has handled so far, all regenerations included, as `writer:from-to` ranges joined by commas (`k3f9ab12:1-14,x7a2c0d9:1-3`). Omitted (or `""`) means empty. Omit it only until a brief has printed a value; from then on keep the latest value, even in a round that handles nothing, or the actions it named return to the draft. When set, each reader's page drops what it names from its draft — in a [shared draft](sync.md), from everyone's — so a handled request does not come back. Do not work it out yourself: the brief prints the next value (the current one grown by the draft it hands over), and you **replace** the old value with it. To leave a request for a later round, split its id out of its range (`k3f9ab12:1-4,k3f9ab12:6-14` leaves `k3f9ab12:5` in the draft). An action id of the older UUID form is never named, and stays until the reader removes it.
- Leave the block out until there is something to announce. A log of one version may also be written as `{ "revision": "…", "changes": [ … ] }` (with `addressed` beside them).
- The change log is not base data: the view never reads it, and a malformed log shows a banner without touching the page.
- Inside an [app](page.md), the log goes **directly under `<dpk-app>`**, not on a page's view or board: a page's content draws no shell, so a log there is ignored (and reported on the console). Qualify each `target` with its page (`story:checkout.pay@scope`) and write `navigate` with the page key (`page=scope&scope.step=pay`).

## Unread state and bell

The floating menu gets a bell after Check Mode (at the bottom of the sidebar of pages instead, when `<dpk-app>` draws one; its list opens to the bell's right), and each reader is told only what is new to them:

- A reader who opens the page for the first time is told only this version's changes, not the whole history.
- A returning reader is told every version since the one they left unread changes in. If that version has been dropped from the log, they are told every version kept.
- Only this version's unread changes pop up as toasts (three at a time; each fades after a few seconds unless pointed at). Older unread changes wait on the bell.
- The bell's badge counts every unread change. Opening the bell lists every version kept, newest first, and clears the toasts.
- Each change is marked as seen on its own. One with a **Show** is seen when the reader follows it, from its toast or its card. One without a **Show** is seen when the list shows its card.
- A toast that is closed or fades away, and a card whose **Show** is not followed, leave their change on the badge.
- **Mark all as read** (in the list, and under the toasts when there are several) clears every unread change at once.
- Where the reader is in the history is remembered in `localStorage` under the key `<storage key>:seen-changes`. Under `storage="off"` / `"memory"` it lasts only for this page load, so every load counts as a first visit.

## Show and `dpk-reveal-target`

**Show** (on a toast or in the list) navigates to where the target is seen, brings it into view and highlights it for a few seconds. `target` must be a non-empty `type:id` string with no whitespace:

| Form                            | Points to                                                                                                                            | Example                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| `<type>:<id>`                   | An entity in a standalone view or `<dpk-plain>`, or an author element marked `data-dpk-target="<type>:<id>"`                         | `story:checkout.pay`, `screen:cart`    |
| `<type>:<id>@<page>`            | An entity on `<dpk-page name="<page>">` inside `<dpk-app>` (switches to that page, applies its navigation, then highlights the item) | `story:checkout.pay@scope`             |
| `element:<id>/<kind>/<item-id>` | An element inside a board or component with `id="<id>"` (segments URI-encoded; append `@<page>` inside `<dpk-app>`)                  | `element:orders-schema/node/orders@db` |
| `grill:<id>`                    | A question in the root's `data-dpk-grill` block (opens the Questions panel on that question; append `@<page>` for a page's grill)    | `grill:retry`, `grill:retry@scope`     |

Per-content **Show** targets: [USM](views/usm.md#change-notices), [Prototype](views/prototype.md#change-notices), [Slides](views/slides.md#change-notices), [Task board](views/task-board.md#change-notices), [Delegation poker](views/delegation-poker.md#change-notices), [Plain](views/plain.md#change-notices), [Boards](boards/index.md#element-comments-and-view-integration), [Whiteboard](boards/whiteboard.md#change-notices), [Event storming](boards/event-storming.md#change-notices), and [Example mapping](boards/example-mapping.md#change-notices).

In your own markup — the plain view's sections, a prototype's slotted screens — mark the element yourself with `data-dpk-target="type:id"` (space-separated when one element stands for several targets). A change with only `navigate` just navigates; one with neither has no **Show**.

A marked element may be out of sight — in a pane, a tab or a fold that is closed. Before scrolling, **Show** asks whatever hides it to show it: the target's ancestors receive a cancelable, bubbling, composed `dpk-reveal-target` event (`detail.ref` is the target), and one that shows its part calls `preventDefault()`; the reveal then waits a few frames for the draw before it scrolls and highlights. `dpk-tabs` and `dpk-board-formal-model-diagram` already answer it, and a component of your own does so with one listener ([boards](boards/index.md#custom-component-providers) step 8); a target nothing shows is left alone.

Inside an [app](page.md), the app asks the target's page content to show it before it looks for the element, because a part a content has not drawn at all — another design doc, a settings section — has no element for the event to start from.
