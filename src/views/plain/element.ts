import type { Locale } from '../../core/i18n';
import type { ShellRegions, ViewRenderContext } from '../../core/shell/contracts';
import type { PlainState } from './model';

import { ViewElement } from '../../core/element';
import { plainDefinitionFor } from './definition';

/** `<dpk-view-plain>` — the author owns every region; the template adds only the chrome and the review pipeline. */
export class DpkViewPlain extends ViewElement<PlainState> {
  protected override definitionFor(locale: Locale) {
    return plainDefinitionFor(locale);
  }

  /** The author draws every region, so the template derives no view model of its own. */
  protected override renderSurface(context: ViewRenderContext<PlainState>): ViewRenderContext<PlainState> {
    return context;
  }

  protected override renderRegions(_context: ViewRenderContext<PlainState>): ShellRegions {
    return {};
  }
}

export const definePlainElement = (): void => {
  if (!customElements.get('dpk-view-plain')) customElements.define('dpk-view-plain', DpkViewPlain);
};
