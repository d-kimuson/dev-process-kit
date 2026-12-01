# dpk-board-kanban

Columns of cards, read left to right, with cards in priority order top to bottom. Reviewers move cards between and within columns and add new ones; each change is recorded as a draft action for the agent to fold into the JSON.

A board, not a diagram: it sits in the page's normal flow at its natural height, not over a pan/zoom canvas. It shares most of the diagrams' public contract (data paths, tags, comments, element actions, the board's name — `heading`, `subject`): `docs/boards/index.md`, except the canvas-only parts — there is no `resetView()`, no pan/zoom, and no `--diagram-height` sizing. Embedded, maximize still works, lifting the board to fill the viewport as for any diagram; as a page's content it already fills the page.

```html
<dpk-board-kanban id="checkout-board" heading="注文フロー刷新">
  <script type="application/json">
    {
      "columns": [
        {
          "id": "todo",
          "label": "ToDo",
          "color": "gray",
          "cards": [
            { "id": "login", "number": 1, "title": "ログイン画面", "tags": ["UI"], "assignee": "kimura" },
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

`heading` names the board (the page switcher and the review list use it, and it groups the board's comment targets), so name it after what it shows — the model, aggregate or flow; without it the name is the diagram's kind (`Kanban` / `カンバン`). The board draws the name nowhere: its one row is controls only. `subject`, when given, names its comment groups instead of `heading`.

## Data

`columns` is the board, in reading order (left to right).

| Column field  | Required | Meaning                                                                                        |
| ------------- | -------- | ---------------------------------------------------------------------------------------------- |
| `id`          | yes      | Stable id, unique on the board. It is the comment target (`element:<board-id>/column/<id>`).   |
| `label`       | yes      | Column heading.                                                                                |
| `description` | no       | Shown under the heading and as its tooltip.                                                    |
| `color`       | no       | Heading color: `gray` \| `blue` \| `green` \| `amber` \| `violet` \| `red`. Cards keep theirs. |
| `limit`       | no       | WIP limit, an integer ≥ 1. The count reads `n / limit`, and a column over it is highlighted.   |
| `cards`       | no       | Cards, in priority order (top to bottom).                                                      |

| Card field    | Required | Meaning                                                                                                                             |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | yes      | Stable id, unique across the whole board. It is the comment target (`element:<board-id>/card/<id>`).                                |
| `number`      | no       | The card's number, unique on the board: the card shows it as its key `TASK-<number>`.                                               |
| `title`       | yes      | Text on the card.                                                                                                                   |
| `description` | no       | Shown on the card (up to three lines) and in full as the tooltip.                                                                   |
| `tags`        | no       | Tag filter values, shown on the card.                                                                                               |
| `assignee`    | no       | Shown at the card's bottom right.                                                                                                   |
| `links`       | no       | `[{ "url", "label"? }]`. An `http(s)` URL, unique on the card; the card shows the first few as chips and the detail lists them all. |
| `questions`   | no       | Question references for the page's questions (`docs/index.md`, Questions (grill)).                                                  |

Duplicate column or card ids, duplicate card numbers and unknown keys are errors, and so is a link that is not an `http(s)` URL or that a card lists twice; the element renders the reason instead of a wrong board.

## Layout

Columns are fixed-width lanes side by side, in the page's normal flow; cards take the height their text needs and the board takes whatever height its columns need. A board wider than the panel scrolls sideways on its own, independently of the page; maximize it (or widen the window) to see more columns at once without scrolling.

A column's `color` tints its heading, so statuses read at a glance; the colors come from the theme palette. Without a `color` the heading stays plain.

## Tags

The tag filter hides cards only. Every column stays, so the board keeps its shape and counts still show the whole column; the toolbar reads `shown / total Card` while a filter is active.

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

| Field       | Edit                                                                    | Recorded as                         |
| ----------- | ----------------------------------------------------------------------- | ----------------------------------- |
| Title       | Click the title and type; `Enter` commits, `Escape` cancels             | `SET_CARD_TITLE`                    |
| Status      | Press the column it belongs in                                          | `MOVE_CARD`                         |
| Assignee    | Click the value and type; empty clears it                               | `SET_CARD_ASSIGNEE`                 |
| Tags        | `×` on a tag removes it; type a tag and press `Enter` to add one        | `REMOVE_CARD_TAG`, `ADD_CARD_TAG`   |
| Description | Markdown, edited in place (see `docs/components/inline-edit.md`)        | `SET_CARD_DESCRIPTION`              |
| Links       | The `×` removes one; the form adds one from a URL and an optional label | `REMOVE_CARD_LINK`, `ADD_CARD_LINK` |

Every edit is an element action like a move or an add, recorded in the enclosing view's (or page's) draft and replayed over the authored JSON. A detail edit that no template records is reported in the detail, like the add input's error.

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

| Action                 | Target                                  | Payload                                                | Result                                                                                                 |
| ---------------------- | --------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `ADD_CARD`             | `element:<board-id>/column/<column-id>` | `{ "id": string, "title": string, "number"?: number }` | Appends a card `{ id, title, number }` to the end of the column's `cards`                              |
| `MOVE_CARD`            | `element:<board-id>/card/<card-id>`     | `{ "column": string, "before": string \| null }`       | Moves the card into `column`, before the card `before`, or to its end                                  |
| `SET_CARD_TITLE`       | `element:<board-id>/card/<card-id>`     | `{ "title": string }`                                  | Replaces the card's title (trimmed, non-empty)                                                         |
| `SET_CARD_DESCRIPTION` | `element:<board-id>/card/<card-id>`     | `{ "description": string }`                            | Replaces the description; an empty value clears it (`null`)                                            |
| `SET_CARD_ASSIGNEE`    | `element:<board-id>/card/<card-id>`     | `{ "assignee": string }`                               | Replaces the assignee (trimmed); an empty value clears it (`null`)                                     |
| `ADD_CARD_TAG`         | `element:<board-id>/card/<card-id>`     | `{ "tag": string }`                                    | Appends a tag (trimmed, non-empty, not already on the card)                                            |
| `REMOVE_CARD_TAG`      | `element:<board-id>/card/<card-id>`     | `{ "tag": string }`                                    | Removes the tag, which must be on the card                                                             |
| `ADD_CARD_LINK`        | `element:<board-id>/card/<card-id>`     | `{ "url": string, "label"?: string }`                  | Appends `{ url, label }` (`label` null without one); the `http(s)` URL must not already be on the card |
| `REMOVE_CARD_LINK`     | `element:<board-id>/card/<card-id>`     | `{ "url": string }`                                    | Removes the link with that URL, which must be on the card                                              |

`ADD_CARD` is stale when the column no longer exists (`target-missing`), or when the title is empty, the id is already in use, or its `number` is already taken (`constraint-violated`). Without a `number` the card takes the next one on the board, as the board itself allocates it. `MOVE_CARD` is stale when the card no longer exists (`target-missing`), or when the destination column is missing, `before` is not in it, or `before` is the card itself (`constraint-violated`). Every card edit is stale when the card no longer exists (`target-missing`), or when its payload cannot apply (`constraint-violated`: an empty title or tag, a tag or link that is not on the card, a link that is already there, or a URL that is not `http(s)`). Actions replay in order, so a later action sees the board the earlier ones left.

To apply them to the JSON child, in draft order:

- `ADD_CARD`: append `{ "id": <id>, "number": <number>, "title": <title> }` to the target column's `cards`.
- `MOVE_CARD`: remove the card from its column's `cards` and insert it into `column`'s `cards` before the card `before`, or at the end when `before` is `null`. Keep the card's other fields.
- `SET_CARD_TITLE` / `SET_CARD_DESCRIPTION` / `SET_CARD_ASSIGNEE`: replace that field; write `null` for a cleared description or assignee (or drop the key).
- `ADD_CARD_TAG` / `REMOVE_CARD_TAG`: append the tag, or drop it from `tags`.
- `ADD_CARD_LINK` / `REMOVE_CARD_LINK`: append `{ "url", "label" }` (drop `label` when null), or drop the link with that URL from `links`.
