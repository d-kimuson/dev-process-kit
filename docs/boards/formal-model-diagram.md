# dpk-board-formal-model-diagram

A formal model read three ways, from one JSON — with an optional **derived diff** between two model snapshots (`before` / `after`), just like `dpk-board-er-diagram`: the Bounded Contexts and the models (state variables) they own, the invariants over them, and the actions that read and write them (**Model**); the state machines drawn as transition diagrams (**State diagram**); and whatever the author puts there (**Code**, a slot the board leaves to the author). A segmented control at the right end of the control row switches between the panes and stays at the same place in all three.

The Model pane is the port of a hand-built "Quint model" page: one column of model cards per BC on a pan/zoom canvas, the cross-model invariants in a band under them, and the actions in a drawer docked on the right. Hovering an action previews what it touches; clicking it locks that view. The source of truth stays the formal text the author slots into **Code**; the other two panes are the reader's view of it, and can only show what the JSON declares.

It is a board: it carries a meaning model of its own and its own comment targets, it can be a page's content or sit inside a view, and its State-diagram pane draws another board (`dpk-board-state-diagram`, by tag). The Model pane is a canvas, so pan/zoom and `--diagram-height` (default `640px`) apply there; the State-diagram and Code panes read as documents in the panel. The shared contract (data paths, `id` / `heading`, tags, comments, sizing): `docs/boards/index.md`.

```html
<dpk-page name="lending" label="Lending model">
  <dpk-board-formal-model-diagram id="lending" heading="Lending">
    <script type="application/json">
      {
        "module": "lending",
        "source": "models/lending.qnt",
        "bcs": [{ "id": "collection", "label": "Books and members" }],
        "types": [{ "name": "BookStatus", "variants": ["Available", "OnLoan"] }],
        "models": [
          {
            "id": "books",
            "bc": "collection",
            "label": "Book",
            "signature": "BookId -> Book",
            "fields": [
              { "name": "id", "type": "BookId", "key": true },
              { "name": "status", "type": "BookStatus" }
            ]
          }
        ],
        "invariants": [
          {
            "id": "one-status",
            "scope": "local",
            "model": "books",
            "title": "A book has one status",
            "refs": ["books.status"]
          }
        ],
        "actions": [
          {
            "id": "lend",
            "params": "bookId: BookId",
            "summary": "Lend a book",
            "guards": [
              { "key": "available", "field": "books", "at": "books.status", "label": "The book is available" }
            ],
            "writes": [{ "key": "onLoan", "field": "books", "at": "books.status", "label": "Mark it on loan" }]
          }
        ],
        "machines": [
          {
            "id": "bookStatus",
            "name": "Book status",
            "model": "books",
            "states": [
              { "id": "available", "name": "Available", "kind": "initial" },
              { "id": "onLoan", "name": "On loan" }
            ],
            "transitions": [{ "id": "lend", "from": "available", "to": "onLoan", "title": "Lend" }]
          }
        ]
      }
    </script>
    <dpk-code slot="code" language="quint" filename="lending.qnt">
      <script type="text/plain">
        module lending {
          var books: BookId -> Book
        }
      </script>
    </dpk-code>
  </dpk-board-formal-model-diagram>
</dpk-page>
```

`heading` names the board (the page switcher and the review list use it, and it groups the comment targets); without it the name is the first pane's (`Model` / `モデル`). The board draws the name nowhere: its one row is controls only, and it shows no count summary.

## Panes

| Pane              | Shows                                                                                                                        | Present when       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| **Model**         | One framed column per BC with its model cards, local invariants on their card, the cross-model band, and the Actions drawer. | always             |
| **State diagram** | One `dpk-board-state-diagram` per machine, with its model, initial and terminal states, and the models no machine draws.     | `machines` is set  |
| **Code**          | Whatever the author slotted in: a source, a diff, a group of files.                                                          | its slot is filled |

