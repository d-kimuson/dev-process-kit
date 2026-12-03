import { css } from 'lit';

import { controlAtom } from '../../components/atoms/render/controls';
import { controls, popoverSurface, tokens } from '../../core/theme-styles';
import { chromeStyles } from '../base/styles';

/**
 * The formal model diagram. The Model pane is a pan/zoom canvas: one framed
 * column of model cards per Bounded Context, the cross-model invariants in a
 * band under them, and the Actions drawer docked over the canvas's right edge.
 * The State-diagram and Code panes read in the panel's flow.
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
      color: var(--dpk-ink);
      font-family: var(--dpk-body);
    }

    :host([data-dpk-page-content]) {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
    }

    .qc-root {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      width: 100%;
      color: var(--dpk-ink);
      font-family: var(--dpk-body);
      font-size: 12.5px;
      line-height: 1.5;
    }

    :host([data-dpk-page-content]) .qc-root {
      flex: 1;
      min-height: 0;
      height: 100%;
    }

    .qc-root [hidden] {
      display: none !important;
    }

    .qc-panel {
      flex: 1 1 auto;
      min-height: 0;
      --dpk-dialog-panel-padding: 0;
    }

    /* The same sizing knob as the other canvas boards; the panel may be resized vertically. */
    .qc-root[data-pane='model'] .qc-panel {
      --dpk-dialog-panel-height: var(--diagram-height, 640px);
      --dpk-dialog-panel-min-height: 260px;
    }

    :host([data-dpk-page-content]) .qc-panel {
      --dpk-dialog-panel-height: 100%;
    }

    :host([data-dpk-page-content]) .qc-panel {
      --dpk-dialog-panel-radius: 0;
    }

    /* The control row: the filter on the left, the pane switch pinned to the right end. */
    .fm-toolbar {
      display: flex;
      align-items: center;
      gap: 8px 12px;
      min-height: 48px;
      padding: 6px 12px;
      box-sizing: border-box;
    }

    .fm-toolbar-filter {
      flex: 1 1 auto;
      min-width: 0;
    }

    .fm-toolbar-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: none;
      margin-left: auto;
    }

    .fm-panes {
      flex: none;
    }

    .fm-pane {
      padding: 14px 16px 20px;
    }

    @media (max-width: 640px) {
      .fm-toolbar {
        flex-wrap: wrap;
      }

      .qc-search input {
        width: 140px;
      }
    }

    .qc-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .qc-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .qc-search {
      display: flex;
      align-items: center;
      gap: 5px;
      color: var(--dpk-ink-faint);
    }
    .qc-search input {
      width: 208px;
      height: 26px;
      min-height: 26px;
      padding: 0 8px;
      font-size: 11.5px;
    }
    .qc-search input::placeholder {
      color: var(--dpk-ink-faint);
    }
    .qc-search svg {
      width: 12px;
      height: 12px;
      flex-shrink: 0;
    }
    .qc-toggle,
    .qc-btn {
      appearance: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 26px;
      padding: 0 9px;
      border: 1px solid var(--dpk-rule);
      border-radius: 999px;
      background: var(--dpk-paper-sunken);
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-body);
      font-size: 11.5px;
      font-weight: 550;
      line-height: 1;
      cursor: pointer;
      white-space: nowrap;
      transition:
      border-color 120ms var(--dpk-ease),
      background 120ms var(--dpk-ease),
      color 120ms var(--dpk-ease);
    }
    .qc-toggle:hover,
    .qc-btn:hover {
      border-color: var(--dpk-rule-strong);
      color: var(--dpk-ink);
      background: var(--dpk-paper-raised);
    }
    .qc-toggle[aria-pressed='true'] {
      border-color: color-mix(in srgb, var(--dpk-accent) 45%, transparent);
      background: var(--dpk-accent-soft);
      color: var(--dpk-accent);
    }
    .qc-toggle[data-tone='amber'][aria-pressed='true'] {
      border-color: color-mix(in srgb, var(--dpk-amber) 45%, transparent);
      background: var(--dpk-amber-soft);
      color: var(--dpk-amber);
    }
    .qc-toggle[data-tone='green'][aria-pressed='true'] {
      border-color: color-mix(in srgb, var(--dpk-green) 45%, transparent);
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }
    .qc-btn {
      border-radius: var(--dpk-radius-sm);
    }
    .qc-btn--danger {
      border-color: color-mix(in srgb, var(--dpk-danger) 42%, transparent);
      background: var(--dpk-danger-soft);
      color: var(--dpk-danger);
    }
    .qc-btn svg,
    .qc-drawer-toggle svg {
      width: 12px;
      height: 12px;
      flex-shrink: 0;
    }
    .qc-seg {
      display: inline-flex;
      gap: 2px;
      padding: 2px;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius-sm);
      background: var(--dpk-paper-sunken);
    }
    .qc-seg button {
      appearance: none;
      border: 0;
      background: transparent;
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-body);
      font-size: 11px;
      font-weight: 550;
      line-height: 1;
      padding: 4px 8px;
      border-radius: var(--dpk-radius-xs);
      cursor: pointer;
      white-space: nowrap;
      transition:
      background 120ms var(--dpk-ease),
      color 120ms var(--dpk-ease);
    }
    .qc-seg button:hover {
      color: var(--dpk-ink);
    }
    .qc-seg button[aria-pressed='true'] {
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink);
      box-shadow: var(--dpk-shadow-xs);
    }
    .qc-seg button[aria-pressed='true'][data-tone='diff'] {
      color: var(--dpk-amber);
    }
    .qc-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border: 1px solid var(--dpk-rule);
      border-radius: 999px;
      background: var(--dpk-paper-sunken);
      color: var(--dpk-ink-soft);
      font-size: 10.5px;
      font-weight: 600;
      line-height: 1.35;
      white-space: nowrap;
    }
    .qc-chip--mono {
      font-family: var(--dpk-mono);
      font-weight: 550;
    }
    .qc-chip--faint {
      background: transparent;
      color: var(--dpk-ink-faint);
      font-weight: 500;
    }
    .qc-chip--blue {
      border-color: color-mix(in srgb, var(--dpk-blue) 34%, transparent);
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }
    .qc-chip--green {
      border-color: color-mix(in srgb, var(--dpk-green) 36%, transparent);
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }
    .qc-chip--amber {
      border-color: color-mix(in srgb, var(--dpk-amber) 38%, transparent);
      background: var(--dpk-amber-soft);
      color: var(--dpk-amber);
    }
    .qc-chip--violet {
      border-color: color-mix(in srgb, var(--dpk-violet) 36%, transparent);
      background: var(--dpk-violet-soft);
      color: var(--dpk-violet);
    }
    .qc-chip--danger {
      border-color: color-mix(in srgb, var(--dpk-danger) 38%, transparent);
      background: var(--dpk-danger-soft);
      color: var(--dpk-danger);
    }
    .qc-tagbar {
      display: block;
      padding: 7px 12px;
      border-bottom: 1px solid var(--dpk-rule);
      background: var(--dpk-paper);
    }
    .qc-root dpk-tag-filter {
      display: block;
      min-width: 0;
      font-size: 11.5px;
    }
    .qc-world {
      position: relative;
      width: 100%;
      height: 100%;
    }
    .qc-bc {
      position: absolute;
      box-sizing: border-box;
      border: 1.5px solid color-mix(in srgb, var(--dpk-ink-faint) 35%, transparent);
      border-radius: var(--dpk-radius);
      background: color-mix(in srgb, var(--dpk-paper-inset) 35%, transparent);
      pointer-events: none;
      transition: opacity 160ms var(--dpk-ease);
    }
    .qc-bc-label {
      position: absolute;
      left: 12px;
      top: 6px;
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--dpk-paper-inset);
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 10.5px;
      font-weight: 600;
      white-space: nowrap;
      transform-origin: top left;
      transform: scale(clamp(1, calc(1 / var(--dpk-zoom-scale, 1)), 1.7));
    }
    .qc-bc-label b {
      font-weight: 700;
      color: var(--dpk-ink);
    }
    .qc-bc-label span {
      font-family: var(--dpk-body);
      font-weight: 500;
      color: var(--dpk-ink-faint);
      margin-left: 5px;
    }
    .qc-cross-band {
      position: absolute;
      box-sizing: border-box;
      padding: 52px 10px 10px;
      border: 1.5px dashed color-mix(in srgb, var(--dpk-amber) 38%, transparent);
      border-radius: var(--dpk-radius);
      background: color-mix(in srgb, var(--dpk-amber-soft) 24%, transparent);
    }
    .qc-cross-label {
      position: absolute;
      left: 12px;
      top: 6px;
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--dpk-paper-inset);
      color: var(--dpk-amber);
      font-family: var(--dpk-mono);
      font-size: 10.5px;
      font-weight: 600;
      white-space: nowrap;
      transform-origin: top left;
      transform: scale(clamp(1, calc(1 / var(--dpk-zoom-scale, 1)), 1.7));
    }
    .qc-cross-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 8px;
    }
    .qc-card {
      position: absolute;
      width: 300px;
      box-sizing: border-box;
      border: 1px solid var(--dpk-rule-strong);
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-sm);
      overflow: hidden;
      cursor: pointer;
      transition:
      opacity 160ms var(--dpk-ease),
      box-shadow 160ms var(--dpk-ease),
      border-color 160ms var(--dpk-ease);
    }
    .qc-card:hover {
      border-color: color-mix(in srgb, var(--dpk-ink-faint) 70%, var(--dpk-rule-strong));
    }
    .qc-card.is-active {
      box-shadow:
      inset 0 0 0 1.5px var(--dpk-accent),
      var(--dpk-shadow-sm),
      0 0 0 3px color-mix(in srgb, var(--dpk-accent) 24%, transparent);
    }
    .qc-card.is-related {
      box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--dpk-accent) 55%, transparent),
      var(--dpk-shadow-sm);
    }
    .qc-card.is-search-hit {
      box-shadow:
      inset 0 0 0 1.5px color-mix(in srgb, var(--dpk-blue) 70%, transparent),
      var(--dpk-shadow-sm);
    }
    .qc-card.is-label-hit {
      box-shadow:
      inset 0 0 0 1.5px color-mix(in srgb, var(--dpk-ink-faint) 55%, transparent),
      var(--dpk-shadow-sm);
    }
    .qc-card-head {
      padding: 6px 9px 5px;
      border-bottom: 1px solid var(--dpk-rule);
      background: color-mix(in srgb, var(--dpk-paper-inset) 60%, var(--dpk-paper-raised));
    }
    .qc-head-top {
      display: flex;
      align-items: center;
      gap: 5px;
      height: 18px;
      min-width: 0;
    }
    .qc-model-icon {
      width: 13px;
      height: 13px;
      color: var(--dpk-accent);
      flex-shrink: 0;
    }
    .qc-model-name {
      font-family: var(--dpk-mono);
      font-size: 12.5px;
      font-weight: 700;
      color: var(--dpk-ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .qc-model-jp {
      font-size: 10.5px;
      color: var(--dpk-ink-soft);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .qc-head-gw {
      margin-left: auto;
    }
    .qc-head-sub {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      height: 20px;
      margin-top: 2px;
      min-width: 0;
    }
    .qc-sig {
      min-width: 0;
      padding: 1px 6px;
      border: 1px solid var(--dpk-rule);
      border-radius: 999px;
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 9.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 0 1 auto;
    }
    .qc-unchanged {
      display: inline-flex;
      align-items: center;
      height: 18px;
      padding: 0 6px;
      box-sizing: border-box;
      border: 1px dashed var(--dpk-rule-strong);
      border-radius: 999px;
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 9px;
      font-weight: 600;
      white-space: nowrap;
      visibility: hidden;
      flex-shrink: 0;
    }
    .qc-unchanged.is-on {
      visibility: visible;
    }
    .qc-fields {
      list-style: none;
      margin: 0;
      padding: 3px 0;
    }
    .qc-field {
      display: grid;
      grid-template-columns: 11px minmax(0, 1fr) auto 38px;
      align-items: center;
      gap: 4px;
      height: 22px;
      margin: 0 4px;
      padding: 0 6px;
      border-radius: 4px;
      font-size: 11.5px;
      transition: background 120ms var(--dpk-ease), box-shadow 120ms var(--dpk-ease);
    }
    .qc-root .qc-field {
      grid-template-columns: minmax(0, 1fr) auto 38px;
    }
    .qc-card.has-diff .qc-field {
      grid-template-columns: 11px minmax(0, 1fr) auto 38px;
    }
    .qc-card:not(.has-diff) .qc-field-mark {
      display: none;
    }
    .qc-field-mark {
      width: 11px;
      font-family: var(--dpk-mono);
      font-size: 10.5px;
      font-weight: 700;
      text-align: center;
    }
    .qc-field:hover {
      background: var(--dpk-paper-sunken);
    }
    .qc-field-main {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    .qc-field-name {
      font-family: var(--dpk-mono);
      font-weight: 550;
      color: var(--dpk-ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .qc-tag {
      padding: 1px 4px;
      border-radius: 4px;
      font-family: var(--dpk-mono);
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.02em;
      flex-shrink: 0;
    }
    .qc-tag--key {
      background: var(--dpk-amber-soft);
      color: var(--dpk-amber);
    }
    .qc-tag--ref {
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }
    .qc-field-type {
      max-width: 118px;
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 10px;
      text-align: right;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .qc-field-type del {
      color: var(--dpk-danger);
      text-decoration: line-through;
    }
    .qc-field-type ins {
      color: var(--dpk-green);
      text-decoration: none;
    }
    .qc-gw {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 38px;
      height: 18px;
      box-sizing: border-box;
      border: 1px solid transparent;
      border-radius: 999px;
      font-family: var(--dpk-mono);
      font-size: 9px;
      font-weight: 700;
      line-height: 1;
      visibility: hidden;
      flex-shrink: 0;
    }
    .qc-gw.is-r {
      visibility: visible;
      border-color: color-mix(in srgb, var(--dpk-blue) 38%, transparent);
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }
    .qc-gw.is-w {
      visibility: visible;
      border-color: color-mix(in srgb, var(--dpk-green) 42%, transparent);
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }
    .qc-gw.is-rw {
      visibility: visible;
      border-color: color-mix(in srgb, var(--dpk-violet) 44%, transparent);
      background: var(--dpk-violet-soft);
      color: var(--dpk-violet);
    }
    .qc-field.is-r {
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dpk-blue) 45%, transparent);
    }
    .qc-field.is-w {
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dpk-green) 48%, transparent);
    }
    .qc-field.is-rw {
      box-shadow: inset 0 0 0 1.2px color-mix(in srgb, var(--dpk-violet) 55%, transparent);
    }
    .qc-field.is-field-active {
      box-shadow: inset 0 0 0 1.5px var(--dpk-accent);
    }
    .qc-field.is-inv-ref {
      box-shadow: inset 0 0 0 1.2px color-mix(in srgb, var(--dpk-amber) 55%, transparent);
    }
    .qc-field.is-search-hit {
      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--dpk-blue) 65%, transparent);
    }
    .qc-invs {
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 4px 6px 5px;
      border-top: 1px solid var(--dpk-rule);
      background: color-mix(in srgb, var(--dpk-amber-soft) 26%, var(--dpk-paper-sunken));
    }
    .qc-invs-label {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 0 3px;
      color: var(--dpk-amber);
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .qc-inv-icon {
      width: 10px;
      height: 10px;
      flex-shrink: 0;
    }
    .qc-inv {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 2px 5px;
      border: 1px solid transparent;
      border-radius: var(--dpk-radius-xs);
      background: color-mix(in srgb, var(--dpk-paper-raised) 78%, transparent);
      cursor: pointer;
      transition:
      border-color 120ms var(--dpk-ease),
      box-shadow 120ms var(--dpk-ease);
    }
    .qc-inv:hover {
      border-color: color-mix(in srgb, var(--dpk-amber) 45%, transparent);
    }
    .qc-inv.is-active {
      box-shadow: 0 0 0 1.5px var(--dpk-accent);
    }
    .qc-inv.is-inv-hit {
      border-color: color-mix(in srgb, var(--dpk-amber) 70%, transparent);
      background: color-mix(in srgb, var(--dpk-amber-soft) 60%, var(--dpk-paper-raised));
    }
    .qc-inv.is-search-hit {
      box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--dpk-blue) 65%, transparent);
    }
    .qc-inv-top {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    .qc-inv-title {
      flex: 1 1 auto;
      min-width: 0;
      color: var(--dpk-ink);
      font-size: 9.5px;
      line-height: 1.3;
    }
    .qc-status {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 1px 5px;
      border-radius: 999px;
      font-family: var(--dpk-mono);
      font-size: 8.5px;
      font-weight: 700;
      line-height: 1.4;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .qc-status del {
      opacity: 0.65;
      text-decoration: line-through;
    }
    .qc-status--verified {
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }
    .qc-status--bounded {
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }
    .qc-status--planned {
      background: var(--dpk-amber-soft);
      color: var(--dpk-amber);
    }
    .qc-inv-expr {
      padding: 2px 5px;
      border-radius: 4px;
      background: var(--dpk-paper-inset);
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 9px;
      line-height: 1.45;
      word-break: break-word;
    }
    .qc-root[data-show-expr='false'] .qc-expr {
      display: none;
    }
    .qc-bound {
      align-self: flex-start;
      padding: 1px 5px;
      border: 1px solid color-mix(in srgb, var(--dpk-blue) 28%, transparent);
      border-radius: var(--dpk-radius-xs);
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
      font-family: var(--dpk-mono);
      font-size: 8.5px;
      line-height: 1.4;
      word-break: break-word;
    }
    .qc-cross-card {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      padding: 6px 8px;
      border: 1px solid color-mix(in srgb, var(--dpk-amber) 38%, var(--dpk-rule));
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-xs);
      cursor: pointer;
      transition:
      border-color 120ms var(--dpk-ease),
      box-shadow 120ms var(--dpk-ease),
      opacity 160ms var(--dpk-ease);
    }
    .qc-cross-card.is-active {
      box-shadow: inset 0 0 0 1.5px var(--dpk-accent);
    }
    .qc-cross-card.is-inv-hit {
      border-color: color-mix(in srgb, var(--dpk-amber) 75%, transparent);
      background: color-mix(in srgb, var(--dpk-amber-soft) 45%, var(--dpk-paper-raised));
    }
    .qc-cross-card.is-search-hit {
      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--dpk-blue) 70%, transparent);
    }
    .qc-cross-id {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      color: var(--dpk-amber);
      font-family: var(--dpk-mono);
      font-size: 10px;
      font-weight: 700;
      flex-wrap: wrap;
      overflow-wrap: break-word;
    }
    .qc-cross-id > span:not(.qc-status) {
      min-width: 0;
      flex: 0 1 auto;
    }
    .qc-cross-title {
      color: var(--dpk-ink);
      font-size: 10.5px;
      font-weight: 600;
      line-height: 1.4;
    }
    .qc-cross-refs {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
    }
    .qc-cross-ref {
      padding: 1px 4px;
      border-radius: 4px;
      background: var(--dpk-paper-sunken);
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 8.5px;
      white-space: nowrap;
    }
    .qc-overlay {
      display: contents;
    }
    .qc-legend {
      position: absolute;
      left: 12px;
      bottom: 14px;
      z-index: 2;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      max-width: calc(100% - 260px);
      padding: 4px 8px;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius-xs);
      background: var(--dpk-glass);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      box-shadow: var(--dpk-shadow-xs);
      color: var(--dpk-ink-faint);
      font-size: 9.5px;
      pointer-events: none;
    }
    .qc-panel.has-drawer .qc-legend {
      max-width: calc(100% - var(--qc-drawer-w, 400px) - 260px);
    }
    .qc-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
    .qc-drawer {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 3;
      display: flex;
      flex-direction: column;
      width: var(--qc-drawer-w, 400px);
      max-width: 100%;
      box-sizing: border-box;
      border-radius: 0;
      border-left: 1px solid var(--dpk-rule);
      background: var(--dpk-paper-raised);
    }
    .qc-drawer-resize {
      position: absolute;
      top: 0;
      bottom: 0;
      left: -4px;
      z-index: 4;
      width: 9px;
      border: 0;
      padding: 0;
      background: transparent;
      cursor: ew-resize;
      touch-action: none;
      outline: none;
    }
    .qc-drawer-resize::before {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      width: 2px;
      transform: translateX(-50%);
      background: transparent;
      transition: background 120ms var(--dpk-ease);
    }
    .qc-drawer-resize:hover::before,
    .qc-drawer-resize:focus-visible::before,
    .qc-drawer-resize.is-dragging::before {
      background: var(--dpk-accent);
    }
    .qc-drawer-resize:focus-visible::before {
      width: 3px;
    }
    .qc-drawer-head {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px 10px;
      flex-shrink: 0;
      padding: 10px 14px;
      border-bottom: 1px solid var(--dpk-rule);
      border-radius: 0;
      background: var(--dpk-paper-sunken);
    }
    .qc-drawer-title {
      font-size: 11px;
      font-weight: 700;
      color: var(--dpk-ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .qc-drawer-head .qc-params-toggle {
      margin-left: auto;
    }
    .qc-drawer-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius-xs);
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink-faint);
      cursor: pointer;
    }
    .qc-drawer-close:hover {
      border-color: var(--dpk-rule-strong);
      background: var(--dpk-paper-sunken);
      color: var(--dpk-ink);
    }
    .qc-drawer-close:focus-visible {
      outline: 2px solid var(--dpk-accent);
      outline-offset: 1px;
    }
    .qc-panel.has-drawer::part(controls) {
      right: calc(var(--qc-drawer-w, 400px) + 12px);
      left: auto;
      transform: none;
    }
    .qc-panel.has-drawer[maximized]::part(controls) {
      right: calc(var(--qc-drawer-w, 400px) + 12px);
      left: auto;
      transform: none;
    }
    .qc-controls {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .qc-controls .qc-toggle,
    .qc-controls .qc-btn {
      height: 28px;
      padding: 0 8px;
      border: 0;
      border-radius: var(--dpk-radius-sm);
      background: transparent;
      color: var(--dpk-ink-soft);
      font-size: 10.5px;
      font-weight: 600;
    }
    .qc-controls .qc-toggle:hover,
    .qc-controls .qc-btn:hover {
      background: var(--dpk-paper-inset);
      border: 0;
      color: var(--dpk-ink);
    }
    .qc-controls .qc-toggle[aria-pressed='true'] {
      background: var(--dpk-accent-soft);
      color: var(--dpk-accent);
    }
    .qc-controls .qc-toggle[data-tone='amber'][aria-pressed='true'] {
      background: var(--dpk-amber-soft);
      color: var(--dpk-amber);
    }
    .qc-controls .qc-btn--danger {
      background: transparent;
      color: var(--dpk-danger);
    }
    .qc-controls .qc-btn--danger:hover {
      background: var(--dpk-danger-soft);
      color: var(--dpk-danger);
    }
    .qc-right-body {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }
    .qc-action-list-wrap {
      flex: 1 1 auto;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow-x: hidden;
      overflow-y: auto;
      overscroll-behavior: contain;
      background: var(--dpk-paper);
    }
    .qc-action-list {
      display: flex;
      flex-direction: column;
      width: 100%;
      min-width: 0;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .qc-action-row {
      position: relative;
      min-width: 0;
      border-bottom: 1px solid var(--dpk-rule);
    }
    .qc-action-detail-btn {
      position: absolute;
      top: 8px;
      right: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: var(--dpk-radius-xs);
      background: transparent;
      color: var(--dpk-ink-faint);
      cursor: pointer;
      transition:
      color 120ms var(--dpk-ease),
      border-color 120ms var(--dpk-ease),
      background 120ms var(--dpk-ease);
    }
    .qc-action-detail-btn:hover {
      border-color: var(--dpk-rule);
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink);
    }
    .qc-action-detail-btn:focus-visible {
      outline: 2px solid var(--dpk-accent);
      outline-offset: 1px;
    }
    .qc-action-detail-btn[aria-expanded='true'] {
      border-color: color-mix(in srgb, var(--dpk-accent) 45%, transparent);
      background: var(--dpk-accent-soft);
      color: var(--dpk-accent);
    }
    .qc-action-row:where(:hover) .qc-action-item {
      background: var(--dpk-paper-sunken);
    }
    .qc-action-row:last-child {
      border-bottom: 0;
    }
    .qc-action-item {
      appearance: none;
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
      width: 100%;
      box-sizing: border-box;
      margin: 0;
      padding: 10px 34px 10px 14px;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--dpk-ink);
      font-family: var(--dpk-body);
      font-size: 11px;
      text-align: left;
      cursor: pointer;
      transition:
      background 120ms var(--dpk-ease),
      opacity 140ms var(--dpk-ease),
      box-shadow 120ms var(--dpk-ease);
    }
    .qc-action-item:hover,
    .qc-action-item.is-active {
      background: var(--dpk-paper-sunken);
    }
    .qc-action-item.is-locked {
      background: var(--dpk-accent-soft);
      box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--dpk-accent) 60%, transparent);
    }
    .qc-action-item.is-search {
      box-shadow: inset 0 0 0 1.2px color-mix(in srgb, var(--dpk-blue) 50%, transparent);
    }
    .qc-action-item.is-erd-hit {
      background: color-mix(in srgb, var(--dpk-accent-soft) 55%, transparent);
      box-shadow: inset 0 0 0 1.2px color-mix(in srgb, var(--dpk-accent) 45%, transparent);
    }
    .qc-action-item.is-dimmed {
      opacity: 0.38;
    }
    .qc-action-head {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }
    .qc-action-name {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--dpk-ink);
      font-family: var(--dpk-mono);
      font-size: 10.5px;
      font-weight: 650;
    }
    .qc-action-item[data-status='removed'] .qc-action-name {
      text-decoration: line-through;
      color: var(--dpk-ink-soft);
    }
    .qc-action-summary {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--dpk-ink-faint);
      font-size: 9px;
      line-height: 1.3;
    }
    .qc-action-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
      min-width: 0;
    }
    .qc-mchip {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      max-width: 100%;
      padding: 1px 6px;
      border: 1px solid var(--dpk-rule);
      border-radius: 999px;
      background: var(--dpk-paper-sunken);
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 9px;
      font-weight: 600;
      line-height: 1.5;
      white-space: nowrap;
    }
    .qc-mchip--r {
      border-color: color-mix(in srgb, var(--dpk-blue) 32%, transparent);
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }
    .qc-mchip--w {
      border-color: color-mix(in srgb, var(--dpk-green) 34%, transparent);
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }
    .qc-mchip--rw {
      border-color: color-mix(in srgb, var(--dpk-violet) 34%, transparent);
      background: var(--dpk-violet-soft);
      color: var(--dpk-violet);
    }
    .qc-mchip-kind {
      font-weight: 750;
      letter-spacing: 0.02em;
    }
    .qc-mchip.is-bc-focus {
      border-color: currentColor;
      box-shadow: 0 0 0 1px color-mix(in srgb, currentColor 45%, transparent);
    }
    .qc-mchip-mark {
      font-weight: 750;
    }
    .qc-kind {
      padding: 0 4px;
      border-radius: 999px;
      background: var(--dpk-paper-sunken);
      border: 1px solid var(--dpk-rule);
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 8px;
      font-weight: 700;
      line-height: 1.5;
      flex-shrink: 0;
    }
    .qc-kind.is-async {
      border-color: color-mix(in srgb, var(--dpk-violet) 35%, transparent);
      background: var(--dpk-violet-soft);
      color: var(--dpk-violet);
    }
    .qc-kind.is-init {
      border-color: color-mix(in srgb, var(--dpk-blue) 35%, transparent);
      background: var(--dpk-blue-soft);
      color: var(--dpk-blue);
    }
    .qc-tooltip {
      position: absolute;
      top: 12px;
      right: 12px;
      z-index: 6;
      box-sizing: border-box;
      width: calc(var(--qc-drawer-w, 400px) - 24px);
      max-width: calc(var(--qc-drawer-w, 400px) - 24px);
      max-height: calc(100% - 76px);
      overflow-x: hidden;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 0;
      border: 1px solid var(--dpk-rule-strong);
      border-radius: var(--dpk-radius);
      background: var(--dpk-paper-raised);
      box-shadow: var(--dpk-bevel), var(--dpk-shadow-lg);
      color: var(--dpk-ink);
      animation: qc-detail-in 150ms var(--dpk-ease-out);
    }
    @keyframes qc-detail-in {
    from {
    opacity: 0;
    transform: translateY(-3px) scale(0.985);
    }
    to {
    opacity: 1;
    transform: none;
    }
    }
    @media (prefers-reduced-motion: reduce) {
      .qc-tooltip {
        animation: none;
      }
    }
    .qc-tooltip-bar {
      position: sticky;
      top: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 8px 7px 16px;
      border-bottom: 1px solid var(--dpk-rule);
      border-radius: calc(var(--dpk-radius) - 1px) calc(var(--dpk-radius) - 1px) 0 0;
      background: var(--dpk-paper-sunken);
    }
    .qc-tooltip-bar-label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--dpk-ink-soft);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.05em;
    }
    .qc-detail-caret {
      position: absolute;
      z-index: 5;
      width: 10px;
      height: 10px;
      border: 1px solid var(--dpk-rule-strong);
      pointer-events: none;
      transform: translate(-50%, 0) rotate(45deg);
    }
    .qc-detail-caret[data-side='up'] {
      border-right: 0;
      border-bottom: 0;
      border-radius: 2px 0 0 0;
      background: var(--dpk-paper-sunken);
    }
    .qc-detail-caret[data-side='down'] {
      border-left: 0;
      border-top: 0;
      border-radius: 0 0 2px 0;
      background: var(--dpk-paper-raised);
    }
    font-family: var(--dpk-body);
    pointer-events: auto;
    }
    .qc-tooltip-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      margin-bottom: 6px;
    }
    .qc-tooltip-close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 1px solid var(--dpk-rule);
      border-radius: var(--dpk-radius-xs);
      background: var(--dpk-paper-raised);
      color: var(--dpk-ink-faint);
      cursor: pointer;
      transition:
      color 120ms var(--dpk-ease),
      border-color 120ms var(--dpk-ease),
      background 120ms var(--dpk-ease);
    }
    .qc-tooltip-close:hover {
      border-color: var(--dpk-rule-strong);
      background: var(--dpk-paper-sunken);
      color: var(--dpk-ink);
    }
    .qc-tooltip-close:focus-visible {
      outline: 2px solid var(--dpk-accent);
      outline-offset: 1px;
    }
    .qc-tooltip-body {
      padding: 12px 16px 14px;
    }
    .qc-tooltip-name {
      flex: 1 1 100%;
      min-width: 0;
      color: var(--dpk-ink);
      font-family: var(--dpk-mono);
      font-size: 13px;
      font-weight: 650;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }
    .qc-tooltip-chips {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }
    .qc-tooltip-summary {
      margin: 0 0 10px;
      color: var(--dpk-ink-soft);
      font-size: 12px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
    .qc-tooltip-meta {
      margin: 0;
      color: var(--dpk-ink-faint);
      font-size: 11px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
    .qc-tooltip-section {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid var(--dpk-rule);
    }
    .qc-tooltip-label {
      margin-bottom: 6px;
      color: var(--dpk-ink-soft);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .qc-tooltip-label.is-read {
      color: var(--dpk-blue);
    }
    .qc-tooltip-label.is-write {
      color: var(--dpk-green);
    }
    .qc-tooltip-items {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .qc-tooltip-item {
      display: block;
      padding: 5px 8px;
      border-radius: var(--dpk-radius-xs);
      background: transparent;
    }
    .qc-tooltip-line {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 3px 8px;
      min-width: 0;
    }
    .qc-tooltip-text {
      flex: 1 1 140px;
      min-width: 0;
      color: var(--dpk-ink);
      font-size: 12px;
      line-height: 1.45;
      overflow-wrap: anywhere;
    }
    .qc-tooltip-text del {
      color: var(--dpk-danger);
      text-decoration: line-through;
    }
    .qc-tooltip-text ins {
      color: var(--dpk-ink);
      text-decoration: none;
    }
    .qc-tooltip-arrow {
      flex-shrink: 0;
      color: var(--dpk-ink-faint);
      font-size: 10.5px;
    }
    .qc-tooltip-target {
      flex: 0 1 auto;
      min-width: 0;
      margin-left: auto;
      color: var(--dpk-ink-faint);
      font-family: var(--dpk-mono);
      font-size: 10px;
      line-height: 1.5;
      overflow-wrap: anywhere;
    }
    .qc-tooltip-target code {
      font: inherit;
    }
    .qc-tooltip-expr {
      display: block;
      margin-top: 3px;
      padding: 2px 5px;
      border-radius: 4px;
      background: var(--dpk-paper-inset);
      color: var(--dpk-ink-soft);
      font-family: var(--dpk-mono);
      font-size: 9px;
      line-height: 1.45;
      overflow-wrap: anywhere;
    }
    .qc-tooltip-expr del {
      color: var(--dpk-danger);
      text-decoration: line-through;
    }
    .qc-tooltip-expr ins {
      color: var(--dpk-green);
      text-decoration: none;
    }
    .qc-tooltip-empty {
      padding: 2px 8px;
      color: var(--dpk-ink-faint);
      font-size: 11px;
    }
    .qc-count-add {
      color: var(--dpk-green);
      font-weight: 700;
    }
    .qc-count-del {
      color: var(--dpk-danger);
      font-weight: 700;
    }
    .qc-count-chg {
      color: var(--dpk-amber);
      font-weight: 700;
    }
    .qc-count-same {
      color: var(--dpk-ink-faint);
      font-weight: 600;
    }
    .qc-cross-id .qc-status {
      margin-left: auto;
    }
    .qc-tooltip-expr code {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .qc-stat {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
    }
    .qc-cross-id .qc-status {
      flex-shrink: 0;
    }
    .qc-cross-title {
      overflow-wrap: break-word;
    }
    .qc-field-sum { list-style: none; margin: 0 4px 3px 23px; padding: 0 6px 0 0;
    }
    .qc-sum { border-left: 1px solid var(--dpk-rule); padding-left: 6px;
    }
    .qc-sum-variant { padding: 3px 0;
    }
    .qc-sum-variant + .qc-sum-variant { border-top: 1px dashed var(--dpk-rule);
    }
    .qc-sum-head { display: flex; align-items: baseline; gap: 5px; min-width: 0; font-family: var(--dpk-mono); font-size: 10.5px;
    }
    .qc-sum-bar { color: var(--dpk-ink-faint); font-family: var(--dpk-mono); font-weight: 700;
    }
    .qc-sum-tag { color: var(--dpk-violet); font-weight: 700;
    }
    .qc-sum-type { color: var(--dpk-ink-faint); font-size: 10px; overflow-wrap: anywhere;
    }
    .qc-sum-fields { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 8px; row-gap: 1px; margin: 2px 0 0 12px; font-family: var(--dpk-mono); font-size: 10px;
    }
    .qc-sum-fields dt { color: var(--dpk-ink-soft);
    }
    .qc-sum-fields dd { margin: 0; color: var(--dpk-ink-faint); text-align: right; overflow-wrap: anywhere;
    }
    .qc-enum { display: inline-flex; flex-wrap: wrap; align-items: baseline; justify-content: flex-end; gap: 1px 4px; font-family: var(--dpk-mono); font-size: 9.5px;
    }
    .qc-field-sum > .qc-enum { display: flex; justify-content: flex-start;
    }
    .qc-sum-fields dd .qc-enum { display: flex;
    }
    .qc-enum-tag { color: var(--dpk-violet);
    }
    .qc-variants { list-style: none; display: flex; flex-direction: column; gap: 8px; margin: 6px 8px 8px; padding: 0;
    }
    .qc-variant { border: 1px solid color-mix(in srgb, var(--dpk-violet) 45%, transparent); border-radius: 6px; overflow: hidden; background: var(--dpk-paper-raised);
    }
    .qc-variant-head { display: flex; align-items: center; gap: 6px; padding: 3px 8px; background: var(--dpk-violet-soft); border-bottom: 1px solid color-mix(in srgb, var(--dpk-violet) 30%, transparent); font-family: var(--dpk-mono); font-size: 11.5px;
    }
    .qc-variant-head .qc-sum-bar { display: none;
    }
    .qc-variant-tag { color: var(--dpk-violet); font-weight: 700; font-family: var(--dpk-mono);
    }
    .qc-variant-fields { margin: 0; padding: 2px 0;
    }
    .qc-variant-fields > .qc-field { padding-left: 8px;
    }
    .qc-sig-param { display: block; padding-left: 1.6em;
    }
    .qc-model-sum { margin: 0 4px 4px; padding: 0 6px 0 6px; }
    .qc-model-sumsig { display: inline-flex; align-items: baseline; gap: 3px; margin-left: 6px; font-family: var(--dpk-mono); font-size: 10.5px; color: var(--dpk-ink-faint); }
    .qc-sig-short { display: none;
    }
    .qc-root[data-qc-params='closed'] .qc-sig-full { display: none;
    }
    .qc-root[data-qc-params='closed'] .qc-sig-short { display: inline;
    }
    .qc-drawer-head .qc-params-toggle { flex-shrink: 0; height: 20px; padding: 0 8px; font-size: 10.5px;
    }
    .qc-head-top { height: auto; min-height: 18px; flex-wrap: wrap; align-items: baseline; row-gap: 1px;
    }
    .qc-model-name { white-space: normal; overflow: visible; overflow-wrap: anywhere; min-width: 0; }
    .qc-head-sub { height: auto; min-height: 20px;
    }
    .qc-sig { white-space: normal; overflow: visible; overflow-wrap: anywhere; border-radius: 8px;
    }
    .qc-field { height: auto; min-height: 22px; padding-top: 2px; padding-bottom: 2px;
    }
    .qc-field-name,
    .qc-field-type,
    .qc-action-name,
    .qc-action-summary,
    .qc-drawer-title { white-space: normal; overflow: visible; overflow-wrap: anywhere;
    }
    .qc-field-type { max-width: 140px;
    }
    .qc-action-head { align-items: flex-start;
    }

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
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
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
      min-width: 0;
    }
    /* What the author slotted in: the board knows none of it, so only the rhythm between its parts is set. */
    .fm-code-body {
      display: grid;
      gap: 10px;
      min-width: 0;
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
    /* ------------------------------------------------------------------ diff */
    .qc-diff-badge {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      flex-shrink: 0;
      padding: 1px 6px;
      border-radius: 999px;
      font-family: var(--dpk-body);
      font-size: 9.5px;
      font-weight: 600;
      line-height: 1.45;
      white-space: nowrap;
    }
    .qc-diff-badge > span {
      font-family: var(--dpk-mono);
      font-weight: 700;
    }
    .qc-diff-badge.is-added {
      background: var(--dpk-green-soft);
      color: var(--dpk-green);
    }
    .qc-diff-badge.is-removed {
      background: var(--dpk-danger-soft);
      color: var(--dpk-danger);
    }
    .qc-diff-badge.is-changed {
      background: var(--dpk-amber-soft);
      color: var(--dpk-amber);
    }
    .qc-bc-label .qc-diff-badge {
      margin-left: 6px;
    }
    .qc-diff-mark {
      display: inline-block;
      flex-shrink: 0;
      width: 10px;
      font-family: var(--dpk-mono);
      font-size: 10px;
      font-weight: 700;
      text-align: center;
    }
    .qc-diff-mark.is-added {
      color: var(--dpk-green);
    }
    .qc-diff-mark.is-removed {
      color: var(--dpk-danger);
    }
    .qc-diff-mark.is-changed {
      color: var(--dpk-amber);
    }
    .qc-bc.is-added {
      border-color: color-mix(in srgb, var(--dpk-green) 55%, transparent);
    }
    .qc-bc.is-removed {
      border-style: dashed;
      border-color: color-mix(in srgb, var(--dpk-danger) 55%, transparent);
    }
    .qc-card.is-added {
      border-color: color-mix(in srgb, var(--dpk-green) 60%, transparent);
    }
    .qc-card.is-removed {
      border-style: dashed;
      border-color: color-mix(in srgb, var(--dpk-danger) 60%, transparent);
    }
    .qc-card.is-removed .qc-model-name {
      text-decoration: line-through;
      color: var(--dpk-ink-soft);
    }
    .qc-card.is-changed {
      border-color: color-mix(in srgb, var(--dpk-amber) 55%, transparent);
    }
    .qc-sig del,
    .qc-inv-title del,
    .qc-cross-title del,
    .qc-inv-expr del,
    .qc-tooltip-summary del,
    .qc-tooltip-target del {
      color: var(--dpk-danger);
      text-decoration: line-through;
    }
    .qc-sig ins,
    .qc-inv-title ins,
    .qc-cross-title ins,
    .qc-inv-expr ins,
    .qc-tooltip-summary ins,
    .qc-tooltip-target ins {
      color: var(--dpk-green);
      text-decoration: none;
    }
    .qc-field.is-added {
      background: color-mix(in srgb, var(--dpk-green) 9%, transparent);
    }
    .qc-field.is-removed {
      background: color-mix(in srgb, var(--dpk-danger) 8%, transparent);
    }
    .qc-field.is-removed :is(.qc-field-name, .qc-field-type) {
      text-decoration: line-through;
      color: var(--dpk-ink-faint);
    }
    .qc-field.is-changed {
      background: color-mix(in srgb, var(--dpk-amber) 9%, transparent);
    }
    .qc-field.is-added .qc-field-mark {
      color: var(--dpk-green);
    }
    .qc-field.is-removed .qc-field-mark {
      color: var(--dpk-danger);
    }
    .qc-field.is-changed .qc-field-mark {
      color: var(--dpk-amber);
    }
    .qc-inv.is-added,
    .qc-cross-card.is-added {
      border-color: color-mix(in srgb, var(--dpk-green) 55%, transparent);
      background: color-mix(in srgb, var(--dpk-green) 8%, var(--dpk-paper-raised));
    }
    .qc-inv.is-removed,
    .qc-cross-card.is-removed {
      border-style: dashed;
      border-color: color-mix(in srgb, var(--dpk-danger) 55%, transparent);
      background: color-mix(in srgb, var(--dpk-danger) 7%, var(--dpk-paper-raised));
    }
    .qc-inv.is-removed .qc-inv-title,
    .qc-cross-card.is-removed .qc-cross-title {
      text-decoration: line-through;
      color: var(--dpk-ink-faint);
    }
    .qc-inv.is-changed,
    .qc-cross-card.is-changed {
      border-color: color-mix(in srgb, var(--dpk-amber) 60%, transparent);
      background: color-mix(in srgb, var(--dpk-amber) 9%, var(--dpk-paper-raised));
    }
    .qc-action-item.is-added {
      background: color-mix(in srgb, var(--dpk-green) 7%, transparent);
    }
    .qc-action-item.is-removed {
      background: color-mix(in srgb, var(--dpk-danger) 7%, transparent);
    }
    .qc-action-item.is-changed {
      background: color-mix(in srgb, var(--dpk-amber) 7%, transparent);
    }
    .qc-tooltip-item.is-added {
      background: color-mix(in srgb, var(--dpk-green) 9%, transparent);
    }
    .qc-tooltip-item.is-removed {
      background: color-mix(in srgb, var(--dpk-danger) 8%, transparent);
    }
    .qc-tooltip-item.is-removed .qc-tooltip-text {
      text-decoration: line-through;
      color: var(--dpk-ink-faint);
    }
    .qc-tooltip-item.is-changed {
      background: color-mix(in srgb, var(--dpk-amber) 9%, transparent);
    }
    .fm-machine.is-removed .fm-machine-name > span:first-child {
      text-decoration: line-through;
      color: var(--dpk-ink-soft);
    }
  `,
];
