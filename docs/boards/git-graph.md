# dpk-board-git-graph

A branching history: one lane per branch, commits in time order along them, forks and merges bending between lanes, release tags above the commits. Use it to agree on a branching strategy (git-flow, release branches, hotfixes and their back-merges) or to explain how a particular history came about. Selecting a commit lights every commit it is built on.

Shared contract (data paths, tags, pan/zoom, comments, sizing, the board's name — `heading`): `docs/boards/index.md`.

```html
<dpk-board-git-graph id="release-flow" heading="2.4 系のブランチ運用">
  <script type="application/json">
    {
      "branches": [
        { "id": "main", "label": "main", "tone": "blue" },
        { "id": "hotfix", "label": "hotfix/2.4.1", "tone": "danger" },
        { "id": "release", "label": "release/2.4", "tone": "green" },
        { "id": "develop", "label": "develop", "tone": "violet" },
        { "id": "feature", "label": "feature/export", "tone": "amber" }
      ],
      "linkKinds": [{ "id": "back", "label": "戻しマージ", "line": "dashed" }],
      "commits": [
        { "id": "m1", "branch": "main", "message": "2.3 リリース", "tags": ["v2.3.0"] },
        { "id": "d1", "branch": "develop", "message": "2.4 開発開始", "from": "m1" },
        { "id": "f1", "branch": "feature", "message": "レポート出力画面", "from": "d1" },
        { "id": "d2", "branch": "develop", "message": "Merge export", "merge": { "from": "f1" } },
        { "id": "r1", "branch": "release", "message": "文言修正", "from": "d2" },
        { "id": "m2", "branch": "main", "message": "2.4 リリース", "tags": ["v2.4.0"], "merge": { "from": "r1" } },
        { "id": "d3", "branch": "develop", "message": "戻しマージ", "merge": { "from": "r1", "kind": "back" } },
        { "id": "h1", "branch": "hotfix", "message": "5xx 修正", "from": "m2", "emphasis": true },
        { "id": "m3", "branch": "main", "message": "2.4.1", "tags": ["v2.4.1"], "merge": { "from": "h1" } },
        { "id": "d4", "branch": "develop", "message": "戻しマージ", "merge": { "from": "h1", "kind": "back" } }
      ]
    }
  </script>
</dpk-board-git-graph>
```

`heading` names the board (the page switcher and the review list use it, and it groups the board's comment targets); without it the name is the diagram's kind (`Git graph` / `Git グラフ`). The board draws the name nowhere.

## Patterns

| Pattern              | Settings                                                                                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Branching strategy   | Lanes in the order people think of them (`main`, `hotfix/*`, `release/*`, `develop`, `feature/*`); `tags` on releases; a dashed kind for back-merges |
| A history to explain | The real commits that matter, `emphasis` on the one under discussion, `description` for what happened                                                |

## Data

| Field       | Required | Meaning                                                                                                                                                    |
| ----------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `branches`  | yes      | `{ id, label, tone?, description?, questions? }`, one lane each, top to bottom in this order. `id` is the comment target `element:<board-id>/branch/<id>`. |
| `commits`   | no       | Oldest first (shape below). One column per commit.                                                                                                         |
| `linkKinds` | no       | `{ id, label, line?, tone? }` for merges. `line`: `solid`, `dashed` (default), `dotted`. The kinds a merge uses are listed in the legend.                  |

`tone` is one of `neutral`, `accent`, `blue`, `green`, `amber`, `violet`, `danger`. A branch without one takes `blue`, `violet`, `green`, `amber`, `accent`, `danger` in lane order; a link kind without one takes the colour of the branch it comes from.

A commit:

| Field         | Required | Meaning                                                                                                                                             |
| ------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | yes      | Stable id, unique among the commits. Comment target `element:<board-id>/commit/<id>`.                                                               |
| `branch`      | yes      | The lane it sits on.                                                                                                                                |
| `message`     | yes      | The line under the dot; cut to the column's width, in full in the tooltip and the details panel.                                                    |
| `from`        | see note | The fork point: an earlier commit on another branch. Required on a branch's first commit (except the very first commit), not allowed on later ones. |
| `merge`       | no       | `{ from, kind? }`: an earlier commit on another branch merged in as the second parent. `kind` is one of `linkKinds`.                                |
| `tags`        | no       | Shown as pills above the dot (release tags), and the tag filter's values.                                                                           |
| `emphasis`    | no       | `true` fills the dot and rings it: the commit the page is about.                                                                                    |
| `description` | no       | Shown in the details panel.                                                                                                                         |
| `questions`   | no       | Question references for the page's questions (`docs/questions.md`).                                                                                 |

A commit's first parent is the previous commit on its branch, or `from` for the branch's first. Duplicate ids, unknown branches or kinds, a `from` or `merge.from` that is not an earlier commit or is on the same branch, and unknown keys are errors, and the element renders the reason instead of a wrong history.

## Layout

The branch names sit in a column on the left, each at the head of its lane. A fork bends into its lane right after the fork point; a merge runs along the branch it comes from and bends in just before the merge commit — or bends out at once when the run would pass under a later commit of that branch. Merge lines are drawn beneath the lanes they join. The legend sits at the bottom left.

The history opens fitted to the canvas when it fits at 70% or more; a longer one opens at 100% at its start (the oldest commits on the left), so the messages stay readable, and the reader pans along it. `resetView()` returns to that same view, so as a page's content (`<dpk-page>` calls `resetView()`) it opens the same way. Clicking the percentage fits the whole history. Filtering keeps every commit in its column and the reader's pan and zoom.

## Tags

A tag match keeps its commits lit and dims the others, together with the lines that do not join two matches; every commit keeps its place. When nothing matches, the board shows its empty message.

## Selection and keyboard

| Action               | Result                                                                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Select a commit      | It and every commit it is built on (both parents, all the way back) light up, the rest dims; details open in the side panel: branch, parents, merge kind, tags, description |
| Select a branch name | Its commits light up; details open in the side panel: description, fork point, number of commits                                                                            |

With a commit focused: `→` / `←` move to the next / previous commit in time, `↓` / `↑` to the nearest commit on the next lane below / above, `Home` / `End` to the first / last commit, `Enter` / `Space` select.

Lines are not selectable and are not comment targets: comment on the commit. The board has no element actions: change the history by editing the JSON child.
