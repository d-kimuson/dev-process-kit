# Shell, chrome, and reader settings

Read this page when you need details on the title bar, floating menu clearance, sidebar resizing and folding, language resolution, text submit keys, or `?dpk-version`.

## Framework chrome

Every page has the same two pieces of chrome, drawn by the element that owns the page: the app, or the view or board when it is used on its own. They hold no meaning of yours, and neither is a draft action.

- **The title bar** of a view used on its own is the head of the main column, in the page's flow: the kit's mark and the page's title as its `h1` (ellipsized, with the whole title on hover), then the content's own header controls and your `slot="header"` markup. It scrolls away with the page; a content that fills its column (a canvas) keeps it as a row above the canvas. Boards and `<dpk-plain>` draw no title bar even standalone, and `<dpk-app>` puts its title at the top of its sidebar of pages ([page.md](page.md#titles-and-labels)).
- **The floating menu** carries the kit's controls, in one row or one column: the grip, undo and redo, Check Mode, [element comment mode](review.md#element-comment-mode) and the changes bell, the review's toggles (**Review comments**, **Activity log**, and **Questions** while the page asks any), the side panel's sections, the settings gear, then where sharing the draft stands (while a host shares it) and the light/dark toggle. When `<dpk-app>` draws its sidebar of pages, the bell, the gear and the light/dark toggle stand at the bottom of that sidebar instead. The **Review comments** and **Questions** buttons open the [side panel](components/panel-section.md) on that section and close it while it shows that section. **Activity log** opens in its own window beside the floating menu, on the side of the menu with more room, and closes on a second press, a press outside it or Escape; the side panel stays as it is. The side panel's other sections — each `slot="panel"` section, supplement and section a component adds — are behind one button that opens a menu of them, with their labels and badges. The gear opens the **Settings** (設定) dialog, a modal over the page: a column of categories on the left and the chosen one beside it. **General** holds the [language](#language), the light/dark choice and the [text submit key](#text-submit-key); **Display** holds the page's own switches when it has any; a view adds its own categories (a story map's statuses, members, labels). The dialog opens on the first category. Its ×, Escape or a press outside it closes it and puts the focus back on the gear. Under 720px wide it fills the screen and the categories are a row along its top.

  The menu opens docked at the top of the right edge. The reader drags it by its grip; while it is carried, an outline shows the edge it would land on, and on release it snaps to the nearest edge. Its orientation follows that edge, so it is one row along the top or bottom and one column along the left or right. Focusing the grip and pressing an arrow key docks it to that edge, and Home / End send it to the start or the end of the edge it is on. Where it was left is remembered per content (`localStorage` key `dev-process-kit:menu:<content>`) and clamped into the window on restore and on resize; it is the reader's own state, never part of the draft and never sent to the agent. While it is docked to the right edge, the shell publishes the room it takes as `--dpk-floating-menu-clearance` (`0px` elsewhere): the title bar keeps a gutter of that width on the right, so the menu does not cover its controls. The menu otherwise floats over the page and never changes the width of what it covers. Use the same property to keep your own right-hand controls clear of it.

  An open [side panel](components/panel-section.md) reaches the right edge of the screen, so the menu comes in with it and rests along the panel's left edge, floating over the main column that reaches there. Closing the panel — or docking the menu to another edge — puts the menu back at the edge of the screen.

A page inside `<dpk-app>` draws neither of them: the app owns the screen. Its own header controls sit in a bar at the top of the page instead, with no title of their own, since the app's title already names the document and there is one of each of these per screen.

Icon buttons name themselves with a tooltip and an `aria-label`. Everything in the floating menu has a keyboard path: Tab reaches each button, the shortcut above it works anywhere on the page, and Escape with the focus in the side panel closes the panel, the review included.

Inactive panes, collapsed regions, and empty shell slots stay in the DOM with `hidden`; when inspecting a rendered page via DOM dumps or `textContent`, filter elements with `el.checkVisibility()` so hidden strings are not mistaken for visible copy.

## Sidebar width and folding

The reader can resize the content sidebar by dragging the edge that faces the main column, or by focusing that edge and pressing the arrow keys (they move the edge; Shift for larger steps, Home / End for the narrowest and widest). Double-clicking the edge restores the content's default width. The width stays between 180px and 560px and is remembered per content for the whole app (`localStorage` key `dev-process-kit:sidebar-width:<content>`) unless `storage` is `off` or `memory`. A side with nothing in it has no edge and no button.

The round button on that edge folds the sidebar away entirely; a button floating at that end of the main column brings it back (both are ordinary buttons, so Tab and Enter / Space work, and they carry `aria-expanded`). The folded state is remembered the same way as the width (`localStorage` key `dev-process-kit:sidebar-collapsed:<content>`). Grill has no such button: its own Questions / Review button already folds its rail.

The side panel on the right (the `panel` slot) resizes between 280px and 560px and is kept under its own key; see [dpk-panel-section](components/panel-section.md#reading).

## Language

The kit's own text — the review, the kit's chrome, board controls and the titles of draft actions — follows the page's `lang`. Every element uses the closest `lang` attribute: its own, then its ancestors', through shadow roots. Only the primary subtag counts (`ja-JP` is `ja`). The kit ships English (`en`) and Japanese (`ja`); a missing or unsupported `lang` renders English.

```html
<html lang="ja">
  …
  <dpk-app lang="ja">
    <dpk-page label="Checkout">
      <dpk-view-usm storage-key="checkout-usm">…</dpk-view-usm>
    </dpk-page>
  </dpk-app>
</html>
```

Write `lang` on `<html>`, and also on the root (`<dpk-app>` or `<dpk-plain>`) for when you do not control `<html>` (a Claude Artifact wraps your file in its own document). Do not write it on a page or a content element inside the root: the closest `lang` wins, so it would outrank the reader's language pick, which the root applies to itself. The language is read when the element connects; changing `lang` afterwards has no effect.

The reader picks another language the kit ships in the settings' **General** category. The pick switches the app and every element inside it, and is remembered per origin (`localStorage` key `dev-process-kit:locale`) unless `storage` is `off` or `memory`. Picking the page's own language forgets the pick. The app applies a pick by setting its own `lang`, so do not read that attribute back as the page's language. Your content (base data, slot markup, a board's `heading`) is never translated. The hand-off brief keeps its headings and instructions in English for the agent; the action titles in it follow the page's language.

## Text submit key

Every multi-line text field on the page — comment boxes, review replies and suggestions, speaker notes, UI notes, a free-text Grill answer, and a `multiline` [inline edit](components/inline-edit.md) such as a card description — saves on the same key. The reader picks it in the settings' **General** category, under **Save text with** (テキストフォームの保存):

| Choice                        | Saves on                                                           | Inserts a line break                            |
| ----------------------------- | ------------------------------------------------------------------ | ----------------------------------------------- |
| `Command` + `Enter` (default) | `Command` + `Enter` on Apple platforms, `Ctrl` + `Enter` elsewhere | `Enter`, `Shift` + `Enter`                      |
| `Enter`                       | `Enter`                                                            | `Shift` + `Enter`, `Command` / `Ctrl` + `Enter` |
| `Shift` + `Enter`             | `Shift` + `Enter`                                                  | `Enter`, `Command` / `Ctrl` + `Enter`           |

The choice is named as the reader's keyboard names it (`Command` on Apple platforms, `Ctrl` elsewhere), and a hint beside a field ("Ctrl + Enter to save") follows it. No key saves while an input method is composing, including the `Enter` that confirms a conversion. One-line inputs (a title, a tag, a table cell) keep committing on `Enter`.

The pick is remembered per browser for every page of the origin, like the color scheme (`localStorage` key `dev-process-kit:text-submit-key`; for this page load only under `storage="off"` / `"memory"`). Picking the default forgets it. While a page runs, the choice is on `<html data-dpk-text-submit>` (absent for the default), so components on the page and in other bundles read the same value.

## Version

The page runs the version of `dev-process-kit` its own URL pins, and the settings offer no other: a page defines a custom element once, so switching versions needs a fresh page. A `?dpk-version=<version>` on the page's URL hands the page to that version instead — the entry the page loads imports that version's same entry from jsDelivr and defines nothing itself. Nothing else about the page changes — the markup and base data stay the ones you wrote, so a version older than the page may not render everything in it.

- Only an exact version is honoured (`1.2.3`, `1.2.3-beta.1`); anything else, or the version already running, leaves the page on its pinned version. When the version asked for cannot be loaded (it does not exist, or lacks that entry), the pinned version runs the page and logs why.
- A version from before this switch was built in renders no control of its own; the entry that handed the page over then puts a select into the content's `header` slot. It lists the published versions, and `Pinned by the page` while the URL asks for another one, so the reader can always come back.
- Your pinned URL stays the contract: never write `?dpk-version=` into a link to make a page run another version, and never load `@latest`. The parameter is for the reader trying a version out by hand.
- `window.devProcessKit` names the version that defined the elements (`version`), the views it registered (`views`), and the query parameter above (`versionParam`).
