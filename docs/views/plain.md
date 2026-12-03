# View: plain (`<dpk-view-plain>`)

Your own markup, with the review loop around it, and nothing else of its own. Use it for a page no other view fits: design notes, a set of diagrams, a comparison table. You own every region.

```text
dpk-view-plain
  main    slot="main" — your content
```

The title, the floating menu, the review and the hand-off are the app's ([page.md](../page.md)), and the view brings no subject of its own: everything a reader produces is a comment. Comments can target the view as a whole, a declared section, or an element of a board placed inside.

## Base data

```json
{
  "title": "注文フローの設計メモ",
  "sections": [
    { "id": "background", "title": "背景" },
    { "id": "decision", "title": "決めたこと" }
  ]
}
```

| Field        | Required | Meaning                                                                                                        |
| ------------ | -------- | -------------------------------------------------------------------------------------------------------------- |
| `title`      | no       | Shown in the title bar outside `<dpk-app>` (not drawn inside an app or on `<dpk-plain>`). Defaults to `Plain`. |
| `sections[]` | no       | `{ id, title }` — parts of your prose that take comments.                                                      |

Section ids follow the common id rule (letters, digits, `_`, `-`); a duplicate id or an unknown key is an error. A minimal document is `{}`.

## Main area

Put anything in `slot="main"`. Load `components.js` alongside `views/plain.js` when it contains components, or `boards.js` when it embeds a board (or use the all-in-one `index.js`):

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/views/plain.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/boards.js"></script>

<dpk-app storage-key="checkout-notes">
  <dpk-page name="notes">
    <dpk-view-plain>
      <script type="application/json">
        { "title": "注文フローの設計メモ", "sections": [{ "id": "decision", "title": "決めたこと" }] }
      </script>

      <div slot="main">
        <section>
          <h2>決めたこと</h2>
          <button type="button" data-dpk-comment="section:decision">このセクションにコメント</button>
          <p>…</p>
        </section>
        <dpk-board-state-diagram id="order-lifecycle">…</dpk-board-state-diagram>
      </div>
    </dpk-view-plain>
  </dpk-page>
</dpk-app>
```

Give `<dpk-app>` the page's height (`docs/index.md`, Page height): the main area scrolls inside the shell.

Text in `slot="main"` is set at reading sizes: body 16px, `h1` 30px, `h2` 24px, `h3` 20px, `h4` 18px. A rule the page writes for these elements wins over them.

## Comment targets

| Target                   | How the reader reaches it                                                       |
| ------------------------ | ------------------------------------------------------------------------------- |
| `page:plain`             | The review composer, with nothing attached (the view as a whole)                |
| `section:<id>`           | `data-dpk-comment="section:<id>"` on your markup                                |
| `element:<board-id>/...` | A board's element comment icon (see `docs/boards/index.md`); needs a board `id` |

Inside a page the app qualifies each of these with the page's name (`section:decision@notes`); write the bare form in the view's own markup.

`sections[]` in the base data and `data-dpk-comment` in the DOM play different roles: `sections[]` **registers** each `section:<id>` as a valid comment target (listed in Review and checked for staleness), while `data-dpk-comment="section:<id>"` is only a click trigger that opens the composer for an already-declared section. Put `data-dpk-comment` on a dedicated trigger such as a `<button>` rather than on a container `<section>` (otherwise any click inside the section opens the composer); to mark a `<section>` itself for **Show**, Check Mode, or right-click comments without intercepting clicks, use `data-dpk-target="section:<id>"` — or wrap arbitrary prose in [`<dpk-commentable>`](../components/commentable.md) with `data-dpk-item` when you want right-click targets without listing them in `sections[]`.

A comment on a section that disappears from the base data, or on a board element that no longer exists, stays in the draft as **stale** instead of being dropped. Keep section and board ids stable across revisions so existing comments keep their targets.

## Navigation

None. The view leaves the URL hash untouched; `data-dpk-navigate` on your markup has nothing to navigate to.

## Change notices

[Change notices](../changes.md)'s "Show" has nothing of its own to go on, since plain renders your own markup: mark the element a change is about with `data-dpk-target="type:id"` on it (space-separated when one element stands for several targets), e.g. `<section slot="main" data-dpk-target="section:background">`. Use `navigate` instead of (or alongside) `target` for anything a hash should open.

## A page of your own (`<dpk-plain>`)

`<dpk-plain>` is a root of its own, used instead of `<dpk-app>` when you write the whole page yourself: a landing page, or a long document with its own table of contents and layout. It reads the same base data and has the same comment targets, navigation and change notices as `<dpk-view-plain>`. The kit adds the floating menu (with the settings, the theme, and the bell once there are change notices), the side panel and the review, and nothing else.

```text
dpk-plain
  menu     floating: undo / redo, Check Mode, the review's toggles, the side panel's
           sections, the bell, the gear and the theme
  main     your children, as written
  panel    <dpk-panel-section slot="panel">, the review comments and questions
```

```html
<dpk-plain storage-key="checkout-notes">
  <script type="application/json">
    { "title": "注文フローの設計メモ", "sections": [{ "id": "decision", "title": "決めたこと" }] }
  </script>

  <nav>…</nav>
  <article>
    <h2>決めたこと</h2>
    <button type="button" data-dpk-comment="section:decision">このセクションにコメント</button>
  </article>
</dpk-plain>
```

| Choose                              | When                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| `<dpk-plain>`                       | the page is one document whose layout and navigation you write                       |
| `<dpk-view-plain>` in a `<dpk-app>` | the page sits among other pages, or should take the app's title and sidebar of pages |

There is no title bar, sidebar, footer or `slot="header"`: every child except `slot="panel"` is the page. The base data's `title` is not drawn on screen, so write your own heading. Give `<dpk-plain>` the page's height like `<dpk-app>` (`docs/index.md`, Page height); your children scroll inside it. The floating menu publishes the room it takes on the right as `--dpk-floating-menu-clearance`, which your children inherit: pad the right edge of a full-width layout with it so the menu covers nothing. The kit sets no reading sizes on your children besides the body's 16px.
