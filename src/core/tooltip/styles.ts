import { css } from 'lit';

/**
 * The one tooltip that explains a shortened label.
 *
 * It takes the floating chrome's own look — the ink pill the shell names a
 * control in — so a label read in a diagram and a control read in the menu
 * explain themselves the same way. It sits in the top layer (see
 * `lib/dom/popover`), which is what keeps a diagram's scaled canvas, its
 * scrolled column and its clipped frames from cropping it, and it never takes
 * the pointer: the reader must be able to click, drag and select through it.
 */
export const labelTooltipStyles = css`
  :host {
    /* The host is a bare element beside the page's body, so page CSS and inherited
       text styles stop here; the tokens are custom properties and survive this. */
    all: initial;
    position: fixed;
    inset: auto;
    z-index: 2147483000;
    display: block;
    box-sizing: border-box;
    max-width: min(320px, calc(100vw - 16px));
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--dpk-paper);
    font-family: var(--dpk-body);
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1.45;
    text-align: left;
    letter-spacing: normal;
    text-transform: none;
    pointer-events: none;
  }

  .bubble {
    box-sizing: border-box;
    display: block;
    padding: 5px 9px;
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-ink);
    color: var(--dpk-paper);
    overflow-wrap: anywhere;
    white-space: pre-line;
    box-shadow: var(--dpk-shadow-sm);
    opacity: 0;
    transition: opacity var(--dpk-dur-fast) var(--dpk-ease);
  }

  :host([data-shown]) .bubble {
    opacity: 1;
  }

  .detail {
    display: block;
    margin-top: 3px;
    font-size: 11px;
    font-weight: 500;
    color: color-mix(in srgb, var(--dpk-paper) 74%, transparent);
    white-space: pre-line;
  }

  .detail[hidden] {
    display: none;
  }
`;
