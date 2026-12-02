import { css } from 'lit';

/** `chrome="none"`: the legend sits in the panel footer, below the figure, not floating over the canvas. */
export const chromelessCanvasStyles = css`
  .diagram-legend-flow .diagram-legend {
    position: static;
    max-width: none;
    margin: 4px 12px 0;
    backdrop-filter: none;
    box-shadow: none;
  }
`;
