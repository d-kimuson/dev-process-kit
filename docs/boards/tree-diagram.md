# dpk-board-tree-diagram

One root and its children, drawn as a top-down or left-to-right tree: a UI component tree (who renders whom, with the props passed down), or a sitemap (sections, pages and how deep each one sits). Selecting a node lights its path to the root and everything beneath it; a node with children folds down to a count; nodes deeper than an allowed depth are flagged.

For a small static tree inside prose, with no folding, review targets or actions, `dpk-diagram` (`docs/components/diagram.md`) is the lighter choice.

Shared contract (data paths, tags, pan/zoom, comments, element actions, sizing, the board's name — `heading`): `docs/boards/index.md`.

```html
<dpk-board-tree-diagram id="checkout-components" heading="Checkout のコンポーネント">
  <script type="application/json">
    {
      "direction": "down",
      "kinds": [
        { "id": "page", "label": "ページ", "tone": "blue", "emphasis": true },
        { "id": "ui", "label": "共有 UI", "tone": "violet" }
      ],
      "linkKinds": [{ "id": "event", "label": "イベント", "line": "dashed", "tone": "amber" }],
      "root": {
        "id": "checkout",
        "label": "CheckoutPage",
        "kind": "page",
        "detail": "/checkout",
        "children": [
          { "id": "cart", "label": "CartSummary", "edgeLabel": "cart" },
          {
            "id": "payment",
            "label": "PaymentForm",
            "edgeLabel": "amount",
            "children": [{ "id": "submit", "label": "SubmitButton", "kind": "ui", "edgeLabel": "disabled" }]
          }
        ]
      },
      "links": [{ "id": "submit-event", "from": "submit", "to": "checkout", "kind": "event", "label": "onSubmit" }]
    }
  </script>
</dpk-board-tree-diagram>
```

`heading` names the board (the page switcher and the review list use it, and it groups the board's comment targets); without it the name is the diagram's kind (`Tree diagram` / `ツリー図`). The board draws the name nowhere.

## Patterns

| Pattern           | Settings                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| UI component tree | `direction: "down"`; `detail` for the tag, route or state; `edgeLabel` for the props passed down; `links` for events flowing up |
| Sitemap           | `direction: "right"`; `levels` names each depth (site, section, page…); `maxDepth` flags pages too deep; `links` for duplicates |

## Data

| Field       | Required | Meaning                                                                                                                                                                   |
| ----------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `root`      | yes      | One node (shape below).                                                                                                                                                   |
| `direction` | no       | `down` (default): children below their parent. `right`: children to the right.                                                                                            |
| `levels`    | no       | Names of the depths, root first. Each named depth is drawn as a labelled band behind its nodes.                                                                           |
| `maxDepth`  | no       | Deepest allowed depth (the root is 0). Deeper nodes get a "too deep" chip and ring, and a legend entry.                                                                   |
| `kinds`     | no       | `{ id, label, tone?, emphasis? }`. `tone`: `neutral` (default), `accent`, `blue`, `green`, `amber`, `violet`, `danger`. `emphasis` bolds the label. Listed in the legend. |
| `linkKinds` | no       | `{ id, label, line?, tone? }`. `line`: `solid`, `dashed` (default), `dotted`. Listed in the legend.                                                                       |
| `links`     | no       | Lines across the tree (shape below).                                                                                                                                      |

Every node has the same shape:

| Field         | Required | Meaning                                                                                         |
| ------------- | -------- | ----------------------------------------------------------------------------------------------- |
| `id`          | yes      | Stable id, unique across the tree and the links. Comment target `element:<board-id>/node/<id>`. |
| `label`       | yes      | Text on the node.                                                                               |
| `kind`        | no       | One of `kinds`; colors the node.                                                                |
| `detail`      | no       | Second line in monospace: a tag, a path, the state it owns.                                     |
| `description` | no       | Shown in the details panel.                                                                     |
| `edgeLabel`   | no       | Text on the line from the parent (a prop, a route segment). Ignored on the root.                |
| `tags`        | no       | Tag filter values.                                                                              |
| `collapsed`   | no       | `true` opens the node folded.                                                                   |
| `children`    | no       | Child nodes, in reading order.                                                                  |
| `questions`   | no       | Question references for the page's questions (`docs/questions.md`).                             |

A link:

| Field         | Required | Meaning                                                   |
| ------------- | -------- | --------------------------------------------------------- |
| `id`          | yes      | Stable id. Comment target `element:<board-id>/link/<id>`. |
| `from` / `to` | yes      | Node ids.                                                 |
| `kind`        | no       | One of `linkKinds`; sets the line style and color.        |
| `label`       | no       | Chip on the line.                                         |
| `end`         | no       | `arrow` (default) or `none`.                              |
| `description` | no       | Shown in the details panel.                               |
| `tags`        | no       | Tag filter values.                                        |
| `questions`   | no       | Question references.                                      |

Duplicate ids (a link id equal to a node id included), unknown kinds, links to unknown nodes and unknown keys are errors, and the element renders the reason instead of a wrong tree.

## Layout

Siblings are spaced so no two subtrees overlap, and a parent sits centred over its children. Tree lines leave the parent, branch at a shared rail and enter each child; links route around the nodes. The legend sits below the drawing.

Embedded with chrome, the tree opens fitted to the canvas once; a tree too big to fit at 60% opens at 60% instead, so the labels stay readable. As a page's content, `<dpk-page>` calls `resetView()`, fitting the whole tree. Folding and filtering keep the reader's pan and zoom. Dragging a node places it the way every graph diagram does (`docs/boards/index.md`): reader-local, never a draft action; to change the tree's structure, use **Move under…**.

## Tags

A tag match keeps its path to the root and its subtree; links show while both ends do. When nothing matches, the tree is empty.

## Selection, folding and keyboard

| Action                     | Result                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Select a node              | Path to the root and the subtree light up, the rest dims; details open in the side panel; an action bar appears under the node |
| Select a link              | Its two ends light up; details open in the side panel                                                                          |
| Hover a node with children | A `−` toggle appears; clicking it folds the children                                                                           |
| Folded node                | The toggle shows `+n`, the number of hidden nodes; clicking it unfolds                                                         |

The nodes form an ARIA tree (`role="tree"` / `treeitem`). With a node focused: `↑` / `↓` move to the previous / next visible node, `Home` / `End` to the first / last, `→` unfolds or moves to the first child, `←` folds or moves to the parent, `Enter` / `Space` select.

Folding is view state, not a draft action. Folding a node clears a selection beneath it. Every node and link stays a comment target whether it is folded or filtered out.

| Property / method        | Meaning                                               |
| ------------------------ | ----------------------------------------------------- |
| `collapsed`              | Ids of the currently folded nodes (read-only)         |
| `toggle(id, collapsed?)` | Fold or unfold a node; without `collapsed` it toggles |

Tree lines are not selectable and are not comment targets: comment on the child node.

## Editing the tree

The action bar under a selected node offers **+ Child**, **↑** / **↓** (move among siblings) and **Move under…** (a new parent; the node's own subtree is not offered). Type a label and press `Enter` to add a child; `Escape` cancels. Changed nodes are drawn with a dashed border.

The changes are recorded as element actions in the enclosing view's or page's draft, replayed over the authored data (they survive a reload) and reach the agent in the brief. Outside a view or a page, or without a board `id`, the bar shows an error and keeps the input.

| Action      | Target                                | Payload                                          | Result                                                                              |
| ----------- | ------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `ADD_CHILD` | `element:<board-id>/node/<parent-id>` | `{ "id": string, "label": string, "index"?: n }` | Inserts `{ id, label }` into the parent's `children` at `index` (default: end)      |
| `MOVE_NODE` | `element:<board-id>/node/<id>`        | `{ "parent": string, "index"?: n }`              | Moves the node and its subtree into `parent`'s `children` at `index` (default: end) |

`ADD_CHILD` is stale when the parent no longer exists (`target-missing`) or when the label is empty or the id is in use (`constraint-violated`). `MOVE_NODE` is stale when the node no longer exists (`target-missing`), or when it is the root, or the new parent is unknown, the node itself or inside its subtree (`constraint-violated`). Moving under the current parent with an `index` reorders the siblings.

To apply them, edit the JSON child: insert `{ "id": <id>, "label": <label> }` into the parent's `children`, or cut the node's object and insert it into the new parent's `children` at `index`.
