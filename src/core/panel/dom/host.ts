/** The owner publishes its host under `PANEL_HOST`; a board finds the nearest one walking the composed tree, and the lookup is structural so another entry's copy of the kit still answers. */
import type { TemplateResult } from 'lit';

import type { ComponentSection, DetailIntent, PanelTab, ReviewSectionName, ReviewTab } from '../model';

export type PanelDetail = {
  /** The element's identity: the panel keys the detail on it, so a half-typed value never moves to another element. */
  readonly key: string;
  readonly kind: string;
  readonly title: string;
  /**
   * Called in the panel's shadow root, where the content's styles do not
   * reach: return an internal element with its own shadow root.
   */
  render(): TemplateResult;
  /** Puts the focus back on the element on the board, when the panel closes on the detail. */
  focus?(): void;
  comment?(): void;
};

export type PanelSectionSpec = ComponentSection & {
  render(): TemplateResult;
};

export type PanelSectionHandle = {
  /** The name the panel lists the section under: the spec's, or `<name>-<n>` when another section had it when this one was added. */
  readonly name: string;
  /** Keeps its place among the sections. */
  update(section: PanelSectionSpec): void;
  /** Takes the section, its tab and its header button away. */
  withdraw(): void;
};

/**
 * The review of the draft (comments, questions), which the element that owns
 * the page's chrome hands the panel. Its sections are read on every
 * render, so their counts follow the draft.
 */
export type PanelReviewSpec = {
  readonly sections: readonly ReviewTab[];
  render(section: ReviewSectionName): TemplateResult;
};

/** The content re-rendered, the selection did not change. */
export type DetailReport = DetailIntent | 'refresh';

export type PanelHost = {
  /** The panel lists the detail section until the returned function runs. */
  provideDetail(source: Element): () => void;
  showDetail(source: Element, detail: PanelDetail | null, report: DetailReport): void;
  addSection(source: Element, section: PanelSectionSpec): PanelSectionHandle;
  /** The chrome's owner offers the review: the panel lists its sections last until the returned function runs. */
  provideReview(source: Element, review: PanelReviewSpec): () => void;
  readonly isOpen: boolean;
  readonly section: string;
  readonly tabs: readonly PanelTab[];
  /**
   * The width the open panel takes from the right of the screen, as the panel
   * drew it last: 0 while it is closed, and while a narrow screen shows it as a
   * sheet. What floats over the column beside it (the floating menu) reads this
   * to rest along the panel's edge rather than over it.
   */
  readonly room: number;
  subscribe(listener: () => void): () => void;
  /** The source's state changed: draw its detail and sections again. */
  invalidate(source: Element): void;
  /** `focus` moves the focus to that section's segment. */
  open(section?: string, options?: { readonly focus?: boolean }): void;
  close(): void;
};

export const PANEL_HOST: unique symbol = Symbol.for('dev-process-kit.panel-host');

type PanelHostHolder = Element & { readonly [PANEL_HOST]?: unknown };

const isPanelHost = (value: unknown): value is PanelHost =>
  typeof value === 'object' &&
  value !== null &&
  'provideDetail' in value &&
  typeof value.provideDetail === 'function' &&
  'showDetail' in value &&
  typeof value.showDetail === 'function' &&
  'invalidate' in value &&
  typeof value.invalidate === 'function';

/** `null` for a page's content: the page owns the panel. */
const holdsPanelHost = (element: Element): element is PanelHostHolder => PANEL_HOST in element;

export const ownPanelHost = (element: Element): PanelHost | null => {
  if (!holdsPanelHost(element)) return null;
  const host = element[PANEL_HOST];
  return isPanelHost(host) ? host : null;
};

const composedParent = (element: Element): Element | null => {
  if (element.parentElement !== null) return element.parentElement;
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
};

export const panelHostOf = (element: Element): PanelHost | null => {
  for (let current = composedParent(element); current !== null; current = composedParent(current)) {
    const host = ownPanelHost(current);
    if (host !== null) return host;
  }
  return null;
};
