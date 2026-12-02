# dpk-tooltip

One sentence about the thing under the pointer, in a small card above it: what a shortened label said in full, what an icon does, which key runs it. A tooltip is for the reader's eyes — it never replaces a label's text, so nothing depends on it being read.

```html
<dpk-tooltip content="Undo the last change" detail="Ctrl+Z">
  <button class="dpk-icon-btn" type="button" aria-label="Undo">↶</button>
</dpk-tooltip>
```

It wraps its trigger: the slotted element opens the card after `delay` on hover, and at once on keyboard focus. Leaving the trigger, `Escape`, a scroll or a press anywhere closes it.

The card is the kit's raised paper with a thin rule, the small radius and soft shadow: ink text, and an optional second line in `ink-soft` mono for a key, a path or a unit. It opens in the top layer, so a diagram's canvas or a scrolled column cannot crop it, is kept inside the viewport, grows to its text up to 320px and wraps past that, and never takes the pointer — the reader keeps clicking, dragging and selecting through it. It follows the reader's theme like every other surface.

## Attributes and properties

| Name        | Kind                           | Meaning                                                                                                    |
| ----------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `content`   | attribute/property             | The tooltip's text.                                                                                        |
| `detail`    | attribute/property             | An optional second line under the text: a key, a path, a unit.                                             |
| `placement` | attribute/property (reflected) | `top` (default), `bottom`, `left` or `right`. The viewport pushes the card back inside when it cannot fit. |
| `delay`     | attribute/property             | How long the pointer rests before the card opens, in milliseconds. `400` by default; focus ignores it.     |
| `open`      | attribute/property (reflected) | Whether the card is showing. Hover and focus set it; a host may set it too.                                |

## Pointing at markup it does not wrap

A diagram draws its labels deep inside its own shadow root, so it cannot wrap them:

```js
const tooltip = document.querySelector('dpk-tooltip');
tooltip.showFor(labelElement, { text: 'Order service (edge)', detail: 'apps/orders' });
tooltip.hide();
```

`showFor(anchor, { text, detail })` points the card at any element and gives it what to say; `hide()` takes it away. The framework's own shortened labels use this: a label a drawing had to shorten shows its full text on hover and focus in that card, and a `title` the drawing attached to an element is drawn there too, with the browser's own tooltip held back while the card is up. Every board and every part of [`dpk-diagram`](diagram.md) does this with nothing to turn on (`docs/boards/index.md`).

## Slots

| Slot      | Content                                                                  |
| --------- | ------------------------------------------------------------------------ |
| (default) | The trigger: a button, an icon, a word. The card hangs off this element. |
