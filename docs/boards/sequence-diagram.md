# dpk-board-sequence-diagram

Participants on a rail, messages as numbered rows, and `alt` / `opt` / `loop` / `par` fragments that fold individually.

Shared contract (data paths, tags, comments, sizing, the board's name — `heading`, `subject`): `docs/boards/index.md`. Unlike the other diagrams it has no pan or zoom: its rows stay where the layout puts them and the canvas scrolls (see [Interaction](#interaction)).

```html
<dpk-board-sequence-diagram heading="注文と決済">
  <script type="application/json">
    {
      "participants": [
        { "id": "browser", "name": "ブラウザ", "role": "購入者" },
        { "id": "orders", "name": "Order API", "role": "注文の整合性" },
        { "id": "payment", "name": "Payment", "kind": "external" }
      ],
      "items": [
        { "kind": "message", "id": "create", "from": "browser", "to": "orders", "title": "POST /orders" },
        {
          "kind": "fragment",
          "id": "result",
          "operator": "alt",
          "title": "決済結果",
          "branches": [
            {
              "label": "支払完了",
              "items": [
                {
                  "kind": "message",
                  "id": "ok",
                  "from": "orders",
                  "to": "payment",
                  "title": "succeeded",
                  "style": "response"
                }
              ]
            },
            {
              "label": "カード拒否",
              "items": [
                {
                  "kind": "message",
                  "id": "ng",
                  "from": "payment",
                  "to": "orders",
                  "title": "payment_failed",
                  "style": "response"
                }
              ]
            }
          ]
        }
      ]
    }
  </script>
</dpk-board-sequence-diagram>
```

`heading` names the board (the page switcher and the review list use it, and it groups the board's comment targets), so name it after what it shows — the model, aggregate or flow; without it the name is the diagram's kind (`Sequence` / `シーケンス図`). The board draws the name nowhere: its one row is controls only. `subject`, when given, names its comment groups instead of `heading`.

## Data

`participants[]`:

| Field         | Required | Meaning                                                                                                                                                           |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | yes      | Stable id; messages reference it.                                                                                                                                 |
| `name`        | yes      | Name on the rail.                                                                                                                                                 |
| `role`        | no       | Second line (`購入者`, `決済プロバイダ`).                                                                                                                         |
| `symbol`      | no       | Short glyph in the avatar tile (`UI`, `DB`); defaults to the first two characters.                                                                                |
| `kind`        | no       | `internal` (default) \| `external` (dashed tile, amber).                                                                                                          |
| `description` | no       | Shown as the participant tooltip.                                                                                                                                 |
| `questions`   | no       | Refs of the page's questions (grill) the participant is about, space-separated (`"Q1 Q4"`); each gets a Q badge on the rail (`docs/index.md`, Questions (grill)). |

`items[]` is an ordered list of two node kinds, and its order **is** the order of the diagram:

```text
{ kind: 'message',  id, from, to, title, style?, tone?, tags?, guard?, detail? }
{ kind: 'fragment', id, operator, title, collapsed?, branches: [{ label, items: [...] }] }
```

| Field         | Required       | Meaning                                                                                                                                                              |
| ------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `from` / `to` | yes            | Participant ids; `from === to` draws a self-message.                                                                                                                 |
| `style`       | no             | `request` (default) \| `response` (dashed) \| `async` (open arrow head). A line takes its sender's colour.                                                           |
| `tone`        | no             | `accent` \| `blue` \| `green` \| `amber` \| `violet` \| `danger`: marks the message as a point of the discussion. Once any message has a tone, the others step back. |
| `tags`        | no             | Filtered by the tag row; a fragment whose messages all disappear goes with them.                                                                                     |
| `guard`       | no             | The condition, shown as the row tooltip.                                                                                                                             |
| `detail`      | no             | What the message guarantees, shown in the row tooltip labelled by `style` (`Process / guarantee`, `Response / guarantee`, `Async / guarantee`).                      |
| `questions`   | no             | Refs of the page's questions (grill) the message is about, space-separated (`"Q1 Q4"`); each gets a Q badge on the row (`docs/index.md`, Questions (grill)).         |
| `operator`    | yes (fragment) | `alt` \| `opt` \| `loop` \| `par`.                                                                                                                                   |
| `collapsed`   | no             | `true` starts the fragment folded, showing its branch labels on one line.                                                                                            |

Message numbers follow declaration order, not the filter, so `Q`-style references stay valid while you narrow the view.

## Interaction

The diagram reads as a document figure rather than a canvas. It draws at 100%, where its own layout puts it, and the canvas around it scrolls — sideways only as far as the diagram's left and right edges, and downwards like any scroll box — instead of being dragged, pinched or zoomed. No zoom control is offered, nothing drifts off the diagram's place, and the participant rail keeps its cards under the lifelines as the canvas scrolls sideways. A page's Check Mode "Show" scrolls a message into view, and `resetView()` goes back to the diagram's own start.

With `chrome="none"` (`docs/boards/index.md`, Figure only) the diagram is a static figure fitted in full at its natural height: no scrolling either, and the participant rail stays above it, following that fit.

- **Fold** a fragment from its header (`▾` / `▸`). Folding is per fragment; there is no "collapse all".
- A selected participant highlights every message it sends or receives.
- A selected message, and the messages of a selected participant, animate their flow dots; reduced motion leaves them still.
- **Read down** a long diagram by scrolling the canvas; a row is as tall as its title needs.