A pane with nothing to show is not offered, and the segmented control is not drawn while only one remains. The Code pane follows its slot: it appears when an element with `slot="code"` is among the board's children and goes away when the last one leaves. The pick is the reader's view state: not recorded in the draft and not written to the URL. The `pane` attribute picks the pane to open on (`model` by default). All three panes stay in the DOM (the others are `hidden`), so a comment's anchor and the nested diagram survive a switch.

### Model

- **Control row.** The tag chips on the left (one `BC:<id>` chip per BC, then the labels), with the AND / OR select; the search on the right, then the pane switch. A `BC:` chip zooms the canvas to that BC's frame and fades the others; a label chip fades the cards and hides the action rows without it. The search fades what does not match.
- **Cards.** A card's head is the aggregate's type name (`Book`, from `signature`), its `label` and its signature. Its rows are the fields with `KEY` / `REF` tags; a declared sum type (`types`) unfolds under its field, and a model split into `variants` shows each variant's fields. Clicking a card or a field locks an ERD view: the referenced and referencing models stay, the rest fade.
- **Actions drawer.** One row per action: its signature, kind and summary, and one `R` / `W` / `R·W` chip per model it touches. Hovering a row previews; clicking locks it, marks the fields each guard reads and each write changes, fades the untouched cards and highlights the invariants a write can break. The ⓘ button opens the action's detail (its reads, its writes, and the models it leaves unchanged). The drawer's left edge resizes it (drag, arrow keys, double-click to reset); **引数 / Params** in its head shows or hides the parameters, remembered per browser, and the × button next to it closes the drawer.
- **Floating controls.** **Actions** opens or closes the Actions drawer; **BC枠 / BC frames** hides or shows the BC frames; **Quint式 / Quint** shows the expressions (`invariant.expr`, step `expr`); **選択解除 / Clear selection** appears while something is locked. `Escape` clears the lock too.

### State diagram

Each machine renders through `dpk-board-state-diagram` with `chrome="none"`. Its states and transitions are that nested board's comment targets (`element:<board-id>__<machine-id>/node|edge/…`); selecting one shows its detail in the page's side panel, as any state diagram does. The pane also lists the models no machine derives a state from.

### Code

The pane is a slot, and the board draws nothing into it: put one or more children with `slot="code"` beside the JSON child and they become the Code pane, stacked vertically in DOM order. What to put there is the author's choice — for example, a `dpk-code` for the current source followed by a `dpk-diff` for a revision under review — and so is what each element means for the review.

A source file, in [`dpk-code`](../components/code.md):

```html
<dpk-code slot="code" language="quint" filename="lending.qnt">
  <script type="text/plain">
    module lending {
      var books: BookId -> Book
    }
  </script>
</dpk-code>
```

A revision, in `dpk-diff` (`docs/components/diff.md`): its lines take comments and a suggestion each, and both reach the enclosing template's draft.

```html
<dpk-diff id="lending-revision" slot="code" heading="貸出規則の改訂">
  <script type="text/x-diff">
    diff --git a/lending.qnt b/lending.qnt
    --- a/lending.qnt
    +++ b/lending.qnt
    @@ -1,2 +1,2 @@
    -pure val MAX_LOANS = 3
    +pure val MAX_LOANS = 5
     pure val TERM_DAYS = 14
  </script>
</dpk-diff>
```

`boards.js` (and `index.js`) already registers `dpk-code` and `dpk-diff`; load the defining entry for any other custom element you slot in. The whole pane stays one comment target.

If the board is a page's content, its slotted elements are still reported to the page from this board — their comment targets, their line comments and their suggested changes — because the page reads only the board's snapshot. Inside a view, the view's own scan finds them.

## Data

The JSON child, or the `data` property with the parsed shape (`parseFormalModel` is exported from `boards.js`). It is validated strictly: an unknown key, a duplicate id or an anchor that does not resolve renders the reason instead of the board.

Either pass a single model snapshot directly, or wrap two snapshots in `{ "before"?, "after" }` to show the diff between them:

