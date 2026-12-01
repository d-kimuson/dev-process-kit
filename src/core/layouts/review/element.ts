/**
 * `<dpk-internal-layout-review>`: a section of the review (the page's
 * questions) as the side panel shows it. The panel draws it in its own shadow
 * root, where the chrome's styles do not reach, so it carries them itself and
 * draws the content the chrome hands it.
 */
import { css, LitElement, nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import { chromeStyles } from '../../shell/styles';

export class DpkInternalLayoutReview extends LitElement {
  static override properties = {
    content: { attribute: false },
  };

  static override styles: CSSResultGroup = [
    chromeStyles,
    css`
      :host {
        display: block;
        min-height: 0;
        background: transparent;
      }
    `,
  ];

  declare content: TemplateResult | typeof nothing;

  constructor() {
    super();
    this.content = nothing;
  }

  protected override render(): TemplateResult | typeof nothing {
    return this.content;
  }
}

export const defineLayoutReview = (): void => {
  if (!customElements.get('dpk-internal-layout-review'))
    customElements.define('dpk-internal-layout-review', DpkInternalLayoutReview);
};
