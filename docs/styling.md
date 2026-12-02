# Slots, design tokens, and theming

Read this page when slotting custom markup or supplements into a view, styling light DOM with kit tokens, working with light/dark color schemes, or scoping a brand theme.

## Slots

| Slot         | Notes                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `header`     | appended after the page title, at the head of the main column (see [Framework chrome](shell.md#framework-chrome))                                          |
| `sidebar`    | appended after the view sidebar content                                                                                                                    |
| `panel`      | a section of the side panel: `<dpk-panel-section>` children — see [dpk-panel-section](components/panel-section.md)                                         |
| `aside`      | deprecated: a child with `slot="aside"` becomes a section of the side panel, named by its `aria-label` (or **Notes**)                                      |
| `main`       | appended after the view main content                                                                                                                       |
| `footer`     | appended after the framework footer                                                                                                                        |
| `preview`    | view-specific; the view documents how it matches your markup                                                                                               |
| `supplement` | supporting material (an ERD, a checklist, a sequence diagram), each a section of the side panel named by its `data-name` — see [Supplements](#supplements) |

Framework chrome (shell, sidebar, review, preview frames) is Shadow DOM; everything you write stays in the light DOM, so your CSS and JS work normally.

### Supplements

Slot each piece of supporting material as its own element with a `data-name`:

```html
<section slot="supplement" data-name="ERD"><dpk-board-er-diagram>…</dpk-board-er-diagram></section>
<section slot="supplement" data-name="Checklist">
  <ul>
    …
  </ul>
</section>
<section slot="supplement" data-name="Sequence">
  <dpk-board-sequence-diagram>…</dpk-board-sequence-diagram>
</section>
```

Each supplement is a section of the side panel, labelled by its `data-name` (one without a name is labelled **Notes**), after **Detail** and in the order written together with the `slot="panel"` sections, and before the review's sections. The floating menu's panel button lists the supplement, and picking it opens the panel on it (see [Framework chrome](shell.md#framework-chrome)). The panel shows one section at a time and follows supplements added later; in a [`<dpk-page>`](page.md) the page's panel shows its content's supplements after its own sections. A supplement may hold the boards (load `components.js` too). Selecting an element of a board in the supplement on show turns the panel to its **Detail**, which leads back to that supplement (`Back to <name>`, or `Esc` in the detail).

The `memo` slot is gone: content left in `slot="memo"` is not shown, and the console says so. Wrap it in a `slot="supplement"` element instead.

## Design tokens

The `--dpk-*` custom properties declared on `:host` are inherited into your light DOM content, so you can reuse the palette without importing anything:

```text
--dpk-paper --dpk-paper-raised --dpk-paper-sunken --dpk-paper-inset
--dpk-ink --dpk-ink-soft --dpk-ink-faint
--dpk-rule --dpk-rule-strong --dpk-rule-hover
--dpk-accent --dpk-accent-strong --dpk-accent-bright --dpk-accent-soft --dpk-accent-ink
--dpk-blue --dpk-blue-strong --dpk-blue-soft --dpk-green --dpk-green-soft
--dpk-amber --dpk-amber-soft --dpk-violet --dpk-violet-soft
--dpk-danger --dpk-danger-soft --dpk-shade
--dpk-display --dpk-body --dpk-mono
--dpk-text-2xs --dpk-text-xs --dpk-text-sm --dpk-text-md --dpk-text-lg --dpk-text-xl --dpk-text-2xl --dpk-text-3xl
--dpk-radius-xs --dpk-radius-sm --dpk-radius --dpk-radius-lg --dpk-radius-xl
--dpk-shadow-xs --dpk-shadow-sm --dpk-shadow --dpk-shadow-lg --dpk-bevel --dpk-focus
--dpk-ease --dpk-ease-spring --dpk-glass --dpk-dots
```

Your text already inherits `--dpk-ink`, the colour for anything meant to be read: prose, list items, table cells. `--dpk-ink-soft` is for secondary text beside it (captions, meta, labels) and `--dpk-ink-faint` for hints and placeholders; neither is a body-text colour.

`--dpk-bevel` is the top-edge highlight of a raised surface (combine it with a shadow: `box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm)`), `--dpk-glass` a translucent background for floating chrome (pair it with `backdrop-filter`), and `--dpk-dots` a dot-grid `background` layer for canvases.

## Color scheme

Every view renders light or dark, and the reader flips it with a sun / moon toggle (in the floating menu, or at the bottom of `<dpk-app>`'s sidebar of pages) or in the settings. The scheme is decided in this order, strongest first:

1. the reader's toggle — remembered per browser for every page of the origin (for this page load only under `storage="off"` / `"memory"`); toggling back to the default forgets it
2. the `theme` attribute on the content element
3. `<html data-theme="light|dark">` on the page — how a host such as the Claude Artifact viewer passes its reader's choice down
4. the OS preference (`prefers-color-scheme`)

The app sets `color-scheme` on itself, and the color tokens switch with it, so author content that uses `var(--dpk-*)` follows without extra CSS. Hard-coded colors do not: write page CSS with the tokens, and do not paint `html` / `body` with a fixed background (leave the page ground to the view). A mockup outside `dpk-view-prototype` that must stay light can set `color-scheme: light` on its own container — a prototype preview already forces `color-scheme: light` on its viewport ([Prototype](views/prototype.md)). A component used on its own follows the page's `color-scheme` (light when the page declares none).

## Theme

`--dpk-accent*` and `--dpk-blue*` come from two inputs, `--dpk-brand-primary` and `--dpk-brand-secondary`. The kit already redeclares them from these two inputs on every component's host and on the document `:root`, so setting them there is enough — a class in your own page CSS, or an inline `style`, on any ancestor up to and including the `<html>` root. For a point in the tree with neither boundary (light DOM slotted into an already-instantiated component, an app screen a view renders with its own brand), set the two inputs on an element that also carries the `data-dpk-theme` attribute (shipped with the CSS atoms, so it travels with them); every `.dpk-btn`, chip, badge, input, card, link and focus ring under that element then recolors to match, in both color schemes. Leave the inputs unset and an element keeps the kit's own indigo-violet and blue. This is how a prototyped application screen can carry its own brand inside `dpk-view-prototype` while the kit's own chrome stays `dev-process-kit`'s colors (see [Prototype](views/prototype.md)).
