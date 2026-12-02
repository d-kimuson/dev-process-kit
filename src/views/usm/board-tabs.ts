import type { Navigation } from '../../core/types';

import { hasFeature, type UsmFeature, type UsmState } from './model';

/**
 * The pages of the template: the story map itself, the stories as a list, the
 * blocking relations between them, the assignee board, the milestones the map
 * is sliced into and how they burn down (with the estimate scale). Which one is
 * on screen is navigation, never a draft action. What the map is made of — the
 * statuses its stories move through, the labels they carry and the members they
 * are assigned to — is defined in the settings
 * (`DpkViewUsm.renderSettingsSections`), not on a page of its own.
 */
export const USM_TABS = ['map', 'list', 'dependencies', 'tasks', 'milestones', 'burndown'] as const;

export type UsmTab = (typeof USM_TABS)[number];

/**
 * The optional feature a tab belongs to: while the feature is off, the tab is
 * not there. The assignee board is the members' own page, so it comes and goes
 * with them.
 */
const TAB_FEATURES: { readonly [tab in UsmTab]?: UsmFeature } = { burndown: 'estimates', tasks: 'assignees' };

/** The values a tab also answers to, so a page's old links keep opening it. */
const TAB_ALIASES: { readonly [value: string]: UsmTab | undefined } = { table: 'list' };

/** The tabs the map has, in order: every tab but those of a feature that is off. */
export const usmTabsOf = (state: UsmState): readonly UsmTab[] => {
  return USM_TABS.filter((tab) => {
    const feature = TAB_FEATURES[tab];
    return feature === undefined || hasFeature(state, feature);
  });
};

export const usmTabOf = (state: UsmState, nav: Navigation): UsmTab => {
  const value = nav['tab'];
  const wanted = value === undefined ? undefined : (TAB_ALIASES[value] ?? value);
  return usmTabsOf(state).find((tab) => tab === wanted) ?? 'map';
};
