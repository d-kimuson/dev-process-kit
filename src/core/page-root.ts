import type { ComponentSnapshot } from './element-actions';
import type { Grill } from './grill';
import type { PanelHost } from './panel/dom/host';
import type { ViewRenderContext, ViewSnapshot } from './shell/contracts';
import type { SettingsSwitches } from './shell/settings-panel';

/**
 * What a root that holds pages (`<dpk-app>`) answers in place of a view: the shell reads its own children, panel,
 * questions and title from it. A view on its own has none.
 */
export type PageRoot<S> = {
  /** Whether a document without its own base is still whole. */
  readonly baseOptional: boolean;
  /** Whether the root keeps a side panel, or leaves each page its own. */
  readonly ownsPanel: boolean;
  /** `fill` gives the main column, edge to edge, to the page shown. */
  readonly mainLayout: 'flow' | 'fill';
  /** The root's own JSON and questions, past the ones its pages hold. */
  readonly scriptOf: (selector: string) => Element | null;
  /** Waited for before the draft starts. */
  readonly pendingStart: () => Promise<void> | null;
  /** Whether every place a target can live has been read, so a missing target is gone. */
  readonly draftSettled: () => boolean;
  /** The component results the pages carry, derived along with the root's own. */
  readonly adoptedProviders: () => ComponentSnapshot['providers'];
  /** The panel the settings and the review open in. */
  readonly settingsPanelHost: () => PanelHost | null;
  /** Whether the root's sidebar holds the notices, the settings and the theme instead of the floating menu. */
  readonly pageControlsInSidebar: () => boolean;
  /** The root's own questions (`own`) with those its pages ask, each read through `parse`. */
  readonly grill: (own: Grill, parse: (script: Element | null, source: string) => Grill) => Grill;
  /** The question references a mark answers to. */
  readonly grillRefsOf: (mark: Element, token: string) => readonly string[];
  /** The brief for the agent, from the root's own (`own`). */
  readonly brief: (own: string, snapshot: ViewSnapshot<S>) => string;
  /** Whether the main column starts with the document's title, or the root names the document elsewhere. */
  readonly titled: boolean;
  /** The display switches of what the settings show. */
  readonly settingsSwitches: (context: ViewRenderContext<S>) => SettingsSwitches | null;
};
