import { LitElement, css, html, type CSSResultGroup } from 'lit';

import { watchShortenedLabels } from '../../core/tooltip/watch';
import { defineTooltip } from '../tooltip/index';

/**
 * `<dpk-diagram-group>` — gathers the `dpk-diagram-node`s inside it into one
 * framed group of the enclosing `dpk-diagram`. It takes no box of its own: the
 * diagram lays the members out together and draws the frame around them.
 */
export class DpkDiagramGroup extends LitElement {
  static override styles: CSSResultGroup = css`
    :host {
      display: contents;
    }
  `;

  /** Releases the label tooltips this group listens for; see `watchShortenedLabels`. */
  #stopLabels: (() => void) | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    defineTooltip();
    this.#stopLabels?.();
    this.#stopLabels = watchShortenedLabels(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopLabels?.();
    this.#stopLabels = null;
  }

  protected override render(): unknown {
    return html`<slot></slot>`;
  }
}

export const defineDiagramGroup = (): void => {
  if (!customElements.get('dpk-diagram-group')) customElements.define('dpk-diagram-group', DpkDiagramGroup);
};
