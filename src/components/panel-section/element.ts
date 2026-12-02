import { css, html, LitElement, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';

import { PANEL_ACTIVE_ATTRIBUTE } from '../../core/panel/owner-controller';

export class DpkPanelSection extends LitElement {
  static readonly dpkRole = 'panel-section';

  static override styles: CSSResultGroup = css`
    :host {
      display: block;
    }

    :host(:not([data-dpk-panel-active])),
    :host([hidden]) {
      display: none;
    }
  `;

  static override properties = {
    label: { type: String, reflect: true },
    name: { type: String, reflect: true },
    badge: { type: String, reflect: true },
  };

  declare label: string | null;
  declare name: string | null;
  declare badge: string | null;

  constructor() {
    super();
    this.label = null;
    this.name = null;
    this.badge = null;
  }

  get active(): boolean {
    return this.hasAttribute(PANEL_ACTIVE_ATTRIBUTE);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (!this.hasAttribute('role')) this.setAttribute('role', 'tabpanel');
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('label')) {
      if (this.label === null) this.removeAttribute('aria-label');
      else this.setAttribute('aria-label', this.label);
    }
  }

  protected override render(): TemplateResult {
    return html`<slot></slot>`;
  }
}
