/**
 * `<dpk-plain>`: a one-page document whose author writes the whole page.
 *
 * The children are the page as written: no title bar, sidebar or footer of the
 * kit's, and no named regions besides the side panel's sections
 * (`<dpk-panel-section slot="panel">`). The kit adds the floating menu, the
 * side panel and the review loop of the plain view, whose data it reads.
 */
import { css, html, type CSSResultGroup } from 'lit';

import type { ShellRegions, ViewRenderContext } from '../core/shell/contracts';
import type { PlainState } from '../views/plain/model';

import { definePanelSection } from '../components/panel-section/index';
import { ViewElement } from '../core/element';
import { DpkViewPlain } from '../views/plain/element';

export class DpkPlain extends DpkViewPlain {
  static override styles: CSSResultGroup = [
    ViewElement.styles,
    css`
      .dpk-main-body {
        gap: 0;
        padding: 0 0 var(--dpk-dock-clearance, 0px);
      }

      .dpk-main-body > slot:not([name]) {
        display: block;
        font-size: var(--dpk-text-md);
      }

      .dpk-main-body > .dpk-banner {
        margin: 16px;
      }
    `,
  ];

  protected override renderRegions(_context: ViewRenderContext<PlainState>): ShellRegions {
    return { main: html`<slot></slot>` };
  }

  protected override get hasTitleBar(): boolean {
    return false;
  }

  protected override hasSidebarContent(): boolean {
    return false;
  }

  protected override hasFooterContent(): boolean {
    return false;
  }
}

export const definePlainRootElement = (): void => {
  definePanelSection();
  if (!customElements.get('dpk-plain')) customElements.define('dpk-plain', DpkPlain);
};
