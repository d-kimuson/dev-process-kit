# dpk-board-formal-model-diagram

A formal model read three ways, from one JSON: the state variables, the actions that guard and change them, and the invariants that must hold (**Model**); the state machines drawn as transition diagrams (**State diagram**); and the source itself (**Code**). A segmented control switches between the panes.

It is the extracted, reusable form of a hand-built "Quint model" page: the same density — cards of variables with their fields, the actions beside them, the Quint expressions hidden until asked for — with the parts a model review does not need dropped. The source of truth stays the formal text in **Code**; the other two panes are the reader's view of it, and can only show what the JSON declares.

It is a board, not a diagram and not a component: it carries a meaning model of its own (variables, actions, invariants, machines) and its own comment targets, it can be a page's content or sit inside a view, and its State-diagram pane draws another board. It uses no canvas — it reads as a document in the page's flow — so pan/zoom, `resetView()` and `--diagram-height` do not apply. The shared contract (data paths, `id` / `heading` / `subject`, tags, comments, sizing): `docs/boards/index.md`.

```html
<dpk-page name="lending" label="Lending model">
  <dpk-board-formal-model-diagram id="lending" heading="Lending">
    <script type="application/json">
      {
        "module": { "name": "lending", "source": "models/lending.qnt" },
        "groups": [{ "id": "collection", "label": "Collection" }],
        "variables": [
          {
            "id": "books",
            "group": "collection",
            "label": "Books",
            "signature": "BookId -> Book",
            "fields": [
              { "name": "id", "type": "BookId", "key": true },
              { "name": "status", "type": "BookStatus", "variants": ["available", "onLoan"] }
            ]
          }
        ],
        "actions": [
          {
            "id": "lend",
            "params": "bookId: BookId",
            "summary": "Lend a book",
            "guards": [{ "key": "available", "target": "books.status", "label": "The book is available" }],
            "effects": [{ "key": "set", "target": "books.status", "label": "Mark it on loan" }]
          }
        ],
        "invariants": [
          { "id": "limit", "title": "A member holds at most MAX_LOANS", "scope": "local", "refs": ["books.status"] }
        ],
        "machines": [
          {
            "id": "bookStatus",
            "name": "Book status",
            "variable": "books",
            "states": [
              { "id": "available", "name": "Available", "kind": "initial" },
              { "id": "onLoan", "name": "On loan" }
            ],
            "transitions": [{ "id": "lend", "from": "available", "to": "onLoan", "title": "Lend" }]
          }
        ],
        "code": { "filename": "lending.qnt", "language": "quint", "text": "module lending { … }" }
      }
    </script>
  </dpk-board-formal-model-diagram>
</dpk-page>
```

`heading` names the board (the page switcher and the review list use it, and it groups the comment targets); without it the name is the first pane's (`Model` / `モデル`). The board draws the name nowhere — its one row is controls only.

## Panes

| Pane              | Shows                                                                                                                                                        | Present when      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| **Model**         | Variables as cards (fields with type, `KEY` / `REF` tags), local invariants under their variable, cross-model invariants apart, and the actions beside them. | always            |
| **State diagram** | One `dpk-board-state-diagram` per machine, with its variable, initial and terminal states, and the variables no machine draws.                               | `machines` is set |
| **Code**          | The source, in `dpk-code` with its language's highlighting.                                                                                                  | `code` is set     |

Model is always offered, so the element always has one pane. A pane with nothing to show is not offered, and the segmented control is not drawn while only one remains.

This switch is the reader's view state: it is not recorded in the draft and not written to the URL. The `pane` attribute picks the pane to open on (`model` by default); the reader's pick wins after that. All three panes stay in the DOM (the others are `hidden`), so a comment's anchor and the nested diagram survive a switch.

### Model

The Quint expressions (`invariant.expr`, `guard.expr`, `effect.expr`) are hidden by default — they are for the reader who wants the formal form, not everyone. The toolbar's **Show Quint expressions** toggle reveals them; **Show action parameters** (on by default) shows each action's `params`. Both are reader state, never recorded.