```json
{
  "before": {
    "module": "lending",
    "bcs": [{ "id": "collection", "label": "Books and members" }],
    "models": [
      {
        "id": "books",
        "bc": "collection",
        "signature": "BookId -> Book",
        "fields": [{ "name": "status", "type": "str" }]
      }
    ]
  },
  "after": {
    "module": "lending",
    "bcs": [{ "id": "collection", "label": "Books and members" }],
    "models": [
      {
        "id": "books",
        "bc": "collection",
        "signature": "BookId -> Book",
        "fields": [
          { "name": "status", "type": "BookStatus" },
          { "name": "isbn", "type": "str" }
        ]
      }
    ]
  }
}
```

`before` is optional; without it (or with a plain snapshot), nothing is marked as changed. Each snapshot is validated on its own, so an anchor removed in `after` still validates in `before`. The diff is derived, never authored — BCs, models, fields, invariants, actions (including their guards and writes) and machines are matched by `id` / `name` / `key` and marked `+` added (green), `−` removed (red, dashed border and struck through) or `~` changed (amber, showing the previous value struck through next to the new one). Supplementary field `desc` is never diffed. When any diff is present, the Model pane's legend adds `+`, `−` and `~` beside `R`, `W` and `R·W`.

The keys are the ones a hand-built model page already writes (`bcs`, `models`, `invariants`, `actions` with `guards` / `writes` and `at` anchors), so such a page's constants become this JSON by renaming, not by restructuring. An **anchor** is a model id (`books`) or a model field (`books.status`).

| Field        | Required | Meaning                                                                                                                         |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `module`     | yes      | The module's name.                                                                                                              |
| `source`     | no       | The source file, shown on State diagram.                                                                                        |
| `bcs`        | yes      | `[{ id, label? }]`: the Bounded Contexts, one column each, in order.                                                            |
| `tags`       | no       | The label chips' order; labels used but not listed follow.                                                                      |
| `types`      | no       | `[{ name, variants }]`: sum types and enums, unfolded under the fields that hold them. A variant reads `Tag` or `Tag(payload)`. |
| `constants`  | no       | `[{ name, type?, value }]`: the module's constants.                                                                             |
| `models`     | yes      | The models (state variables), at least one.                                                                                     |
| `invariants` | no       | The invariants.                                                                                                                 |
| `actions`    | no       | The actions, in reading order.                                                                                                  |
| `machines`   | no       | The state machines the State-diagram pane draws.                                                                                |

### Model

| Field       | Required | Meaning                                                                   |
| ----------- | -------- | ------------------------------------------------------------------------- |
| `id`        | yes      | The state variable, unique among models.                                  |
| `bc`        | yes      | The `bcs[].id` that owns it.                                              |
| `label`     | no       | How it reads in words; defaults to `id`.                                  |
| `signature` | yes      | Its type, e.g. `BookId -> Book`.                                          |
| `fields`    | no       | `[{ name, type, key?, ref?, variants?, desc? }]`.                         |
| `variants`  | no       | `[{ name, fields? }]`: a model split into variants, each with its fields. |
| `tags`      | no       | The label chips.                                                          |

A field's `ref` is an anchor and must resolve; `key` marks the identity field.

### Action

| Field     | Required | Meaning                                                                                         |
| --------- | -------- | ----------------------------------------------------------------------------------------------- |
| `id`      | yes      | Unique among actions.                                                                           |
| `name`    | no       | The name shown; defaults to `id`.                                                               |
| `kind`    | no       | A chip next to the name, e.g. `init` or `command` (default `command`).                          |
| `params`  | no       | The parameter list, e.g. `bookId: BookId, memberId: MemberId`.                                  |
| `summary` | no       | One line on what it does.                                                                       |
| `guards`  | no       | The reads: `[{ key, field, at?, label, expr? }]`. `field` is the model; `at` the anchor marked. |
| `writes`  | no       | The writes, same shape.                                                                         |
| `tags`    | no       | The label chips.                                                                                |

A guard and a write on the same anchor read as `R·W`. Keys are unique within their action.

### Invariant

