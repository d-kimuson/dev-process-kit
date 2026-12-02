# dpk-dialog-panel

A framed box with a header and a floating control menu — the shell every board draws its content in, for your own content. It gives you the title and subtitle, header actions, an optional toolbar row, a scrolling body, maximize, a resize grip, and a canvas mode that either pans and zooms or scrolls, without any meaning model of its own: it holds no data and records nothing.

```html
<dpk-dialog-panel heading="注文スキーマ" subject="v2 draft" maximizable resizable>
  <button slot="actions" type="button" class="dpk-btn">検索</button>
  <div slot="toolbar">…</div>
  <p>Anything you like — the body scrolls on its own.</p>
</dpk-dialog-panel>
```

Canvas mode turns the body into a pannable, zoomable surface for absolutely-positioned content:

```html
<dpk-dialog-panel heading="依存関係" canvas content-width="1200" content-height="800" initial="fit-width" align="start">
  <svg width="1200" height="800">…</svg>
  <div slot="overlay" class="legend">凡例</div>
</dpk-dialog-panel>
```

## Attributes and properties

| Name             | Kind               | Meaning                                                                                                                           |
| ---------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `heading`        | attribute/property | Header title. A long one elides; the full text is its tooltip.                                                                    |
| `subject`        | attribute/property | Smaller subtitle beside the title. Hidden on narrow screens.                                                                      |
| `header`         | attribute/property | `full` (default) draws the title row; `none` leaves it out, and its `heading`, `subject` and `actions` slot with it (below).      |
| `maximizable`    | boolean attribute  | Shows the maximize button. The panel then covers the viewport, in the top layer.                                                  |
| `maximized`      | boolean attribute  | Whether the panel is covering the viewport. Settable; the button and `Escape` change it too.                                      |
| `resizable`      | boolean attribute  | Shows the resize grip under the body (drag it, or focus it and use the arrow keys; double-click restores the natural height).     |
| `canvas`         | boolean attribute  | Makes the body a pan/zoom canvas.                                                                                                 |
| `scrolling`      | boolean attribute  | With `canvas`: the content keeps its own place at 100% and the canvas scrolls it, instead of panning and zooming.                 |
| `content-width`  | number attribute   | The content box's width in world pixels, for content that lays out absolutely. The content is measured when absent.               |
| `content-height` | number attribute   | The content box's height in world pixels, as above.                                                                               |
| `initial`        | attribute/property | Opening view: `fit` (default), `fit-width`, `actual` (100%, top-left) or `none`.                                                  |
| `align`          | attribute/property | Where content smaller than the canvas sits: `center` (default) or `start`.                                                        |
| `fit-mode`       | attribute/property | What the percentage button means: `all` (default) fits the whole content, `width` fits its width and keeps the top in view.       |
| `label`          | attribute/property | Accessible name of the canvas. Defaults to the kit's own.                                                                         |
| `chrome`         | attribute/property | `full` (default) draws the frame, header and control menu; `none` draws only the content, as a figure in the page's flow (below). |
| `flush`          | boolean attribute  | Drops the body's padding and its scrolling — for a table or another surface that manages its own edges.                           |

## Figure only (`chrome="none"`)

`chrome="none"` draws the content and nothing else: no frame, header, title or actions, no floating control menu (zoom, maximize, resize grip or `controls`), and no maximize behaviour. The box becomes a `figure` named by `heading`, and the `toolbar` and `footer` slots still take their rows.

With `canvas` it also becomes static: the panel takes the natural height that shows the whole content at a scale of at most 100%, fits once, and takes no pan, zoom, pinch or keyboard navigation, so a wheel over it scrolls the page. `content-width` / `content-height` are the box it sizes to, and `align` places the fitted content; `initial`, `fit-mode` and `scrolling` do not apply. Keep the default chrome when the content needs a view the reader can move.

## No title row (`header="none"`)

A host that draws its own controls can leave the title row out: `header="none"` renders no header, so neither `heading`, `subject` nor the `actions` slot is drawn. The rest of the panel is unchanged: the `toolbar` row keeps its place above the body, the `footer` below it, and the floating `controls` menu still holds the zoom, maximize, grip and your buttons.

