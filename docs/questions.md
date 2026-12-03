# Questions (grill)

Read this page when asking open decisions from the reader on any view or board (`data-dpk-grill`), moving answered rounds into `history`, or marking page content with question badges.

Any view can ask the reader questions — decisions you still need from them — alongside its usual content. Put them in a script of their own, another child of the content element, **after** its [base data](index.md#base-data) (base data first, always):

```html
<dpk-app storage-key="checkout-usm">
  <script type="application/json">
    { "title": "Checkout" }
  </script>
  <dpk-page name="scope" label="Scope">
    <dpk-view-usm>
      <script type="application/json">
        { "activities": [] }
      </script>
      <script type="application/json" data-dpk-grill>
        {
          "questions": [
            {
              "id": "reservation-table",
              "ref": "Q1",
              "title": "在庫予約テーブルは本当に必要？",
              "description": "在庫数を直接減らす案と比べて、予約を第一級の概念にするかを決めます。",
              "note": "予約が残ったまま消えると、在庫が永久に引当たままになる。",
              "options": [
                { "id": "own-table", "label": "専用テーブルで予約を持ち、有効期限と解放を明示的に管理する" },
                { "id": "counter", "label": "在庫テーブルに確保数のカラムを足し、予約は持たない" }
              ]
            }
          ]
        }
      </script>
    </dpk-view-usm>
  </dpk-page>
</dpk-app>
```

Leave the block out until there is a question to ask. A malformed block renders an error banner; the base data keeps working regardless.

On an [app with pages](page.md#questions), each page keeps its questions in a block of its own, and the app asks them all in one panel. On [`dpk-view-task-board`](views/task-board.md#questions-never-stop-the-work), use the view's own `questions[]` for work-in-progress blockers and assumption approvals, and use `data-dpk-grill` when you need multiple-choice options, `history` rounds, `Q` badges on items, or questions shared across pages.

| Field         | Required | Meaning                                          |
| ------------- | -------- | ------------------------------------------------ |
| `questions[]` | yes      | The current round's questions, in reading order. |
| `history[]`   | no       | Earlier rounds, oldest first (see below).        |

Per question:

| Field         | Required | Meaning                                                               |
| ------------- | -------- | --------------------------------------------------------------------- |
| `id`          | yes      | Stable key. It is what an answer or a comment targets (`grill:<id>`). |
| `ref`         | no       | Display label (`Q1`). Defaults to the 1-based position.               |
| `title`       | yes      | The question.                                                         |
| `description` | no       | Why it matters; shown when the question is open.                      |
| `note`        | no       | One-line provocation shown with the description.                      |
| `options`     | no       | `[{ id, label }]`, rendered as `(a)`, `(b)`, … choices.               |
| `freeText`    | no       | `false` renders a select-only question (default `true`).              |

Duplicate question ids and duplicate option ids are errors. Answers to the current questions never appear in the base JSON — they are what the reader produced.

## Earlier rounds (`history`)

When you revise the page with the next round of questions, move the answered round into `history` instead of dropping it, so the reader can look back at what was already decided:

```json
{
  "questions": [{ "id": "refund-failure", "title": "返金が失敗し続けたらどうする？", "options": [] }],
  "history": [
    {
      "label": "v1",
      "questions": [
        {
          "id": "reservation-table",
          "title": "在庫予約テーブルは本当に必要？",
          "options": [],
          "answer": { "kind": "option", "optionId": "own-table" }
        }
      ]
    }
  ]
}
```

`label` names the round in the round select (defaults to `v1`, `v2`, … by position), and each question carries the same fields as above plus `answer` (the recorded `option` / `free` payload, copied from the reader's `answer` action; omit when left unanswered). An earlier round is read-only — nothing can answer or comment on it, and it is not part of the hand-off — and its question ids may repeat ids of other rounds (ids are unique within a round). An `answer` naming an unknown option is an error.

## Marking what a question is about

Mark page content a question is about with `data-grill-questions="Q1 Q4"` (space-separated refs), either in your own light DOM markup or, inside a board's data, on a node, field or message that supports it (see `docs/boards/index.md`, `docs/boards/kanban.md`, `docs/boards/mind-map.md`, `docs/components/table.md`), or on a card a view or board renders from its base data: give the card `questions` (`"Q1 Q4"`) as its own page lists (usm, task-board, delegation-poker; event-storming, example-mapping, whiteboard). The shell lays a badge for each reference over the main column — just right of your own markup, level with its first line; on the corner of a board node (following its pan and zoom) or of a view's card. A reference no question matches is ignored, and pressing a badge opens that question.

## The questions toggle

A question-mark toggle appears in the floating menu after **Review comments** and **Activity log**, but only while the page has questions; its badge reads `answered / total`. It opens the side panel on its **Questions** section instead of the comments; `notes="questions"` on the content element opens the panel there on load (alongside `"on"` / `"comments"`, and `"changes"` for the activity log). With `history`, the section is a round select — current questions first, then earlier rounds newest first, each read-only.

## Answers

An answer is a core-owned draft action, `answer`, targeting `grill:<id>`:

```json
{
  "type": "answer",
  "target": { "type": "grill", "id": "reservation-table" },
  "payload": { "kind": "option", "optionId": "own-table" }
}
```

The payload is `{ kind: 'option', optionId }`, `{ kind: 'free', text }` or `{ kind: 'clear' }`. One answer per question: answering again replaces the previous answer, and `clear` returns it to unanswered. An answer naming a question or option that is gone in the next version is **stale**, exactly like any other draft action. Questions are also comment targets, so a reviewer can leave a note on one without answering it. Answers are exported in the brief with the hand-off, alongside the other requested changes.

On the next round, move the questions the reader answered into `history` together with their `answer`, and put the new round in `questions`.
