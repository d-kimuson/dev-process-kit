import { css } from 'lit';

export const edgeStyles = css`
  .d-edge {
    --d-edge-flow-offset: -11px;
  }

  .d-edge.is-dashed {
    --d-edge-flow-offset: -9px;
  }

  .d-edge.is-dotted {
    --d-edge-flow-offset: -4.1px;
  }

  .d-edge.is-dashed .d-edge-path {
    stroke-dasharray: 5 4;
  }

  .d-edge.is-dotted .d-edge-path {
    stroke-dasharray: 0.1 4;
    stroke-linecap: round;
  }

  /* Drawn as shapes, not <marker>s, so a glyph keeps a fixed size instead of scaling with the stroke. */
  .d-edge-end {
    stroke: var(--d-edge-line, var(--dpk-rule-strong));
    fill: none;
    pointer-events: none;
  }

  .d-edge-end [data-paint='line'] {
    fill: var(--d-edge-line, var(--dpk-rule-strong));
  }

  .d-edge-end [data-paint='paper'] {
    fill: var(--d-edge-paper, var(--dpk-paper-sunken));
  }

  /*
   * Flow moves the line's own dashes in its direction. A solid line takes a
   * dashed pattern; a line already dashed or dotted keeps its pattern and moves
   * it. The rule stays low-specificity so a board's own pattern (a response
   * message, a removed relation) wins over the default.
   */
  :where(.d-edge.is-flowing) :is(.d-edge-path, .sequence-message) {
    stroke-dasharray: 6 5;
    animation: d-edge-flow 900ms linear infinite;
  }

  @keyframes d-edge-flow {
    to {
      stroke-dashoffset: var(--d-edge-flow-offset, -11px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :where(.d-edge.is-flowing) :is(.d-edge-path, .sequence-message) {
      animation: none;
    }
  }
`;
