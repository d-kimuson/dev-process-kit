import type { Navigation } from '../../core/types';

export const PROTOTYPE_VIEWS = ['scenario', 'app'] as const;
export type PrototypeView = (typeof PROTOTYPE_VIEWS)[number];

export const VIEW_KEY = 'view';

export const prototypeViewOf = (nav: Navigation): PrototypeView => (nav[VIEW_KEY] === 'app' ? 'app' : 'scenario');

export const viewPatch = (view: PrototypeView): Readonly<Record<string, string | null>> => ({
  [VIEW_KEY]: view === 'app' ? 'app' : null,
});
