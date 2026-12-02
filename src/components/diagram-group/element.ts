import { LitElement, css, html, type CSSResultGroup } from 'lit';

export class DpkDiagramGroup extends LitElement {
  static override styles: CSSResultGroup = css`
    :host {
      display: contents;
    }
  `;

  protected override render(): unknown {
    return html`<slot></slot>`;
  }
}

export const defineDiagramGroup = (): void => {
  if (!customElements.get('dpk-diagram-group')) customElements.define('dpk-diagram-group', DpkDiagramGroup);
};
