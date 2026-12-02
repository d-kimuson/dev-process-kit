import { describe, expect, it } from 'vitest';

import { usmTabOf } from './board-tabs';
import { parseUsmBase } from './model';
import { resolveUsmNavigation } from './present';

const state = parseUsmBase({
  activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
  milestones: [{ id: 'mvp', name: 'MVP' }],
});

const withMembers = parseUsmBase({
  features: ['assignees', 'estimates'],
  activities: [{ id: 'a1', name: 'A1', steps: [{ id: 's1', name: 'S1' }] }],
  members: [{ id: 'kim', name: 'Kimura' }],
});

describe('usm tabs', () => {
  it('reads the tab from navigation, defaulting to the map', () => {
    expect(usmTabOf(state, {})).toBe('map');
    expect(usmTabOf(state, { tab: 'milestones' })).toBe('milestones');
    expect(usmTabOf(state, { tab: 'unknown' })).toBe('map');
  });

  it('keeps only the milestones tab in the navigation; the map is the default', () => {
    expect(resolveUsmNavigation(state, { tab: 'milestones' })).toMatchObject({ tab: 'milestones' });
    expect(resolveUsmNavigation(state, { tab: 'map' })).not.toHaveProperty('tab');
    expect(resolveUsmNavigation(state, { tab: 'unknown' })).not.toHaveProperty('tab');
  });

  it('answers to the list tab’s old value, and writes the new one', () => {
    expect(usmTabOf(state, { tab: 'table' })).toBe('list');
    expect(usmTabOf(state, { tab: 'list' })).toBe('list');
    // an old link still opens the tab, and the URL is canonicalized to its new value
    expect(resolveUsmNavigation(state, { tab: 'table' })).toMatchObject({ tab: 'list' });
    expect(resolveUsmNavigation(state, { tab: 'list' })).toMatchObject({ tab: 'list' });
  });

  it('has the dependencies and tasks tabs, the tasks one only while assignees are on', () => {
    expect(usmTabOf(withMembers, { tab: 'dependencies' })).toBe('dependencies');
    expect(usmTabOf(withMembers, { tab: 'tasks' })).toBe('tasks');
    expect(resolveUsmNavigation(withMembers, { tab: 'dependencies' })).toMatchObject({ tab: 'dependencies' });
    expect(resolveUsmNavigation(withMembers, { tab: 'tasks' })).toMatchObject({ tab: 'tasks' });
    // without the members, the assignee board has no columns to show
    expect(usmTabOf(state, { tab: 'tasks' })).toBe('map');
    expect(resolveUsmNavigation(state, { tab: 'tasks' })).not.toHaveProperty('tab');
  });
});
