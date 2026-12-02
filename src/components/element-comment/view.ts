import { css, html, type TemplateResult } from 'lit';

import type { ElementCommentPin } from '../../core/element-comment/present';

/**
 * What the element comment mode draws over the page: the box under the
 * pointer with a label naming the element, the box of the element being
 * commented on, and a numbered pin on every comment the page can show. The
 * layer takes no pointer events — the mode listens on the page instead — so
 * nothing here can keep the kit's own chrome out of reach.
 */
export const renderElementCommentLayer = (pins: readonly ElementCommentPin[]): TemplateResult => html`<div
  class="dpk-pick-layer"
  data-dpk-pick="chrome"
  aria-hidden="true"
>
  <div class="dpk-pick-box dpk-pick-hover" hidden></div>
  <div class="dpk-pick-box dpk-pick-picked" hidden></div>
  <span class="dpk-pick-label" hidden></span>
  ${pins.map(
    (pin) =>
      html`<span
        class="dpk-pick-pin"
        hidden
        data-ref=${pin.ref}
        data-type=${pin.type}
        data-locator=${pin.locator}
        data-body=${pin.body}
      ></span>`,
  )}
</div>`;

export const elementCommentStyles = css`
  /* Over the page, under the floating menu (50) and the dialogs (the top layer). */
  .dpk-pick-layer {
    position: fixed;
    inset: 0;
    z-index: 40;
    pointer-events: none;
  }

  .dpk-pick-box {
    position: absolute;
    box-sizing: border-box;
    border: 1.5px solid var(--dpk-blue);
    border-radius: var(--dpk-radius-sm);
    background: color-mix(in srgb, var(--dpk-blue) 10%, transparent);
  }

  .dpk-pick-picked {
    border-style: dashed;
  }

  /* The element's name, on its top-left corner. */
  .dpk-pick-label {
    position: absolute;
    max-width: 320px;
    padding: 2px 6px;
    overflow: hidden;
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-accent);
    color: var(--dpk-accent-ink);
    font-size: var(--dpk-text-2xs);
    line-height: 1.4;
    white-space: nowrap;
    text-overflow: ellipsis;
    transform: translateY(-100%);
  }

  /* A numbered mark on the top-right corner of a commented element. */
  .dpk-pick-pin {
    position: absolute;
    display: inline-grid;
    place-items: center;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border-radius: 9px;
    background: var(--dpk-accent);
    color: var(--dpk-accent-ink);
    font-size: var(--dpk-text-2xs);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    transform: translateX(-50%);
    box-shadow: var(--dpk-shadow-sm);
  }

  .dpk-pick-box[hidden],
  .dpk-pick-label[hidden],
  .dpk-pick-pin[hidden] {
    display: none;
  }
`;
