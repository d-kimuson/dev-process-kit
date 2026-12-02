import { provideLabelTooltip, type LabelTooltipSurface } from '../../core/tooltip/surface';
import { DpkTooltip } from './element';

export { DpkTooltip } from './element';
export type { TooltipContent, TooltipPlacement } from './element';

/**
 * Registers `<dpk-tooltip>` (idempotent), and with it the card the framework's
 * own labels are explained in. That mechanism lives in core, which may not
 * import this tier, so the component hands it a way to make the card here: one
 * per document, mounted beside the body so no board's canvas or scrolled column
 * can crop it.
 */
export const defineTooltip = (): void => {
  if (!customElements.get('dpk-tooltip')) customElements.define('dpk-tooltip', DpkTooltip);
  provideLabelTooltip((document): LabelTooltipSurface => {
    const tooltip = document.createElement('dpk-tooltip');
    document.body.append(tooltip);
    if (!(tooltip instanceof DpkTooltip)) return { show: () => {}, hide: () => {} };
    tooltip.setAttribute('data-dpk-label-tooltip', '');
    return {
      show: (anchor, content) => tooltip.showFor(anchor, content),
      hide: () => tooltip.hide(),
    };
  });
};