Selecting an action (its name is a button; `Enter` / `Space` too) marks, on every field it reads (`R`), writes (`W`) or both (`RW`), the direction, and dims the variables it does not touch. A legend above the cards, always shown, says what `R` / `W` / `RW` mean. Selecting it again, or `Escape`, clears the selection. The tag filter hides variables, actions and invariants that do not carry the chips.

### State diagram

Each machine renders through `dpk-board-state-diagram` with `chrome="none"`, so the figure sits in the flow with no frame of its own. Its states and transitions are that nested board's comment targets (`element:<board-id>__<machine-id>/node|edge/…`); selecting one shows its detail in the page's side panel, as any state diagram does. The pane also lists the variables no machine derives a state from, so every variable is reachable there too.

### Code

The source is `code.text`, shown in `dpk-code` with `language` (`quint` by default) and `filename`. The whole pane is one comment target; line comments are not in this version.

## Data

The JSON child, or the `data` property with the parsed shape (`parseFormalModel` is exported from `boards.js`). It is validated strictly: an unknown key, a duplicate id, an unresolvable reference or a local invariant spanning two variables renders the reason instead of the board.

| Field        | Required | Meaning                                                                                          |
| ------------ | -------- | ------------------------------------------------------------------------------------------------ |
| `module`     | yes      | `{ name, source? }` — the module's name and, optionally, the source file shown on State diagram. |
| `groups`     | no       | `[{ id, label }]` — headings the variables are read under, in order.                             |
| `variables`  | yes      | The state variables (at least one).                                                              |
| `actions`    | no       | The actions, in reading order.                                                                   |
| `invariants` | no       | The invariants.                                                                                  |
| `machines`   | no       | The state machines the State-diagram pane draws.                                                 |
| `code`       | no       | `{ text, filename?, language? }` — the source for the Code pane.                                 |

### Variable

| Field       | Required | Meaning                                                  |
| ----------- | -------- | -------------------------------------------------------- |
| `id`        | yes      | Stable id, unique among variables.                       |
| `group`     | no       | A `groups[].id` the variable is read under.              |
| `label`     | no       | How the variable reads in words; defaults to `id`.       |
| `signature` | yes      | Its type, e.g. `BookId -> Book`, shown on the card.      |
| `fields`    | no       | `[{ name, type, key?, ref?, variants?, description? }]`. |
| `tags`      | no       | The tag filter values.                                   |

A field's `ref` is `var` or `var.field`, and must resolve. `key` marks the identity field (`KEY`); `variants` lists a sum type's tags; `description` is the row's tooltip.

### Action

| Field     | Required | Meaning                                                                                         |
| --------- | -------- | ----------------------------------------------------------------------------------------------- |
| `id`      | yes      | Stable id, unique among actions.                                                                |
| `kind`    | no       | `init` or `step` (default `step`).                                                              |
| `params`  | no       | The parameter list, e.g. `bookId: BookId, memberId: MemberId`.                                  |
| `summary` | no       | One line on what it does.                                                                       |
| `guards`  | no       | The reads: `[{ key, target, label, expr? }]`. `target` is a `var` or `var.field` that resolves. |
| `effects` | no       | The writes, same shape.                                                                         |
| `tags`    | no       | The tag filter values.                                                                          |

A guard and an effect on the same target read as `RW`. Keys are unique within their action.

### Invariant

| Field    | Required | Meaning                                                                            |
| -------- | -------- | ---------------------------------------------------------------------------------- |
| `id`     | yes      | Stable id, unique among invariants.                                                |
| `title`  | yes      | What it says, in words.                                                            |
| `scope`  | no       | `local` (default) or `cross`. A `local` invariant's `refs` must name one variable. |
| `refs`   | yes      | The `var` / `var.field` references it is about; each must resolve.                 |
| `status` | no       | `verified`, `bounded` or `planned` (default `planned`), shown as a chip.           |
| `bound`  | no       | For `bounded`, what was checked — e.g. `12 steps × 10,000 samples`.                |
| `expr`   | no       | The Quint expression, shown by the expressions toggle.                             |
| `tags`   | no       | The tag filter values.                                                             |

