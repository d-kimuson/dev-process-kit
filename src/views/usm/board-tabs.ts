import type { Navigation } from '../../core/types';

import { hasFeature, type UsmFeature, type UsmState } from './model';

export const USM_TABS = ['map', 'table', 'milestones', 'burndown'] as const;

export type UsmTab = (typeof USM_TABS)[number];

/** The optional feature a tab belongs to: while the feature is off, the tab is not there. */
const TAB_FEATURES: { readonly [tab in UsmTab]?: UsmFeature } = { burndown: 'estimates' };

export const usmTabsOf = (state: UsmState): readonly UsmTab[] => {
  return USM_TABS.filter((tab) => {
    const feature = TAB_FEATURES[tab];
    return feature === undefined || hasFeature(state, feature);
  });
};

export const usmTabOf = (state: UsmState, nav: Navigation): UsmTab => {
  return usmTabsOf(state).find((tab) => tab === nav['tab']) ?? 'map';
};
