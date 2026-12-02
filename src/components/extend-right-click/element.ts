import { LitElement, css, html, type CSSResultGroup } from 'lit';

import type {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuRequest,
  ContextMenuSubmenu,
} from '../../core/context-menu/types';

import { observeJsonChild } from '../../lib/dom/base-data';
import { copyText } from '../../lib/dom/clipboard';
import { composedAncestors } from '../../lib/dom/deep';
import {
  DEFAULT_RUN_EVENT,
  parseExtendRightClickData,
  type ExtendRightClickConfig,
  type ExtendRightClickEntry,
  type ExtendRightClickGroup,
  type ExtendRightClickItem,
  type ExtendRightClickSubmenu,
  type ExtendRightClickTarget,
} from './model';

const TAG = 'dpk-extend-right-click';
const WARN_PREFIX = `[dev-process-kit] ${TAG}: `;

const TEXT_COPY = 'text';

export type ExtendRightClickRunDetail = {
  readonly id: string;
  readonly group: string;
  readonly item: string;
  readonly target: { readonly selector: string; readonly label: string | null };
  readonly element: Element;
  readonly authored: Record<string, unknown>;
};

/**
 * The elements from `origin` up to but excluding `wrapper`, nearest first, or
 * `null` when `wrapper` is not a composed ancestor of `origin`.
 *
 * `composedAncestors(origin, origin)` never meets its own `stop`, so it walks
 * the whole composed chain to the document; where `wrapper` sits in that chain
 * then says both whether the click is inside it and how far below it.
 */
const elementsBelow = (origin: Element, wrapper: Element): readonly Element[] | null => {
  const above = composedAncestors(origin, origin);
  const index = above.indexOf(wrapper);
  if (index === -1) return null;
  return [origin, ...above.slice(0, index)];
};

const copyValue = (element: Element, source: string): string | null => {
  const value = source === TEXT_COPY ? element.textContent : element.getAttribute(source);
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
};

const matchesSelector = (element: Element, selector: string, warned: Set<string>): boolean => {
  try {
    return element.matches(selector);
  } catch {
    if (!warned.has(selector)) {
      warned.add(selector);
      console.warn(`${WARN_PREFIX}invalid target selector ${JSON.stringify(selector)} ignored`);
    }
    return false;
  }
};

export class DpkExtendRightClick extends LitElement {
  static override styles: CSSResultGroup = css`
    :host {
      display: contents;
    }
  `;

  static override properties = { config: { attribute: false } };

  declare config: ExtendRightClickConfig | null;

  #authored: ExtendRightClickConfig | null = null;
  #error: string | null = null;
  #disposeData: (() => void) | null = null;
  #parsedConfig: { readonly raw: unknown; readonly parsed: ExtendRightClickConfig | null } | null = null;

  constructor() {
    super();
    this.config = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#disposeData = observeJsonChild(this, parseExtendRightClickData, (result) => {
      if (result.ok) {
        this.#authored = result.value;
        this.#error = null;
        return;
      }
      this.#authored = null;
      this.#error = result.error;
      console.warn(`${WARN_PREFIX}JSON child ignored: ${result.error}`);
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#disposeData?.();
    this.#disposeData = null;
  }

  get error(): string | null {
    return this.#error;
  }

  getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null {
    const config = this.#config();
    if (config === null) return null;
    const origin = request.origin ?? null;
    if (!(origin instanceof Element)) return null;
    const below = elementsBelow(origin, this);
    if (below === null) return null;
    if (below.some((element) => element.localName === TAG)) return null;
    const match = this.#match(below, config);
    if (match === null) return null;
    const groups = this.#groups(match.target, match.element);
    return groups.length === 0 ? null : groups;
  }

  protected override render(): unknown {
    return html`<slot></slot>`;
  }

  #config(): ExtendRightClickConfig | null {
    if (this.config === null) return this.#authored;
    if (this.#parsedConfig?.raw !== this.config) {
      this.#parsedConfig = { raw: this.config, parsed: this.#parse(this.config) };
    }
    return this.#parsedConfig.parsed;
  }

  #parse(input: unknown): ExtendRightClickConfig | null {
    try {
      return parseExtendRightClickData(input);
    } catch (error) {
      console.warn(`${WARN_PREFIX}config ignored: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  #match(
    below: readonly Element[],
    config: ExtendRightClickConfig,
  ): { readonly target: ExtendRightClickTarget; readonly element: Element } | null {
    const warned = new Set<string>();
    for (const element of below) {
      for (const target of config.targets) {
        if (matchesSelector(element, target.selector, warned)) return { target, element };
      }
    }
    return null;
  }

  #groups(target: ExtendRightClickTarget, element: Element): readonly ContextMenuGroup[] {
    return target.groups.flatMap((group) => {
      const entries = this.#entries(group.entries, group, target, element);
      if (entries.length === 0) return [];
      return [
        group.heading === undefined ? { id: group.id, entries } : { id: group.id, heading: group.heading, entries },
      ];
    });
  }

  /** Closures are built here and only here: the model stays data. */
  #entries(
    entries: readonly ExtendRightClickEntry[],
    group: ExtendRightClickGroup,
    target: ExtendRightClickTarget,
    element: Element,
  ): readonly (ContextMenuItem | ContextMenuSubmenu)[] {
    return entries.flatMap((entry): readonly (ContextMenuItem | ContextMenuSubmenu)[] =>
      entry.kind === 'submenu'
        ? this.#submenu(entry, group, target, element)
        : this.#item(entry, group, target, element),
    );
  }

  #submenu(
    entry: ExtendRightClickSubmenu,
    group: ExtendRightClickGroup,
    target: ExtendRightClickTarget,
    element: Element,
  ): readonly ContextMenuSubmenu[] {
    const items = this.#entries(entry.entries, group, target, element);
    return items.length === 0 ? [] : [{ kind: 'submenu', id: entry.id, label: entry.label, items }];
  }

  #item(
    entry: ExtendRightClickItem,
    group: ExtendRightClickGroup,
    target: ExtendRightClickTarget,
    element: Element,
  ): readonly ContextMenuItem[] {
    const copied = entry.copy === undefined ? null : copyValue(element, entry.copy);
    if (entry.copy !== undefined && copied === null) return [];
    const run = (): void => {
      if (copied !== null) void copyText(copied);
      if (copied !== null && entry.event === undefined) return;
      this.#dispatch(entry, group, target, element);
    };
    return [
      entry.danger === true
        ? { kind: 'item', id: entry.id, label: entry.label, run, danger: true }
        : { kind: 'item', id: entry.id, label: entry.label, run },
    ];
  }

  #dispatch(
    entry: ExtendRightClickItem,
    group: ExtendRightClickGroup,
    target: ExtendRightClickTarget,
    element: Element,
  ): void {
    const detail: ExtendRightClickRunDetail = {
      id: entry.id,
      group: group.id,
      item: entry.id,
      target: { selector: target.selector, label: target.label ?? null },
      element,
      authored: entry.detail ?? {},
    };
    this.dispatchEvent(new CustomEvent(entry.event ?? DEFAULT_RUN_EVENT, { detail, bubbles: true, composed: true }));
  }
}
