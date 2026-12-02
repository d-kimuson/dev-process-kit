import type { Navigation } from '../types';

import { formatHash, parseHash } from '../navigation';

export const readNavigationFromHash = (): Navigation => {
  return parseHash(typeof location === 'undefined' ? '' : location.hash);
};

export const writeNavigationToUrl = (navigation: Navigation, replace: boolean): void => {
  if (typeof history === 'undefined') return;
  const url = `${location.pathname}${location.search}${formatHash(navigation)}`;
  if (`${location.pathname}${location.search}${location.hash}` === url) return;
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
};
