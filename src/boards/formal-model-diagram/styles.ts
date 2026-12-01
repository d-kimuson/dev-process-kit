import { css } from 'lit';

import { controlAtom } from '../../components/atoms/controls';
import { controls, popoverSurface, tokens } from '../../core/theme';
import { chromeStyles } from '../base/styles';

/**
 * The formal model diagram. Three panes read top to bottom in the page's flow
 * (no canvas): a document, like `dpk-formal-spec`, but with a segmented switch
 * between the model, its state machines and the source. Density is the point —
 * a single column on a narrow screen, the actions beside the model on a wide one.
 */
export const formalModelStyles = [
  chromeStyles,
  tokens,
  controls,
  controlAtom,
  popoverSurface,
  css`
    :host {
      display: block;
      container-type: inline-size;
      color: var(--dpk-ink);
      font-family: var(--dpk-body);
      /* Each pane draws its own padding; the panel's body keeps none, so it scrolls the whole pane. */
      --dpk-dialog-panel-padding: 0;
    }

    /* A page's content fills the page; the shell's body scrolls, not the page. */
    :host([data-dpk-page-content]) {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
    }

    :host([data-dpk-page-content]) dpk-dialog-panel {
      flex: 1;
      min-height: 0;
      --dpk-dialog-panel-height: 100%;
      --dpk-dialog-panel-radius: 0;
    }

    /* The board draws no title row; its control row is the one under the frame. */
    dpk-dialog-panel::part(header) {
      display: none;
    }

    /* ---------------------------------------------------------- pane switch */

    .fm-panes {
      flex: none;
    }

    /* --------------------------------------------------------------- panes */

    .fm-pane {
      padding: 14px 16px 20px;
    }

    .fm-pane[hidden] {
      display: none;
    }

    /* ---------------------------------------------------------------- model */

    /* The read/write key above the cards, shown only while it explains something. */
    .fm-legend {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      margin-bottom: 12px;
      color: var(--dpk-ink-soft);
      font-size: 11.5px;
    }

    .fm-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    .fm-body {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-items: start;
      gap: 18px;
      container-type: inline-size;
    }

    @container (min-width: 960px) {
      .fm-body {
        grid-template-columns: minmax(0, 1fr) 320px;
      }
    }

    .fm-groups {
      display: grid;
      gap: 20px;
      min-width: 0;
    }

    .fm-group {
      display: grid;
      gap: 8px;
    }

    .fm-group-label {
      display: inline-flex;
      align-items: center;
      justify-self: start;
      align-self: start;
      gap: 6px;
      padding: 1px 9px;
      border-radius: 999px;
      background: var(--dpk-accent-soft);
      color: var(--dpk-accent);
      font-size: 11.5px;
      font-weight: 650;
      letter-spacing: 0.01em;
    }

    .fm-cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 12px;
    }

    /* --------------------------------------------------------------- cards */

    .fm-card {
      display: flex;
      flex-direction: column;
      min-width: 0;
      border: 1px solid var(--dpk-rule-strong);
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
      overflow: hidden;
    }

    .fm-card-head {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      padding: 7px 10px 6px;
      border-bottom: 1px solid var(--dpk-rule);
      background: color-mix(in srgb, var(--dpk-paper-inset) 55%, var(--dpk-paper-raised));
    }

    .fm-card-name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--dpk-mono);
      font-size: 12.5px;
      font-weight: 700;
    }

    .fm-card-label {
      flex: none;
      color: var(--dpk-ink-soft);
      font-size: 10.5px;
      white-space: nowrap;
    }

    .fm-signature {
      margin-left: auto;
      max-width: 55%;
      padding: 1px 7px;
      border: 1px solid var(--dpk-rule);
      border-radius: 999px;
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 10px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .fm-fields {
      margin: 0;
      padding: 4px 0;
      list-style: none;
    }

    /* One field row: name, badges, type, and the R/W slot. Fixed single-line height, so toggling a badge never shifts the row. */
    .fm-field {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      align-items: center;
      gap: 6px;
      min-height: 24px;
      padding: 0 10px;
      font-size: 12px;
    }

    .fm-field:hover {
      background: var(--dpk-paper-sunken);
    }

    .fm-field-main {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }

    .fm-field-name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--dpk-mono);
      color: var(--dpk-ink);
    }

    .fm-tag {
      flex: none;
      padding: 1px 4px;
      border-radius: 4px;
      font-family: var(--dpk-mono);
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    .fm-tag[data-tag='key'] {
      background: var(--dpk-amber-soft);
      color: var(--dpk-amber);
    }

    .fm-tag[data-tag='ref'] {
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }

    .fm-field-type {
      max-width: 120px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 10.5px;
      text-align: right;
    }

    /* The access slot: keeps its width empty, so the row never moves when it fills. */
    .fm-access {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 17px;
      box-sizing: border-box;
      border-radius: 999px;
      font-family: var(--dpk-mono);
      font-size: 9px;
      font-weight: 700;
      visibility: hidden;
    }

    .fm-access[data-access='R'] {
      visibility: visible;
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }

    .fm-access[data-access='W'] {
      visibility: visible;
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }

    .fm-access[data-access='RW'] {
      visibility: visible;
      background: var(--dpk-violet-soft);
      color: var(--dpk-violet);
    }

    .fm-field-rest {
      grid-column: 1 / -1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--dpk-ink-faint);
      font-size: 10.5px;
    }

    /* --------------------------------------------------- local invariants */

    .fm-invs {
      display: grid;
      gap: 4px;
      padding: 6px 8px 8px;
      border-top: 1px solid var(--dpk-rule);
      background: color-mix(in srgb, var(--dpk-amber-soft) 30%, var(--dpk-paper-sunken));
    }

    .fm-invs-label {
      padding: 0 2px;
      color: var(--dpk-amber);
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .fm-inv {
      display: grid;
      gap: 3px;
      padding: 4px 6px;
      border: 1px solid transparent;
      border-radius: var(--dpk-radius-xs);
      background: color-mix(in srgb, var(--dpk-paper-raised) 80%, transparent);
    }

    .fm-inv:hover {
      border-color: color-mix(in srgb, var(--dpk-amber) 45%, transparent);
    }

    .fm-inv-head {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }

    .fm-inv-title {
      flex: 1;
      min-width: 0;
      font-size: 10.5px;
      line-height: 1.35;
    }

    .fm-expr {
      margin: 0;
      padding: 3px 6px;
      border-radius: 4px;
      background: var(--dpk-paper-inset);
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 10px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }

    /* A bounded invariant's scope, shown beside its status chip. */
    .fm-bound {
      margin: 0;
      color: var(--dpk-blue);
      font-family: var(--dpk-mono);
      font-size: 9.5px;
    }

    /* The Quint expressions are hidden by default and shown by the toggle. */
    .fm-hide-expr .fm-expr {
      display: none;
    }

    /* ------------------------------------------------------ cross invariants */

    .fm-cross {
      display: grid;
      gap: 8px;
      align-self: start;
    }

    .fm-cross-label {
      color: var(--dpk-amber);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .fm-cross-grid {
      display: grid;
      gap: 8px;
    }

    .fm-cross-card {
      display: grid;
      gap: 4px;
      padding: 7px 9px;
      border: 1px solid color-mix(in srgb, var(--dpk-amber) 38%, var(--dpk-rule));
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
    }

    .fm-cross-title {
      font-size: 11.5px;
      line-height: 1.4;
    }

    .fm-cross-refs {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .fm-cross-ref {
      padding: 0 6px;
      border-radius: 4px;
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
      font-family: var(--dpk-mono);
      font-size: 9.5px;
    }

    /* ------------------------------------------------------------- status */

    .fm-status {
      flex: none;
      padding: 1px 6px;
      border-radius: 999px;
      font-family: var(--dpk-mono);
      font-size: 8.5px;
      font-weight: 700;
      line-height: 1.5;
      white-space: nowrap;
    }

    .fm-status[data-status='verified'] {
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }

    .fm-status[data-status='bounded'] {
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }

    .fm-status[data-status='planned'] {
      background: var(--dpk-amber-soft);
      color: var(--dpk-amber);
    }

    /* -------------------------------------------------------------- actions */

    .fm-actions {
      display: grid;
      gap: 8px;
      align-content: start;
      min-width: 0;
    }

    @container (min-width: 960px) {
      .fm-actions {
        position: sticky;
        top: 0;
        max-height: 100cqh;
        overflow: auto;
      }
    }

    .fm-actions-head {
      display: flex;
      align-items: baseline;
      gap: 8px;
      color: var(--dpk-ink);
      font-size: 12px;
      font-weight: 650;
    }

    .fm-actions-count {
      margin-left: auto;
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 11px;
    }

    .fm-action-list {
      display: grid;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .fm-action {
      display: grid;
      gap: 6px;
      padding: 8px 10px;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      transition:
        border-color 120ms var(--dpk-ease),
        box-shadow 120ms var(--dpk-ease);
    }

    .fm-action:is(:hover, :focus-within) {
      border-color: var(--dpk-rule-strong);
    }

    .fm-action[data-selected='true'] {
      border-color: var(--dpk-accent);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--dpk-accent) 20%, transparent);
    }

    .fm-action.is-dimmed {
      opacity: 0.4;
    }

    .fm-action-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }

    .fm-action-name {
      min-width: 0;
      padding: 0;
      border: 0;
      background: none;
      color: var(--dpk-ink);
      font-family: var(--dpk-mono);
      font-size: 12px;
      font-weight: 700;
      text-align: left;
      cursor: pointer;
    }

    .fm-action-name:focus-visible {
      outline: none;
      box-shadow: var(--dpk-focus);
      border-radius: 4px;
    }

    .fm-action-kind {
      flex: none;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--dpk-paper-sunken);
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 9.5px;
    }

    .fm-action-summary {
      margin: 0;
      color: var(--dpk-ink-soft);
      font-size: 11.5px;
      line-height: 1.5;
    }

    .fm-access-list {
      display: grid;
      gap: 3px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .fm-access-row {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: baseline;
      gap: 6px;
      font-size: 11px;
      line-height: 1.5;
    }

    .fm-access-badge {
      flex: none;
      padding: 0 5px;
      border-radius: 4px;
      font-family: var(--dpk-mono);
      font-size: 9px;
      font-weight: 700;
      white-space: nowrap;
    }

    .fm-access-badge[data-access='R'] {
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }

    .fm-access-badge[data-access='W'] {
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }

    .fm-access-badge[data-access='RW'] {
      background: var(--dpk-violet-soft);
      color: var(--dpk-violet);
    }

    .fm-access-target {
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 10px;
    }

    .fm-access-label {
      overflow-wrap: anywhere;
    }

    /* --------------------------------------------------------------- states */

    .fm-source {
      margin: 0 0 12px;
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 11.5px;
    }

    .fm-machines {
      display: grid;
      gap: 24px;
    }

    .fm-machine {
      display: grid;
      gap: 8px;
      min-width: 0;
    }

    .fm-machine-name {
      margin: 0;
      font-family: var(--dpk-display);
      font-size: 15px;
      font-weight: 650;
    }

    .fm-machine-derive {
      margin: 0;
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 11.5px;
    }

    .fm-machine dpk-board-state-diagram {
      display: block;
      min-width: 0;
    }

    .fm-machine-meta {
      display: grid;
      grid-template-columns: max-content minmax(0, 1fr);
      gap: 3px 12px;
      margin: 0;
      font-size: 12px;
    }

    .fm-machine-meta dt {
      color: var(--dpk-ink-soft);
    }

    .fm-machine-meta dd {
      display: flex;
      flex-wrap: wrap;
      gap: 3px 10px;
      margin: 0;
    }

    .fm-machine-meta code {
      font-family: var(--dpk-mono);
      font-size: 11px;
    }

    .fm-stateless {
      display: grid;
      gap: 6px;
      margin-top: 4px;
    }

    .fm-stateless-label {
      color: var(--dpk-ink-soft);
      font-size: 12px;
      font-weight: 650;
    }

    .fm-stateless ul {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 4px;
    }

    /* A stateless variable is still commentable: the var anchor rides on its row. */
    .fm-stateless li {
      display: flex;
      align-items: baseline;
      gap: 8px;
      padding: 3px 8px;
      border-radius: var(--dpk-radius-xs);
      background: var(--dpk-paper-sunken);
      font-size: 12px;
    }

    .fm-stateless code {
      font-family: var(--dpk-mono);
      color: var(--dpk-ink-soft);
      font-size: 11px;
    }

    /* ----------------------------------------------------------------- code */

    .fm-code {
      display: grid;
      gap: 10px;
    }

    /* ------------------------------------------------------------- notices */

    .fm-notice,
    .fm-empty {
      margin: 0;
      padding: 12px 14px;
      border-radius: var(--dpk-radius);
      font-size: 12.5px;
    }

    .fm-notice {
      background: var(--dpk-danger-soft);
      color: var(--dpk-danger);
    }

    .fm-empty {
      color: var(--dpk-ink-faint);
      text-align: center;
    }

    /* The comment popover, drawn in the board's own shadow root. */
    .comment-target {
      font-size: 12px;
      overflow-wrap: anywhere;
    }

    .comment-error {
      margin: 0;
      font-size: 11px;
      color: var(--dpk-accent);
    }
  `,
];
