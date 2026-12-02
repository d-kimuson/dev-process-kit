/** Test-only helpers for where the side panel draws a story's detail; no entry imports it. */
import type { LitElement } from 'lit';

export const panelFrameOf = (el: Element): LitElement | null =>
  el.shadowRoot?.querySelector<LitElement>('dpk-internal-layout-panel') ?? null;

const detailElementOf = (el: Element): LitElement | null =>
  panelFrameOf(el)?.shadowRoot?.querySelector<LitElement>('dpk-internal-usm-story-detail') ?? null;

export const storyDetailOf = (el: Element): HTMLElement | null =>
  detailElementOf(el)?.shadowRoot?.querySelector<HTMLElement>('[data-testid="usm-story-detail"]') ?? null;

export const settleDetail = async (el: Element): Promise<HTMLElement | null> => {
  await panelFrameOf(el)?.updateComplete;
  await detailElementOf(el)?.updateComplete;
  return storyDetailOf(el);
};