Put what would have been header actions in `toolbar`, as the boards do with their tag filter and their own controls, or in `controls` when a button belongs beside the menu.

## Scrolling canvas (`canvas scrolling`)

`scrolling` makes the canvas a plain scroll box: the content sits at 100% where its own layout put it and the canvas scrolls it, natively, no further than the content's own edges — sideways only as far as its left and right, and vertically like any scroller. There is no zoom control, no drag, no pinch and no arrow-key panning, so nothing drifts off the content's position, and `fit()` / `reset()` can only mean its start. `dpk-canvas-change` reports the scroll offset as `{ x, y, scale: 1 }`, which is what component chrome outside the canvas follows.

## Methods

Only the canvas ones do anything without `canvas`; the rest are no-ops there. With `scrolling` the canvas cannot change its scale, so `fit()`, `fitWidth()` and `reset()` all go back to the content's own start, `fitTo(box)` scrolls that box's start to the canvas's, and `zoom()` does nothing.

| Method           | Effect                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `view`           | Read-only property: the current `{ x, y, scale }` of the canvas.                               |
| `fit()`          | Fit the whole content into the canvas.                                                         |
| `fitWidth()`     | Fit the content's width, top-aligned — for tall content read by scrolling.                     |
| `fitTo(box)`     | Fit one world-space `{ x, y, width, height }` box, zooming past 100% if it needs to.           |
| `reset(corner?)` | Go to 100%, with the content's top-left corner (or `corner`, in world pixels) at the canvas's. |
| `zoom(factor)`   | Multiply the scale.                                                                            |
| `apply()`        | Re-apply the current view — after the canvas changed size, say.                                |
| `resetView()`    | Back to the opening view (`initial`).                                                          |

## Events

| Event                 | Detail          | Fired when                                                                                                                    |
| --------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `dpk-maximize-change` | `{ maximized }` | The panel was maximized or restored                                                                                           |
| `dpk-canvas-change`   | `{ view }`      | The canvas moved, scrolled or zoomed (`{ x, y, scale }`)                                                                      |
| `dpk-canvas-dismiss`  | none            | A press on the canvas background, or `Escape` — **cancelable**. Cancel it when it cleared something, and the key stops there. |

All events bubble and are composed.

## Slots

| Slot       | Holds                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------- |
| `heading`  | Markup that replaces the `heading` / `subject` title                                           |
| `actions`  | The header's right-hand menu: search boxes, toggles, counters (not drawn with `header="none"`) |
| `toolbar`  | A full-width row under the header, above the body                                              |
| (default)  | The body. With `canvas`, the world's content — lay it out in world pixels                      |
| `overlay`  | Canvas only: content that stays put over the canvas, not panned or zoomed (a legend, a notice) |
| `controls` | Extra buttons for the floating control menu, after its own                                     |
| `footer`   | A row under the body                                                                           |

The control menu floats at the bottom right and carries, in order, your `controls`, the zoom controls (with `canvas`), maximize (with `maximizable`) and the grip (with `resizable`). Maximized, it centers at the bottom instead; its maximize button and `Escape` restore the panel.

## Styling

| Custom property                 | Default                | Meaning                                                                                      |
| ------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------- |
| `--dpk-dialog-panel-height`     | `auto`                 | The panel's height; a canvas needs a definite one to fill.                                   |
| `--dpk-dialog-panel-min-height` | `0`                    | Its minimum height.                                                                          |
| `--dpk-dialog-panel-padding`    | `16px`                 | The body's padding (ignored with `flush`).                                                   |
| `--dpk-dialog-panel-radius`     | `var(--dpk-radius-lg)` | The frame's corner radius; a page-content board sets it to `0` to square the frame it fills. |
| `--dpk-canvas-height`           | `420px`                | The canvas's height when the panel is not otherwise sized.                                   |

The rendered box exposes `part` names `panel`, `header` (with the title row), `body`, `canvas`, `world`, `controls` and `grip`, and the `--dpk-*` tokens re-theme it like any other component.

## What is not recorded

The panel has no draft. The view, the height and `maximized` are reader-local: they are never sent to the agent and never persisted by the component. Its maximized state is a top-layer popover, so no ancestor's `overflow` or stacking context can clip it; `Escape` restores it unless something inside the panel handled the key first.