A `local` invariant is drawn under its variable's card; a `cross` one in the band below the cards. A `local` one whose `refs` cross two variables is an error — a cross-model rule belongs in `scope: "cross"`.

### Machine

| Field         | Required | Meaning                                                                 |
| ------------- | -------- | ----------------------------------------------------------------------- |
| `id`          | yes      | Stable id, unique among machines; names the nested board's provider.    |
| `name`        | yes      | The machine's title on the pane.                                        |
| `variable`    | yes      | The variable it derives a state from; must resolve.                     |
| `derive`      | no       | The derivation, e.g. `books.get(bookId).status`.                        |
| `states`      | yes      | `[{ id, name, code?, kind?, description?, questions? }]`, at least one. |
| `transitions` | no       | `[{ id, from, to, title, kind?, tags?, guard?, effect?, questions? }]`. |

`states` and `transitions` are the shape `docs/boards/state-diagram.md` documents, and the pane draws them with that board. Unknown endpoints and duplicate ids are errors.

## Comments

With an `id`, every part is a comment target: right-click it and choose "Review comment". The kinds, all `element:<id>/<kind>/…`:

| Target           | What it is                                                           |
| ---------------- | -------------------------------------------------------------------- |
| `group/<g>`      | A group's heading.                                                   |
| `var/<v>`        | A variable (its anchor rides on the card and on the stateless list). |
| `field/<v>/<f>`  | One field of a variable.                                             |
| `invariant/<i>`  | One invariant, local or cross.                                       |
| `action/<a>`     | One action.                                                          |
| `guard/<a>/<k>`  | One guard of an action.                                              |
| `effect/<a>/<k>` | One effect of an action.                                             |
| `machine/<m>`    | One state machine's section.                                         |
| `code`           | The whole Code pane.                                                 |

A machine's states and transitions are the nested board's own targets (`element:<id>__<m>/node/…`, `…/edge/…`), so the two providers never name the same ref; comment on them where they are drawn. As a page's content the page reads only this board's snapshot, so the board folds the nested targets into it and forwards a nested submission into its own draft — a state comment saves either way, embedded in a view or standing as the page.

Every target's anchor is in the DOM whichever pane is showing, so a saved comment never goes stale by a switch. But moving the view to a target in a hidden pane is not supported in this version (the core reveal gives up on a target it cannot show, as it does for `dpk-tabs`); the review rail still lists the comment, and switching to its pane shows it.

## Attributes and properties

| Attribute | Meaning                                                                                      |
| --------- | -------------------------------------------------------------------------------------------- |
| `id`      | Enables comments; keep it stable across revisions. The nested boards' ids are built from it. |
| `heading` | Toolbar title (default: `Model` / `モデル`).                                                 |
| `subject` | Toolbar subtitle.                                                                            |
| `pane`    | Which pane opens first: `model` (default), `states` or `code`.                               |
| `chrome`  | `full` \| `none` — the figure only (`docs/boards/index.md`, Figure only).                    |

| Property         | Type                              | Meaning                                           |
| ---------------- | --------------------------------- | ------------------------------------------------- |
| `data`           | parsed model (`attribute: false`) | Replaces the JSON child when set.                 |
| `dataError`      | `string \| null`                  | Validation error from the JSON child (read-only). |
| `commentTargets` | `{ value, label }[]`              | Every part above (read-only).                     |

## Writing the model for people

- **The Code is the truth.** The Model and State-diagram panes are a view of it; keep them in step, or the reader trusts the wrong one.
- **Name actions by what a reader calls them**, and give a `summary` — the pane shows it under the name. `params` carries the formal signature.
- **One guard or effect per fact**, so a reviewer can comment on exactly one.
- **Say the invariant's status honestly.** `verified` is proved; `bounded` carries its `bound`; `planned` is not attempted yet.
- **Keep a `local` invariant about one variable.** A rule that spans variables is `cross`.
- **Give a machine only the states a reader needs**, with `kind: "initial"` / `"terminal"` where they apply, so the diagram opens and closes cleanly.
