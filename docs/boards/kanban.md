# dpk-board-kanban

Columns of cards, read left to right, with cards in priority order top to bottom. Reviewers move cards between and within columns and add new ones; each change is recorded as a draft action for the agent to fold into the JSON.

A board, not a diagram: it sits in the page's normal flow at its natural height, not over a pan/zoom canvas. It shares most of the diagrams' public contract (data paths, tags, comments, element actions, the board's name — `heading`): `docs/boards/index.md`, except the canvas-only parts — there is no `resetView()`, no pan/zoom, and no `--diagram-height` sizing. Embedded, maximize still works, lifting the board to fill the viewport as for any diagram; as a page's content it already fills the page.

```html
<dpk-board-kanban id="checkout-board" heading="注文フロー刷新">
  <script type="application/json">
    {
      "members": [
        { "id": "kimura", "name": "木村" },
        { "id": "sato", "name": "佐藤", "tone": "green" }
      ],
      "columns": [
        {
          "id": "todo",
          "label": "ToDo",
          "color": "gray",
          "cards": [
            { "id": "login", "number": 1, "title": "ログイン画面", "tags": ["UI"], "assigneeId": "kimura" },
            {
              "id": "order-api",
              "number": 2,
              "title": "注文 API",
              "description": "冪等キーを受け付ける。",
              "tags": ["API"]
            }
          ]
        },
        {
          "id": "doing",
          "label": "作業中",
          "color": "blue",
          "limit": 2,
          "cards": [{ "id": "stock", "number": 3, "title": "在庫の仮確保" }]
        },
        { "id": "done", "label": "完了", "color": "green", "cards": [] }
      ]
    }
  </script>
</dpk-board-kanban>
```

`heading` names the board (the page switcher and the review list use it, and it groups the board's comment targets), so name it after what it shows — the model, aggregate or flow; without it the name is the diagram's kind (`Kanban` / `カンバン`). The board draws the name nowhere: its one row is controls only.

## Data

`columns` is the board, in reading order (left to right). `members` are the people a card may be assigned to.

| Column field  | Required | Meaning                                                                                                                     |
| ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| `id`          | yes      | Stable id, unique on the board. It is the comment target (`element:<board-id>/column/<id>`).                                |
| `label`       | yes      | Column heading.                                                                                                             |
| `description` | no       | Shown under the heading and as its tooltip.                                                                                 |
| `color`       | no       | Heading color: `gray` \| `blue` \| `green` \| `amber` \| `violet` \| `red`. Cards keep theirs.                              |
| `limit`       | no       | WIP limit, an integer ≥ 1. The count reads `n / limit`, and a column over it is highlighted.                                |
| `done`        | no       | `true` for the column a finished card sits in: what a card's blockers are measured against. At most one column may be done. |
| `cards`       | no       | Cards, in priority order (top to bottom).                                                                                   |

A board with no data starts from three columns — `To do` / `In progress` / `Done` (ToDo / 作業中 / 完了), the last one done — so a page added from the app's **+** menu is a board to fill rather than an empty one. The board has no way to add a column, so write `columns` to choose your own.

| Card field    | Required | Meaning                                                                                                                                                                            |
| ------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | yes      | Stable id, unique across the whole board. It is the comment target (`element:<board-id>/card/<id>`).                                                                               |
| `number`      | no       | The card's number, unique on the board: the card shows it as its key `TASK-<number>`.                                                                                              |
| `title`       | yes      | Text on the card.                                                                                                                                                                  |
| `description` | no       | Shown on the card (up to three lines) and in full as the tooltip.                                                                                                                  |
| `tags`        | no       | Tag filter values, shown on the card.                                                                                                                                              |
| `assigneeId`  | no       | The member the card is assigned to (`members[].id`), shown at the card's bottom right as an avatar and a name.                                                                     |
| `assignee`    | no       | The old free-text assignee, still accepted: matched to a member by id, then by name; a string that names no member stays as the text it is. `assigneeId` wins when both are given. |
| `blockedBy`   | no       | Cards that must be finished before this one can start, each once; never a cycle or the card itself.                                                                                |
| `links`       | no       | `[{ "url", "label"? }]`. An `http(s)` URL, unique on the card; the card shows the first few as chips and the detail lists them all.                                                |
| `questions`   | no       | Question references for the page's questions (`docs/questions.md`).                                                                                                                |

Members carry an `id` (unique on the board, as column and card ids are), a `name`, and an optional `tone` (`gray` | `blue` | `violet` | `green` | `amber` | `accent`); without one a member takes the palette by position, skipping the neutral gray.

Duplicate column, card or member ids, duplicate card numbers, more than one done column, unknown keys, an `assigneeId` or `blockedBy` entry that names nothing on the board, a card blocked by itself or by the same card twice, and a cycle of blockers are errors; so is a link that is not an `http(s)` URL or that a card lists twice. The element renders the reason instead of a wrong board.

## Layout

Columns are fixed-width lanes side by side, in the page's normal flow; cards take the height their text needs and the board takes whatever height its columns need. A board wider than the panel scrolls sideways on its own, independently of the page; maximize it (or widen the window) to see more columns at once without scrolling.

A column's `color` tints its heading, so statuses read at a glance; the colors come from the theme palette. Without a `color` the heading stays plain.

## Tags

The tag filter hides cards only. Every column stays, so the board keeps its shape and counts still show the whole column.

## Card keys

Every card has a number, unique on the board, and shows it as its key `TASK-3` beside the title — the short name to use in a review comment, a hand-off message or the brief. Authored `number`s are kept as they are; a card without one takes the next number after the highest on the board, in board order (column order, then card order), so authored data that leaves them out still gets stable keys. A card added on the page continues the numbering.

Right-click a card for its copy items, above the review comment the board already offers:

| Item                     | Copies                  |
| ------------------------ | ----------------------- |
| `Copy ID` / `IDをコピー` | `TASK-3`                |
| `Copy ID and title`      | `TASK-3 カードタイトル` |

## Selection and moves

| Action                                        | Result                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------- |
| Click a column heading                        | The column is selected                                                                |
| Click a card, or `Enter` / `Space`            | The card is selected, and its [detail](#card-detail) opens                            |
| `Cmd`/`Ctrl` with a click, `Enter` or `Space` | The card joins the [picked cards](#bulk-actions), or leaves them                      |
| `Shift` with a click, `Enter` or `Space`      | The cards from the last one picked to this one are picked, in board order             |
| `Escape` on a card while cards are picked     | The cards are no longer picked                                                        |
| Drag a card and drop it in a column           | The card moves before the card under the pointer, or to the end; a marker shows where |

A moved card is selected and drawn with a blue left border. Dropping a card where it already is records nothing. The detail's status buttons move it too, to the end of that column.

## Card detail

Clicking a card (or `Enter` / `Space` on it) opens the side panel on its **Detail**, with everything the card holds ([dpk-panel-section](../components/panel-section.md#selected-elements-detail)). Selecting another card shows that card's detail; `Escape` in the panel puts the keyboard back on the card, and the panel's × closes it. The panel belongs to the page (or the view the board is in); a board with neither has no detail.

| Field        | Edit                                                                                                                              | Recorded as                               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Title        | Click the title and type; `Enter` commits, `Escape` cancels                                                                       | `SET_CARD_TITLE`                          |
| Status       | Press the column it belongs in                                                                                                    | `MOVE_CARD`                               |
| Assignee     | Pick a member's chip, or "なし" / "No one" to clear it; **メンバーを管理** / **Manage members** opens the settings on the members | `SET_CARD_ASSIGNEE`                       |
| Dependencies | Add a blocker or a dependent with its search field; the `×` takes one off                                                         | `ADD_CARD_BLOCKER`, `REMOVE_CARD_BLOCKER` |
| Tags         | `×` on a tag removes it; type a tag and press `Enter` to add one                                                                  | `REMOVE_CARD_TAG`, `ADD_CARD_TAG`         |
| Description  | Markdown, edited in place (see `docs/components/inline-edit.md`)                                                                  | `SET_CARD_DESCRIPTION`                    |
| Links        | The `×` removes one; the form adds one from a URL and an optional label                                                           | `REMOVE_CARD_LINK`, `ADD_CARD_LINK`       |

Every edit is an element action like a move or an add, recorded in the enclosing view's (or page's) draft and replayed over the authored JSON. A detail edit that no view or board records is reported in the detail, like the add input's error.

## Members

The people a card may be assigned to are defined in the page's settings, in a **メンバー** / **Members** section the board adds next to the kit's own: add, rename, change the color (the swatch row), move up or down, and delete, with each member's card count and share bar. The page's settings show it wherever the board sits: as a page's content in `<dpk-app>`, or placed inside a view such as `<dpk-view-plain>`; `openSettings('members')` opens it on that section.

Deleting a member unassigns that member's cards. The section records its edits as the board's element actions (`ADD_MEMBER`, `SET_MEMBER_NAME`, `SET_MEMBER_TONE`, `REORDER_MEMBER`, `DELETE_MEMBER`), so they are undoable and reach the brief like every other change.

A card names its member in `assigneeId`; a legacy `assignee` string still loads (see [Data](#data)) and, when it names no member, shows on the card and in the detail as the free text it is until the reader picks a member.

## Dependencies

A card's `blockedBy` lists the cards that must be finished first. The card detail shows both ends of the graph: **依存先（先に終える）** / **Waits on** lists what the card waits for, **依存元（これを待つ）** / **Holds up** lists the cards waiting on it. Either side is edited from the same panel: adding a dependent is the same edge as adding the blocker on the other card.

Each side has a combobox — **依存先を検索して追加…** / **検索して追加…** — that narrows the cards it may take by key, title or column; the arrow keys (`Ctrl+N` / `Ctrl+P` too) move through the choices and `Enter` or a click adds one. A card cannot wait on itself, on a card it already waits on, or on one that already waits on it: such choices are not offered, and an action that would close a cycle is stale.

A card is finished when it sits in the column marked `done`. While an unfinished blocker remains, the card face shows a quiet dashed chip reading **待ち 1** / **waits on 1**, whose tooltip names the blockers; a card in a done column finishes what waits on it.

## Bulk actions

Pick two or more cards (`Cmd`/`Ctrl` or `Shift`, see [Selection and moves](#selection-and-moves)) and the [selection bar](../components/selection-bar.md) appears at the bottom of the board with the number of picked cards, **Move** / **移動**, **Tags** / **タグ** and a clear button. Picking cards does not open the side panel; an open panel shows the detail of the card picked last. A plain click on a card drops the picked cards and opens that card's detail, as before. Only cards on show count: a card the tag filter hides is left out. The clear button or `Escape` drops the picked cards.

| Control                | Result                                                                                                                                                      | Recorded as                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| A column under Move    | Moves the picked cards that are elsewhere to the end of that column, in board order; a column already holding all of them is disabled                       | `MOVE_CARD` per card               |
| A tag under Tags       | Puts the tag on every picked card, or takes it off when all of them have it; the tag reads `n/m` and is half-checked when only some do; the menu stays open | `ADD_CARD_TAG` / `REMOVE_CARD_TAG` |
| The text field in Tags | Type a tag and press `Enter` to put it on every picked card                                                                                                 | `ADD_CARD_TAG` per card            |

Each choice records one action per card that changes, together as one batch: on a page one undo takes the whole choice back. Inside a view the actions go in one by one, so undo takes them back one at a time.

## Links

A card carries related links — an esa page, a Slack thread, a PR:

```json
{
  "id": "order-api",
  "title": "注文 API",
  "links": [{ "url": "https://github.com/acme/web/pull/12", "label": "PR #12" }]
}
```

Only `http(s)` URLs are accepted, and a card cannot list the same URL twice. The card shows up to three as chips (the service's mark and the label, or a short label derived from the URL — `lib/link-label`), then `+n`; clicking a chip opens the link without opening the card's detail. The detail lists every link with its `×` and the add form.

## Adding cards

**+ Card** at the bottom of each column opens an input. Type a title and press `Enter` to add a card at the end of the column; `Escape` cancels. The new card is drawn with a dashed border and selected. Its id is derived from the title and kept unique on the board, and it takes the next card number, so its key reads `TASK-<n>` like any other card's.

Moves and added cards are not written into the JSON child. They are recorded as element actions in the enclosing view's draft — or the page's, when the board is its content — next to its actions and comments, and appear in that draft's review. The board replays these actions over the authored data, so they survive a reload and reach the agent in the brief. Outside a view or a page, or without a board `id`, there is nothing to record into: the board stays as it is and shows an error (the add input keeps its text).

| Action                 | Target                                  | Payload                                                      | Result                                                                                                                    |
| ---------------------- | --------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `ADD_CARD`             | `element:<board-id>/column/<column-id>` | `{ "id": string, "title": string, "number"?: number }`       | Appends a card `{ id, title, number }` to the end of the column's `cards`                                                 |
| `MOVE_CARD`            | `element:<board-id>/card/<card-id>`     | `{ "column": string, "before": string \| null }`             | Moves the card into `column`, before the card `before`, or to its end                                                     |
| `SET_CARD_TITLE`       | `element:<board-id>/card/<card-id>`     | `{ "title": string }`                                        | Replaces the card's title (trimmed, non-empty)                                                                            |
| `SET_CARD_DESCRIPTION` | `element:<board-id>/card/<card-id>`     | `{ "description": string }`                                  | Replaces the description; an empty value clears it (`null`)                                                               |
| `SET_CARD_ASSIGNEE`    | `element:<board-id>/card/<card-id>`     | `{ "memberId": string \| null }` or `{ "assignee": string }` | Assigns the card to the member (`null` clears it); the legacy free-text payload replaces `assignee` and clears the member |
| `ADD_CARD_BLOCKER`     | `element:<board-id>/card/<card-id>`     | `{ "blockerId": string }`                                    | Appends the blocker (not itself, not already there, and not one that would close a cycle)                                 |
| `REMOVE_CARD_BLOCKER`  | `element:<board-id>/card/<card-id>`     | `{ "blockerId": string }`                                    | Removes the blocker, which must be on the card                                                                            |
| `ADD_MEMBER`           | `element:<board-id>/members`            | `{ "id": string, "name": string, "tone": string }`           | Appends a member; the id must be free across the board                                                                    |
| `SET_MEMBER_NAME`      | `element:<board-id>/member/<member-id>` | `{ "name": string }`                                         | Replaces the member's name (trimmed, non-empty)                                                                           |
| `SET_MEMBER_TONE`      | `element:<board-id>/member/<member-id>` | `{ "tone": string }`                                         | Replaces the member's color                                                                                               |
| `DELETE_MEMBER`        | `element:<board-id>/member/<member-id>` | `{}`                                                         | Removes the member and unassigns their cards                                                                              |
| `REORDER_MEMBER`       | `element:<board-id>/member/<member-id>` | `{ "after": string \| null }`                                | Places the member after `after`, or first for `null`; the id must not move relative to itself                             |
| `ADD_CARD_TAG`         | `element:<board-id>/card/<card-id>`     | `{ "tag": string }`                                          | Appends a tag (trimmed, non-empty, not already on the card)                                                               |
| `REMOVE_CARD_TAG`      | `element:<board-id>/card/<card-id>`     | `{ "tag": string }`                                          | Removes the tag, which must be on the card                                                                                |
| `ADD_CARD_LINK`        | `element:<board-id>/card/<card-id>`     | `{ "url": string, "label"?: string }`                        | Appends `{ url, label }` (`label` null without one); the `http(s)` URL must not already be on the card                    |
| `REMOVE_CARD_LINK`     | `element:<board-id>/card/<card-id>`     | `{ "url": string }`                                          | Removes the link with that URL, which must be on the card                                                                 |

`ADD_CARD` is stale when the column no longer exists (`target-missing`), or when the title is empty, the id is already in use, or its `number` is already taken (`constraint-violated`). Without a `number` the card takes the next one on the board, as the board itself allocates it. `MOVE_CARD` is stale when the card no longer exists (`target-missing`), or when the destination column is missing, `before` is not in it, or `before` is the card itself (`constraint-violated`). Every card edit is stale when the card no longer exists (`target-missing`), or when its payload cannot apply (`constraint-violated`: an empty title or tag, a tag or link that is not on the card, a link that is already there, a URL that is not `http(s)`, a member or blocker that is not on the board, or a dependency that would close a cycle). A member edit is stale when the member no longer exists (`target-missing`), or when its payload cannot apply (`constraint-violated`). Actions replay in order, so a later action sees the board the earlier ones left.

To apply them to the JSON child, in draft order:

- `ADD_CARD`: append `{ "id": <id>, "number": <number>, "title": <title> }` to the target column's `cards`.
- `MOVE_CARD`: remove the card from its column's `cards` and insert it into `column`'s `cards` before the card `before`, or at the end when `before` is `null`. Keep the card's other fields.
- `SET_CARD_TITLE` / `SET_CARD_DESCRIPTION`: replace that field; write `null` for a cleared description (or drop the key).
- `SET_CARD_ASSIGNEE`: write `assigneeId` from `memberId` (drop both keys when `null`); with the legacy `assignee` payload write `assignee` and drop `assigneeId`.
- `ADD_CARD_BLOCKER` / `REMOVE_CARD_BLOCKER`: append the blocker to `blockedBy`, or drop it (write no `blockedBy` when none is left).
- `ADD_MEMBER` / `SET_MEMBER_NAME` / `SET_MEMBER_TONE` / `REORDER_MEMBER` / `DELETE_MEMBER`: apply to the board's `members` array; deletion also drops the `assigneeId` of that member's cards.
- `ADD_CARD_TAG` / `REMOVE_CARD_TAG`: append the tag, or drop it from `tags`.
- `ADD_CARD_LINK` / `REMOVE_CARD_LINK`: append `{ "url", "label" }` (drop `label` when null), or drop the link with that URL from `links`.
