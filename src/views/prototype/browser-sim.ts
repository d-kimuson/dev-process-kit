import type * as Sim from '../../components/browser/sim';

/**
 * Never part of the draft: the hash keeps naming the page on screen, and the element reports every page it shows so a visit lands in the history of the active tab.
 */

export type BrowserPage = {
  readonly screen?: string;
  readonly preview?: string;
};

export type BrowserEntry = Sim.BrowserEntry<BrowserPage>;
export type BrowserTab = Sim.BrowserTab<BrowserPage>;
export type BrowserSim = Sim.BrowserSim<BrowserPage>;
export type BrowserIntent = Sim.BrowserIntent<BrowserPage>;

export {
  activeEntry,
  activeTab,
  canGoBack,
  canGoForward,
  reduceBrowser,
  startBrowser,
} from '../../components/browser/sim';
