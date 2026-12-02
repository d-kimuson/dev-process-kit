import type * as Chrome from '../../components/browser/render/chrome';
import type { Navigation } from '../../core/types';
import type { PrototypeMessages } from './messages';

import { addressKey, hostOf, parseAddress } from '../../components/browser/address';
import {
  activeTab,
  canGoBack,
  canGoForward,
  type BrowserEntry,
  type BrowserPage,
  type BrowserSim,
} from './browser-sim';
import { allScreens, type PrototypeState } from './model';
import {
  locatePrototype,
  prototypeAppSections,
  prototypeCurrentAppSection,
  prototypePreviewUrl,
  prototypeStageFrames,
  resolvePrototypeNavigation,
  type ScreenTreeNode,
} from './present';
import { VIEW_KEY } from './view-mode';

export const prototypeBrowserPage = (state: PrototypeState, nav: Navigation): BrowserPage | null => {
  const resolved = resolvePrototypeNavigation(state, nav);
  const located = locatePrototype(state, resolved);
  if (located?.kind !== 'screen') return null;
  const [preview] = prototypeStageFrames(state, located, resolved).shown;
  if (preview?.kind !== 'browser') return null;
  return { screen: located.screen.id, preview: preview.id };
};

const locatePage = (state: PrototypeState, page: BrowserPage) => {
  const located = locatePrototype(state, resolvePrototypeNavigation(state, { [VIEW_KEY]: 'app', ...page }));
  return located?.kind === 'screen' ? located : undefined;
};

export const prototypePageAt = (
  state: PrototypeState,
  input: string,
  current: string,
  previewUrls: ReadonlyMap<string, string> = new Map(),
): BrowserPage | null => {
  const target = parseAddress(input, current);
  if (target === null) return null;
  const key = addressKey(target);
  for (const { screen } of allScreens(state)) {
    for (const preview of screen.previews) {
      if (preview.kind !== 'browser') continue;
      const url = parseAddress(prototypePreviewUrl(state, preview, previewUrls.get(preview.id)), current);
      if (url !== null && addressKey(url) === key) return { screen: screen.id, preview: preview.id };
    }
  }
  return null;
};

export type { BrowserTabView } from '../../components/browser/render/chrome';

export type BrowserView = Chrome.BrowserView<BrowserPage>;

const entryTitle = (state: PrototypeState, entry: BrowserEntry | undefined, m: PrototypeMessages): string => {
  if (entry === undefined || entry.kind === 'new-tab') return m.newTab;
  if (entry.kind === 'unreachable') return hostOf(entry.url);
  return locatePage(state, entry.page)?.screen.title ?? m.newTab;
};

const entryUrl = (
  state: PrototypeState,
  entry: BrowserEntry | undefined,
  previewUrls: ReadonlyMap<string, string>,
): string => {
  if (entry === undefined || entry.kind === 'new-tab') return '';
  if (entry.kind === 'unreachable') return entry.url;
  const preview = locatePage(state, entry.page)?.screen.previews.find(
    (candidate) => candidate.id === entry.page.preview,
  );
  return preview === undefined ? '' : prototypePreviewUrl(state, preview, previewUrls.get(preview.id));
};

const lastPage = (sim: BrowserSim): BrowserPage | undefined => {
  const tab = activeTab(sim);
  for (let index = tab.index; index >= 0; index -= 1) {
    const entry = tab.history[index];
    if (entry?.kind === 'page') return entry.page;
  }
  for (const other of sim.tabs) {
    const entry = other.history[other.index];
    if (entry?.kind === 'page') return entry.page;
  }
  return undefined;
};

const actorOf = (state: PrototypeState, page: BrowserPage | undefined): string | undefined => {
  return page === undefined ? undefined : locatePage(state, page)?.app.actor;
};

export const presentBrowser = (
  state: PrototypeState,
  sim: BrowserSim,
  m: PrototypeMessages,
  fallback: BrowserPage | null = null,
  previewUrls: ReadonlyMap<string, string> = new Map(),
): BrowserView => {
  const tab = activeTab(sim);
  const entry = tab.history[tab.index];
  const profile = actorOf(state, lastPage(sim) ?? fallback ?? undefined);
  return {
    tabs: sim.tabs.map((candidate) => ({
      id: candidate.id,
      title: entryTitle(state, candidate.history[candidate.index], m),
      url: entryUrl(state, candidate.history[candidate.index], previewUrls),
      active: candidate.id === tab.id,
    })),
    entry,
    url: entryUrl(state, entry, previewUrls),
    canBack: canGoBack(sim),
    canForward: canGoForward(sim),
    ...(profile === undefined ? {} : { profile }),
  };
};

export const prototypeBrowserHome = (sim: BrowserSim): BrowserPage | null => lastPage(sim) ?? null;

export type NewTabShortcut = {
  readonly title: string;
  readonly url: string;
  readonly page: BrowserPage;
};

export const prototypeNewTabShortcuts = (
  state: PrototypeState,
  page: BrowserPage | null,
): readonly NewTabShortcut[] => {
  const location = page === null ? undefined : locatePage(state, page);
  const section = prototypeCurrentAppSection(prototypeAppSections(state), location);
  const shortcuts: NewTabShortcut[] = [];
  const walk = (host: string, node: ScreenTreeNode): void => {
    for (const { screen } of node.screens) {
      const preview = screen.previews.find((candidate) => candidate.kind === 'browser');
      if (preview !== undefined)
        shortcuts.push({
          title: screen.title,
          url: `${host}${node.path === '/' ? '' : node.path}`,
          page: { screen: screen.id, preview: preview.id },
        });
    }
    for (const child of node.children) walk(host, child);
  };
  for (const tree of section?.trees ?? []) walk(hostOf(tree.origin), tree.root);
  return shortcuts;
};
