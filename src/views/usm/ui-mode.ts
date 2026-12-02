import type { MapFilterKey } from './map-filter';

export type UsmUiMode =
  | { readonly kind: 'idle' }
  | { readonly kind: 'filtering'; readonly key: MapFilterKey }
  | { readonly kind: 'choosing-tab' }
  | {
      readonly kind: 'picking-step';
      readonly storyId: string;
      readonly activityId: string;
      readonly milestoneId: string | undefined;
      readonly point: { readonly x: number; readonly y: number };
    };

export const IDLE_MODE: UsmUiMode = { kind: 'idle' };
