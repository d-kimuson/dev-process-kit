/** `<dpk-page>`: one switchable subject. It holds exactly one view or board, plus the author's panels. */
import { definePanelSection } from '../components/panel-section/index';
import { PageElement } from '../core/page/element';

export class DpkPage extends PageElement {}

export const definePageElement = (): void => {
  definePanelSection();
  if (!customElements.get('dpk-page')) customElements.define('dpk-page', DpkPage);
};
