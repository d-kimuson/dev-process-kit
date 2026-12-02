import { css } from 'lit';

import { controls, tokens } from '../../core/theme';

export const panelStyles = [
  tokens,
  controls,
  css`
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      min-width: 0;
      width: 100%;
      background: var(--dpk-paper-raised);
    }

    header {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 14px 16px 12px;
      border-bottom: 1px solid var(--dpk-rule);
      background: var(--dpk-glass);
      backdrop-filter: blur(12px);
      box-shadow: 0 1px 0 var(--dpk-highlight) inset;
    }

    header h2 {
      font-size: 13.5px;
      font-weight: 660;
      letter-spacing: -0.015em;
    }

    .composer {
      display: grid;
      gap: 10px;
      padding: 14px 16px 14px;
      border-bottom: 1px solid var(--dpk-rule);
      background: var(--dpk-paper-sunken);
      box-shadow: inset 0 1px 3px var(--dpk-shade-1);
    }

    .composer textarea {
      min-height: 62px;
      background: var(--dpk-paper-raised);
      border-radius: var(--dpk-radius);
      box-shadow:
        var(--dpk-bevel),
        inset 0 1px 2px var(--dpk-shade-1);
    }

    /* The words the comment is about, quiet above the text box; long ones stay a few lines. */
    .composer .composer-quote {
      margin: 0;
      padding: 0 0 0 8px;
      border-left: 1px solid var(--dpk-rule-strong);
      color: var(--dpk-ink-soft);
      font-size: var(--dpk-text-2xs);
      line-height: 1.5;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
      overflow: hidden;
      overflow-wrap: anywhere;
    }

    /* Wraps on a narrow rail rather than pushing the add button out of it. */
    .composer .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .composer .attach {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      color: var(--dpk-ink-soft);
      cursor: pointer;
      transition: color var(--dpk-dur-fast) var(--dpk-ease);
    }

    .composer .attach:hover {
      color: var(--dpk-ink);
    }

    .composer .attach input {
      width: 14px;
      height: 14px;
      margin: 0;
      accent-color: var(--dpk-accent);
      cursor: pointer;
    }

    .composer .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border: 1px solid var(--dpk-rule-strong);
      border-radius: 999px;
      background: var(--dpk-paper-raised);
      box-shadow: var(--dpk-shadow-xs);
      font-size: 11.5px;
      cursor: pointer;
      transition:
        border-color var(--dpk-dur-fast) var(--dpk-ease),
        box-shadow var(--dpk-dur-fast) var(--dpk-ease),
        transform var(--dpk-dur-fast) var(--dpk-ease);
    }

    .composer .chip svg {
      flex: none;
      width: 12px;
      height: 12px;
    }

    .composer .chip:hover {
      border-color: color-mix(in srgb, var(--dpk-accent) 45%, var(--dpk-rule-strong));
      box-shadow: var(--dpk-shadow-sm);
      transform: translateY(-1px);
    }

    .target-line {
      min-width: 0;
      margin-right: auto;
      overflow-wrap: anywhere;
      padding: 3px 9px;
      border-radius: 999px;
      background: var(--dpk-paper-inset);
      font-family: var(--dpk-mono);
      font-size: 10px;
      letter-spacing: 0.03em;
      color: var(--dpk-ink-faint);
    }

    .groups {
      /* The page's hand-off dock may float over the bottom of the list. */
      padding: 10px 12px calc(10px + var(--dpk-dock-clearance, 0px));
      overflow: auto;
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 14px;
      align-content: start;
    }

    .group {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }

    .group-head {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      padding: 0 2px;
      font-size: 11px;
      font-weight: 650;
      letter-spacing: 0.02em;
      color: var(--dpk-ink-soft);
    }

    .group-count {
      padding: 0 6px;
      border-radius: 999px;
      background: var(--dpk-paper-inset);
      font-family: var(--dpk-mono);
      font-size: 10px;
      color: var(--dpk-ink-faint);
    }

    .list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      /* One unbroken comment must not widen the column every item shares. */
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
      align-content: start;
    }

    .item {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 4px;
      padding: 8px 8px 10px 12px;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-xs);
      transition:
        box-shadow var(--dpk-dur) var(--dpk-ease),
        border-color var(--dpk-dur) var(--dpk-ease),
        transform var(--dpk-dur) var(--dpk-ease);
      /* A comment slides out of the rail's own edge, as if it were just
         written there, and settles before the one after it does. */
      animation: dpk-slide-in var(--dpk-dur) var(--dpk-ease-out) backwards;
    }

    /* Comments arrive in reading order: the first six are staggered, and the
       rest land with the sixth rather than waiting in a long queue. */
    .item:nth-child(2) {
      animation-delay: var(--dpk-stagger);
    }

    .item:nth-child(3) {
      animation-delay: calc(var(--dpk-stagger) * 2);
    }

    .item:nth-child(4) {
      animation-delay: calc(var(--dpk-stagger) * 3);
    }

    .item:nth-child(5) {
      animation-delay: calc(var(--dpk-stagger) * 4);
    }

    .item:nth-child(n + 6) {
      animation-delay: calc(var(--dpk-stagger) * 5);
    }

    .item:hover {
      border-color: var(--dpk-rule-hover);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
      transform: translateY(var(--dpk-lift));
    }

    .item[data-tone='comment'] {
      --tone: var(--dpk-accent);
      background: linear-gradient(var(--dpk-accent-soft), var(--dpk-accent-soft)), var(--dpk-paper-raised);
    }

    .item[data-tone='create'] {
      --tone: var(--dpk-green);
    }

    .item[data-tone='update'] {
      --tone: var(--dpk-blue);
    }

    .item[data-tone='delete'] {
      --tone: var(--dpk-accent);
    }

    .item[data-tone='move'] {
      --tone: var(--dpk-violet);
    }

    .item[data-stale='true'] {
      opacity: 0.62;
      border-style: dashed;
      box-shadow: none;
      transform: none;
    }

    .item-head {
      display: flex;
      align-items: center;
      gap: 7px;
    }

    .item-icon {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: var(--dpk-radius-xs);
      background: color-mix(in srgb, var(--tone, var(--dpk-ink-faint)) 16%, transparent);
      color: var(--tone, var(--dpk-ink-faint));
    }

    .item-icon svg {
      display: block;
      width: 11px;
      height: 11px;
    }

    .item-title {
      font-size: 12.5px;
      font-weight: 600;
      letter-spacing: -0.005em;
    }

    .stale-badge {
      padding: 1px 7px;
      border: 1px solid color-mix(in srgb, var(--dpk-amber) 40%, transparent);
      border-radius: 999px;
      background: var(--dpk-amber-soft);
      font-family: var(--dpk-mono);
      font-size: 9px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--dpk-amber);
    }

    /* Edit and delete sit together at the end of the row, small beside the words. */
    .item-actions {
      display: inline-flex;
      flex: none;
      margin: -2px 0 -2px auto;
    }

    .item-actions .dpk-icon-btn {
      width: 22px;
      height: 22px;
    }

    .item-actions .dpk-icon-btn svg {
      width: 13px;
      height: 13px;
    }

    .item-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }

    .item-author {
      font-size: 10.5px;
      color: var(--dpk-ink-faint);
    }

    .item-target {
      min-width: 0;
      font-size: 11px;
      color: var(--dpk-ink-faint);
      overflow-wrap: anywhere;
    }

    /*
     * A target the review can move to is a button, and reads as the label the
     * span beside it is: only its hover and focus say it can be pressed.
     */
    .item-target--link {
      padding: 0;
      border: 0;
      border-radius: 3px;
      background: none;
      font: inherit;
      color: inherit;
      cursor: pointer;
    }

    .item-target--link:hover {
      text-decoration: underline;
      text-underline-offset: 2px;
    }

    .item-target--link:focus-visible {
      outline: none;
      box-shadow: var(--dpk-focus);
    }

    /*
     * Above a comment the target is one line: where it was left, not what it
     * says. The label runs from the page down to the element, so a long one
     * gives up its start and keeps the element the comment is on.
     */
    .item-head .item-target {
      direction: rtl;
      text-align: left;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .item-summary {
      font-size: 12px;
      color: var(--dpk-ink-soft);
    }

    .item-body {
      margin: 0;
      padding-right: 4px;
      font-size: 14px;
      line-height: 1.55;
      color: var(--dpk-ink);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    /* What a comment is about: under its target line, quieter than the comment itself, a few lines at most. */
    .item-quote {
      margin: 0;
      padding: 0 0 0 8px;
      border-left: 1px solid var(--dpk-rule-strong);
      color: var(--dpk-ink-soft);
      font-size: var(--dpk-text-2xs);
      line-height: 1.5;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
      overflow: hidden;
      overflow-wrap: anywhere;
    }

    /* The kind of element a comment was picked on: quieter than its words, which it stands beside. */
    .item-quote-kind {
      margin-right: 6px;
      font-family: var(--dpk-mono);
      font-size: 10px;
      color: var(--dpk-ink-faint);
    }

    .item-editor {
      display: grid;
      gap: 8px;
      margin-top: 2px;
      /* The box that opens on a comment arrives from just under it. */
      animation: dpk-rise-in var(--dpk-dur-fast) var(--dpk-ease-out);
    }

    .item-editor textarea {
      min-height: 62px;
      background: var(--dpk-paper-raised);
      border-radius: var(--dpk-radius);
    }

    .item-editor-actions {
      display: flex;
      justify-content: flex-end;
      gap: 6px;
    }

    .item-code {
      margin-top: 2px;
      padding: 5px 7px;
      border-radius: var(--dpk-radius-xs);
      background: var(--dpk-paper-sunken);
      font-family: var(--dpk-mono);
      font-size: 10px;
      color: var(--dpk-ink-faint);
      overflow-wrap: anywhere;
    }

    .empty {
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: 14px 16px calc(14px + var(--dpk-dock-clearance, 0px));
    }

    .empty-box {
      display: grid;
      justify-items: center;
      gap: 6px;
      padding: 26px 16px;
      border: 1px dashed var(--dpk-rule-strong);
      border-radius: var(--dpk-radius-lg);
      background: var(--dpk-paper-sunken);
      text-align: center;
    }

    .empty-box svg {
      width: 20px;
      height: 20px;
      color: var(--dpk-ink-faint);
      opacity: 0.7;
    }

    .empty-box p {
      margin: 0;
      font-size: 12px;
      line-height: 1.6;
      color: var(--dpk-ink-soft);
    }

    .empty-box .empty-hint {
      max-width: 30ch;
      color: var(--dpk-ink-faint);
    }

    .issues {
      margin: 10px 12px 0;
      padding: 9px 11px 9px 13px;
      border: 1px solid color-mix(in srgb, var(--dpk-danger) 35%, transparent);
      border-radius: var(--dpk-radius-sm);
      background: linear-gradient(90deg, var(--dpk-danger) 0 3px, transparent 3px), var(--dpk-danger-soft);
      font-size: 11.5px;
    }

    .issues strong {
      color: var(--dpk-danger);
    }

    .issues ul {
      margin: 4px 0 0;
      padding-left: 16px;
      color: var(--dpk-ink-soft);
    }

    /* The hand-off keeps its place at the foot of the panel while the body
       scrolls: a sheet is half the screen on a phone, and a footer that scrolled
       with the list left the reader a screen of comments with no way to send
       them. Its glass is what the list slides under. */
    footer {
      position: sticky;
      bottom: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      border-top: 1px solid var(--dpk-rule);
      background: var(--dpk-glass);
      backdrop-filter: blur(12px);
    }

    .footer-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-left: auto;
    }

    /*
     * The one line a send or a copy leaves behind. It is the rail's own toast:
     * it pops in where the footer's line of text sits, so the outcome reads as
     * a thing that just happened rather than as another label.
     */
    .flash {
      font-family: var(--dpk-mono);
      font-size: 10px;
      letter-spacing: 0.04em;
      color: var(--dpk-green);
      animation: dpk-pop var(--dpk-dur) var(--dpk-ease-spring);
    }
  `,
];