| Field    | Required | Meaning                                                                |
| -------- | -------- | ---------------------------------------------------------------------- |
| `id`     | yes      | Unique among invariants.                                               |
| `title`  | yes      | What it says, in words.                                                |
| `scope`  | no       | `local` (default, drawn on its model's card) or `cross` (the band).    |
| `model`  | local    | The model a `local` invariant sits on.                                 |
| `refs`   | no       | The anchors it is about; an action whose write hits one highlights it. |
| `status` | no       | e.g. `verified`, `bounded`, `planned` (default `planned`).             |
| `bound`  | no       | For `bounded`, what was checked.                                       |
| `expr`   | no       | The Quint expression, shown by **Quint式**.                            |
| `tags`   | no       | The label chips.                                                       |

### Machine

| Field         | Required | Meaning                                                                 |
| ------------- | -------- | ----------------------------------------------------------------------- |
| `id`          | yes      | Unique among machines; names the nested board's provider.               |
| `name`        | yes      | The machine's title on the pane.                                        |
| `model`       | yes      | The model it derives a state from; must resolve.                        |
| `derive`      | no       | The derivation, e.g. `books.get(bookId).status`.                        |
| `states`      | yes      | `[{ id, name, code?, kind?, description?, questions? }]`, at least one. |
| `transitions` | no       | `[{ id, from, to, title, kind?, tags?, guard?, effect?, questions? }]`. |

`states` and `transitions` are the shape `docs/boards/state-diagram.md` documents.

## Comments

With an `id`, every part is a comment target: right-click it and choose "Review comment". The kinds, all `element:<id>/<kind>/…`:

| Target          | What it is                                          |
| --------------- | --------------------------------------------------- |
| `bc/<b>`        | A BC (its frame label).                             |
| `model/<m>`     | A model card.                                       |
| `field/<m>/<f>` | One field row.                                      |
| `invariant/<i>` | One invariant, local or cross.                      |
| `action/<a>`    | One action row.                                     |
| `guard/<a>/<k>` | One read of an action, in its detail.               |
| `write/<a>/<k>` | One write of an action, in its detail.              |
| `machine/<m>`   | One state machine's section.                        |
| `code`          | The whole Code pane (while it has something in it). |

A machine's states and transitions are the nested board's own targets (`element:<id>__<m>/node/…`, `…/edge/…`). As a page's content the board folds the nested targets into its own snapshot and forwards a nested submission into its own draft, so a state comment saves either way. Following a comment on a target in another pane opens that pane, then scrolls to the target and highlights it ([Show](../changes.md)); the pane pick is still the reader's view state.

## Attributes and properties

| Attribute | Meaning                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `id`      | Enables comments; keep it stable across revisions. The nested boards' ids are built from it.                                          |
| `heading` | The board's name (default: `Model` / `モデル`).                                                                                       |
| `pane`    | Which pane opens first: `model` (default), `states` or `code`. `code` takes effect only while the Code pane has something slotted in. |
| `chrome`  | `full` \| `none`: the figure only (`docs/boards/index.md`, Figure only). The pane switch stays.                                       |

| Property         | Type                              | Meaning                                           |
| ---------------- | --------------------------------- | ------------------------------------------------- |
| `data`           | parsed model (`attribute: false`) | Replaces the JSON child when set.                 |
| `dataError`      | `string \| null`                  | Validation error from the JSON child (read-only). |
| `commentTargets` | `{ value, label }[]`              | Every part above (read-only).                     |
| `selection`      | `{ kind: 'action', id } \| null`  | The locked action.                                |

## Writing the model for people

- **The Code is the truth.** The Model and State-diagram panes are a view of the source you slot in; keep them in step.
- **One BC per column.** Put each model under the BC that owns it; a rule across BCs is a `cross` invariant.
- **Anchor each step where it lands.** `at: "books.status"` marks the field; without it the whole model is marked.
- **One guard or write per fact**, so a reviewer can comment on exactly one.
- **Say the invariant's status honestly.** `verified` is proved; `bounded` carries its `bound`; `planned` is not attempted yet.
