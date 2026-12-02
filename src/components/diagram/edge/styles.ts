import { css } from 'lit';

export const edgeStyles = css`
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

  .d-edge-flow {
    fill: none;
    stroke: none;
    pointer-events: none;
  }

  .d-edge:is(.is-flowing, .is-lit, .is-selected) .d-edge-flow {
    stroke: var(--d-edge-line, var(--dpk-rule-strong));
    stroke-width: 3;
    stroke-linecap: round;
    stroke-dasharray: 0.1 13;
    animation: d-edge-flow 900ms linear infinite;
  }

  @keyframes d-edge-flow {
    to {
      stroke-dashoffset: -13.1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .d-edge:is(.is-flowing, .is-lit, .is-selected) .d-edge-flow {
      animation: none;
    }
  }
`;
