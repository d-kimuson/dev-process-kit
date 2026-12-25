# dpk-board-matrix

Named rows × named columns, with sparse cells that carry a value, a mark or text, and optional items placed in cells. One board covers the matrices a review usually needs: a confusion matrix, a risk matrix, an access control matrix, a stakeholder power–interest grid and a kill chain / ATT&CK coverage map. Reviewers change a cell's mark, move items between cells and add items; each change is recorded as a draft action for the agent to fold into the JSON.

A board, not a diagram: it is a real `<table>` in the page's normal flow at its natural height, not a pan/zoom canvas. It shares most of the diagrams' public contract (data paths, tags, comments, element actions, the board's name — `heading`): `docs/boards/index.md`, except the canvas-only parts — there is no `resetView()`, no pan/zoom, and no `--diagram-height` sizing. A matrix wider or taller than the board scrolls inside it, and the column heads and row heads stay in view while it does.

Use [`dpk-matrix`](../components/matrix.md) instead for a freeform grid of hand-written cells, and [`dpk-table`](../components/table.md) for records with typed columns.

## Patterns

### Confusion matrix

Big counts in each cell, the correct diagonal tinted, the costly cell highlighted, and the metrics beside the table.

```html
<dpk-board-matrix id="fraud-detector" heading="不正注文検知モデルの評価">
  <script type="application/json">
    {
      "rowAxis": { "label": "実際" },
      "columnAxis": { "label": "予測" },
      "rows": [
        { "id": "fraud", "label": "不正" },
        { "id": "normal", "label": "通常" }
      ],
      "columns": [
        { "id": "fraud", "label": "不正" },
        { "id": "normal", "label": "通常" }
      ],
      "cells": [
        { "row": "fraud", "column": "fraud", "value": 86, "title": "TP", "tone": "green" },
        {
          "row": "fraud",
          "column": "normal",
          "value": 14,
          "title": "FN",
          "text": "見逃し",
          "tone": "danger",
          "emphasis": true
        },
        { "row": "normal", "column": "fraud", "value": 31, "title": "FP", "text": "誤検知" },
        { "row": "normal", "column": "normal", "value": 1869, "title": "TN", "tone": "green" }
      ],
      "aside": {
        "heading": "指標",
        "items": [
          { "id": "recall", "label": "再現率", "value": "86.0%", "detail": "TP / (TP + FN)", "tone": "danger" },
          { "id": "precision", "label": "適合率", "value": "73.5%", "detail": "TP / (TP + FP)" }
        ]
      },
      "note": "評価データ 2,000 件"
    }
  </script>
</dpk-board-matrix>
```

### Risk matrix

Numeric levels on both axes, cells tinted by the score band their product reaches, risks as items in cells, and the high scorers listed beside the table.

```json
{
  "rowAxis": { "label": "発生確率", "low": "まれ", "high": "ほぼ確実" },
  "columnAxis": { "label": "影響度", "low": "軽微", "high": "重大" },
  "rows": [
    { "id": "p3", "label": "3", "value": 3, "description": "高い" },
    { "id": "p2", "label": "2", "value": 2 },
    { "id": "p1", "label": "1", "value": 1, "description": "まれ" }
  ],
  "columns": [
    { "id": "i1", "label": "1", "value": 1 },
    { "id": "i2", "label": "2", "value": 2 },
    { "id": "i3", "label": "3", "value": 3 }
  ],
  "score": {
    "rule": "product",
    "bands": [
      { "min": 1, "tone": "green", "label": "低" },
      { "min": 3, "tone": "amber", "label": "中" },
      { "min": 6, "tone": "danger", "label": "高" }
    ]
  },
  "items": [
    { "id": "r1", "code": "R1", "label": "決済代行の障害", "row": "p2", "column": "i3", "tags": ["外部"] },
    { "id": "r2", "code": "R2", "label": "移行時のデータ欠落", "row": "p1", "column": "i3" }
  ],
  "aside": { "heading": "先に手を打つ (スコア 6 以上)", "minScore": 6 },
  "note": "スコア = 発生確率 × 影響度"
}
```

### Access control matrix

Operations grouped by resource as rows, roles as columns, and a mark in each cell from the board's scale. A cell without a mark reads as the scale's "none".

```json
{
  "groups": [
    { "id": "tasks", "label": "タスク・プロジェクト" },
    { "id": "billing", "label": "請求" }
  ],
  "rows": [
    { "id": "tasks-read", "label": "閲覧", "group": "tasks" },
    { "id": "tasks-write", "label": "編集", "group": "tasks" },
    { "id": "billing-confirm", "label": "確定", "group": "billing" }
  ],
  "columns": [
    { "id": "member", "label": "一般メンバー" },
    { "id": "manager", "label": "組織管理者" },
    { "id": "vendor", "label": "外部サポート" }
  ],
  "marks": [
    { "id": "allow", "label": "許可", "glyph": "dot", "tone": "green" },
    { "id": "own", "label": "担当分のみ", "glyph": "ring", "tone": "blue" },
    { "id": "review", "label": "要確認", "glyph": "question", "tone": "amber" }
  ],
  "cells": [
    { "row": "tasks-read", "column": "member", "mark": "own" },
    { "row": "tasks-read", "column": "manager", "mark": "allow" },
    {
      "row": "tasks-read",
      "column": "vendor",
      "mark": "review",
      "emphasis": true,
      "text": "本番データの閲覧は不要では"
    },
    { "row": "billing-confirm", "column": "manager", "mark": "allow" }
  ]
}
```

### Stakeholder power–interest grid

A 2 × 2 grid whose items sit at a position inside their cell (`at`), so their relative power and interest read at a glance.

```json
{
  "rowAxis": { "label": "影響力", "low": "低", "high": "高" },
  "columnAxis": { "label": "関心", "low": "低", "high": "高" },
  "rows": [
    { "id": "high", "label": "影響力 高" },
    { "id": "low", "label": "影響力 低" }
  ],
  "columns": [
    { "id": "low", "label": "関心 低", "description": "満足を保つ" },
    { "id": "high", "label": "関心 高", "description": "密に連携する" }
  ],
  "items": [
    {
      "id": "director",
      "label": "事業部門長",
      "row": "high",
      "column": "high",
      "at": { "x": 0.7, "y": 0.2 },
      "emphasis": true
    },
    { "id": "finance", "label": "経理", "row": "high", "column": "low", "at": { "x": 0.4, "y": 0.6 } },
    { "id": "support", "label": "カスタマーサポート", "row": "low", "column": "high", "at": { "x": 0.6, "y": 0.4 } }
  ]
}
```

### Kill chain / ATT&CK coverage

Attack stages as chevron column heads (`"columnHeads": "stages"`), assets or controls as rows, and the cells where a defense is missing marked as gaps. With many stages the matrix scrolls sideways while the row heads and the stage heads stay in view.

```json
{
  "columnHeads": "stages",
  "rows": [
    { "id": "portal", "label": "顧客ポータル" },
    { "id": "device", "label": "社用端末" }
  ],
  "columns": [
    { "id": "recon", "label": "偵察" },
    { "id": "initial", "label": "初期アクセス" },
    { "id": "credential", "label": "認証情報の窃取" },
    { "id": "exfil", "label": "持ち出し" }
  ],
  "cells": [
    { "row": "portal", "column": "initial", "text": "WAF / レート制限" },
    { "row": "portal", "column": "credential", "status": "gap", "text": "MFA なし" },
    { "row": "device", "column": "exfil", "status": "gap", "text": "USB 制御なし", "emphasis": true }
  ]
}
```

## Data

`rows` and `columns` are required; everything else is optional. Rows read top to bottom and columns left to right in the order they are listed, so a risk matrix lists its most likely row first.

| Field         | Meaning                                                                                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rowAxis`     | `{ "label", "low"?, "high"? }`. Heads the row heads. `low` / `high` name the ends; the row axis reads from `high` (top) to `low` (bottom).                                          |
| `columnAxis`  | `{ "label", "low"?, "high"? }`. A caption row above the column heads; it reads from `low` (left) to `high` (right).                                                                 |
| `columnHeads` | `"plain"` (default) or `"stages"`: chevron heads that read as a left-to-right sequence.                                                                                             |
| `groups`      | `[{ "id", "label", "description"? }]`. A full-width header row above the rows of each group.                                                                                        |
| `rows`        | `[{ "id", "label", "value"?, "description"?, "group"?, "tags"?, "questions"? }]`. `value` is the row's level for `score`; `tags` drive the tag filter.                              |
| `columns`     | `[{ "id", "label", "value"?, "description"?, "questions"? }]`.                                                                                                                      |
| `marks`       | `[{ "id", "label", "glyph", "tone"?, "description"? }]`: the scale a cell's `mark` comes from, shown in the legend.                                                                 |
| `score`       | `{ "rule": "product", "bands": [{ "min", "tone", "label"? }] }`. A cell's score is its row value × its column value; it takes the tint of the highest band whose `min` it reaches.  |
| `cells`       | Sparse: the cells that carry something (below).                                                                                                                                     |
| `items`       | Things placed in one cell each (below).                                                                                                                                             |
| `aside`       | A list beside the table: `{ "heading", "items": [{ "id", "label", "value"?, "detail"?, "tone"? }] }`, or `{ "heading", "minScore" }` to list the items whose cell scores that much. |
| `note`        | One line under the table: a total, a formula.                                                                                                                                       |

| Cell field  | Meaning                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------- |
| `row`       | Row id.                                                                                   |
| `column`    | Column id.                                                                                |
| `value`     | A number or a string, shown large (a count). Numbers are shown with thousands separators. |
| `title`     | A short label above the value (`TP`).                                                     |
| `text`      | A line of text in the cell.                                                               |
| `mark`      | A `marks[].id`.                                                                           |
| `tone`      | Tints the cell, over the score band.                                                      |
| `emphasis`  | `true` draws a ring around the cell: the cell to look at first.                           |
| `status`    | `"gap"`: something should be here and is not. The cell is drawn with a dashed ring.       |
| `questions` | Question references for the page's questions (`docs/questions.md`).                       |

| Item field    | Meaning                                                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | Stable id, unique among the items.                                                                                               |
| `label`       | Text on the item.                                                                                                                |
| `code`        | A short key shown before the label (`R3`).                                                                                       |
| `row`         | Row id.                                                                                                                          |
| `column`      | Column id.                                                                                                                       |
| `at`          | `{ "x", "y" }`, each 0–1, from the cell's top-left corner. Without `at` items line up as chips in the cell, in the order listed. |
| `tone`        | The item's color.                                                                                                                |
| `emphasis`    | `true` draws a ring around the item.                                                                                             |
| `description` | Shown in the item's tooltip and detail.                                                                                          |
| `tags`        | Tag filter values.                                                                                                               |
| `questions`   | Question references.                                                                                                             |

Glyphs: `dot` | `ring` | `double-ring` | `question` | `check` | `cross` | `dash`. Tones: `neutral` | `accent` | `blue` | `green` | `amber` | `violet` | `danger`; they come from the theme palette and follow light and dark.

The JSON is parsed strictly, and the element renders the reason, with its path, instead of a wrong matrix. Errors are: unknown keys; duplicate ids among the rows, the columns, the groups, the marks or the items; a row or column id with `:`; a row without a group when `groups` are given, a group that is not defined, or the rows of a group that are not next to each other; a `score` while a row or column has no numeric `value`, or bands not in ascending order of `min`; a cell or item that names an unknown row, column or mark; a second cell for the same row and column; items of which some have `at` and some do not; and an `aside` with `minScore` but no `score`.

## Legend

The legend under the table lists the marks with their glyphs (and "なし" / "None" for a cell without one), the score bands with the range of scores each covers, and the ring for `emphasis` and the dashed ring for gaps, only when the board uses them.

## Selection and detail

Clicking a row head, a column head, a cell or an item selects it and opens the side panel on its **Detail** ([dpk-panel-section](../components/panel-section.md#selected-elements-detail)): the row and column with their descriptions, the value, the mark, the score and its band, and the items of a cell; the cell, the score, the tags and the questions of an item. The panel belongs to the page (or the view the board is in); a board with neither has no detail.

The tag filter dims the rows and the items without the tag; every row and column stays, so the matrix keeps its shape.

## Keyboard

The table is one tab stop (the APG grid pattern): the selected element, or the first cell.

| Key                         | Result                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Arrow keys                  | Move between the heads and the cells                                                                        |
| `Home` / `End`              | The first or last element of the row                                                                        |
| `Ctrl` + `Home` / `End`     | The first or last cell of the matrix                                                                        |
| `Enter` / `Space` on a head | Select it and open its detail                                                                               |
| `Enter` / `Space` on a cell | Select it and open its detail; then, on a board with `marks`, open the mark menu, or move to its first item |
| Arrow keys in the mark menu | Move between the marks; `Enter` picks one, `Escape` closes the menu                                         |
| Arrow keys on an item       | Move to the next or previous item of the cell; `Enter` opens its detail, `Escape` returns to the cell       |

## Review actions

| Action                                                                  | Recorded as |
| ----------------------------------------------------------------------- | ----------- |
| Pick a mark in the cell's menu, or in the cell's detail                 | `SET_MARK`  |
| Drag an item to another cell, or inside a cell with `at`                | `MOVE_ITEM` |
| Pick a row and a column under "移動先" / "Move to" in the item's detail | `MOVE_ITEM` |
| Type a name in the cell's detail and press `Enter` (boards with items)  | `ADD_ITEM`  |

A cell whose mark changed is drawn with a blue ring and says "レビューで変更" / "Changed in review" in its detail; a moved or added item is drawn in blue. Counts and text are not editable: the agent computes them.

These changes are not written into the JSON child. They are recorded as element actions in the enclosing view's draft — or the page's, when the board is its content — next to its comments, and appear in that draft's review. The board replays them over the authored data, so they survive a reload and reach the agent in the brief. Outside a view or a page, or without a board `id`, there is nothing to record into: the board stays as it is and the detail says so.

| Action      | Target                                     | Payload                                                    | Result                                                                                                                                  |
| ----------- | ------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `SET_MARK`  | `element:<board-id>/cell/<row>%3A<column>` | `{ "mark": string \| null }`                               | Sets the cell's `mark` (`null` clears it), adding the cell to `cells` when it is not there                                              |
| `MOVE_ITEM` | `element:<board-id>/item/<item-id>`        | `{ "row": string, "column": string, "at"?: { "x", "y" } }` | Moves the item to the cell; without `at` it goes to the end of the cell's items, with `at` (boards whose items have `at`) it sits there |
| `ADD_ITEM`  | `element:<board-id>/cell/<row>%3A<column>` | `{ "id": string, "label": string }`                        | Appends an item to `items` in the cell, with `at` `{ "x": 0.5, "y": 0.5 }` on a board whose items have `at`                             |

`SET_MARK` and `ADD_ITEM` are stale when the row or the column no longer exists (`target-missing`), or when the mark is not in `marks`, the board has no `marks`, or the id is already in use (`constraint-violated`). `MOVE_ITEM` is stale when the item no longer exists (`target-missing`), or when the row or column is unknown, or `at` is given on a board whose items have none (`constraint-violated`). Actions replay in order, so a later action sees the matrix the earlier ones left.

## Comments

With a stable board `id`, right-click a row head, a column head, a cell or an item and choose "Review comment" (レビューコメント) to open the shared composer beside it. The targets are:

| Target | Ref                                        |
| ------ | ------------------------------------------ |
| Row    | `element:<board-id>/row/<row-id>`          |
| Column | `element:<board-id>/column/<column-id>`    |
| Cell   | `element:<board-id>/cell/<row>%3A<column>` |
| Item   | `element:<board-id>/item/<item-id>`        |

Every cell is a target, with or without an authored cell. Rows, columns, cells and items with `questions` link to the page's questions.
