/**
 * A badge is a child of the box its target moves in, positioned in that box's
 * own coordinates: laid out against the viewport instead, it would drift on a
 * scroll, a pan or a zoom. The search runs up the *flattened* tree, so a mark a
 * view slots into a component's own grid finds that component's scroll frame
 * rather than the page's main column; otherwise the target keeps an outer
 * `offsetParent` and drifts by exactly `scrollLeft`.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';

import { gutterBottom, layoutBadges, type BadgeGroup } from './badge-layout';

/**
 * `index` is the render order of the bindings; with the feature's own key it
 * identifies one badge across renders.
 */
export type PortalBadgeBinding = {
  readonly index: number;
  readonly target: Element;
};

export type BadgePortalSpec<B extends PortalBadgeBinding> = {
  readonly portalClass: string;
  readonly styles: string;
  /** Reused while the target and mark stay the same, so focus survives a render. */
  readonly keyOf: (binding: B) => string;
  readonly create: (binding: B) => HTMLButtonElement;
  readonly update: (button: HTMLButtonElement, binding: B) => void;
  readonly gutterOf?: (binding: B) => boolean;
};

export type BadgePortalOptions<B extends PortalBadgeBinding> = {
  readonly active: () => boolean;
  readonly bindings: () => readonly B[];
  readonly spec: BadgePortalSpec<B>;
};

/** `data-dpk-badge-gutter` on a portal's parent: it holds gutter badges, so the shell reserves their column. */
export const BADGE_GUTTER_ATTRIBUTE = 'data-dpk-badge-gutter';

/** Tags that cannot hold an absolutely positioned HTML portal. */
const TABLE_TAGS = new Set(['TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'COLGROUP']);

const isTableTag = (element: Element): boolean => TABLE_TAGS.has(element.localName.toUpperCase());

/**
 * A `<slot>` is not a box: whatever is put inside one is fallback content, which
 * the browser closes over the moment a node is assigned to it. A portal there is
 * a portal nobody ever sees, so the walk passes through it to the box the
 * component actually laid the mark out in (a column head, a cell, a frame).
 */
const isSlot = (element: Element): boolean => element.localName === 'slot';

/** Whether the box can hold a portal layer at all: a real element that is neither a table part nor a slot. */
const holdsPortal = (element: Element): element is HTMLElement =>
  element instanceof HTMLElement && !isTableTag(element) && !isSlot(element);

/** A target's box in its portal parent's coordinates. */
type Box = { readonly left: number; readonly top: number; readonly width: number; readonly height: number };

type Portal = {
  readonly parent: HTMLElement;
  readonly layer: HTMLElement;
  readonly records: BadgeRecord[];
  /** The layer's coordinates run over the whole content, not just the visible box. */
  readonly scrolls: boolean;
};

type BadgeRecord = {
  readonly key: string;
  readonly target: Element;
  readonly button: HTMLButtonElement;
  /** It can stop being the mark's box (`#reparent`). */
  portal: Portal;
  /** In the parent's own (untransformed) units, and it only changes with the badge's text. */
  width: number;
  height: number;
  gutter: boolean;
  measured: boolean;
};

const OVERFLOW_BOX = /(auto|scroll|hidden|overlay)/;

/**
 * How many frames a badge that was just drawn is re-homed on (`#requestSettle`).
 * The pass exists to land on a layout that arrives a microtask or two late, not
 * to watch it, so it stops as soon as nothing moves.
 */
const SETTLE_FRAMES = 3;

/**
 * The light-DOM `parentElement` chain stops at a shadow boundary, so it never
 * sees the scroll frame a component renders around the content it is given.
 */
const flattenedParentOf = (element: Element): Element | null => {
  const slot = element.assignedSlot ?? null;
  if (slot !== null) return slot;
  const parent = element.parentElement ?? null;
  if (parent !== null) return parent;
  const node = element.parentNode;
  return node instanceof ShadowRoot ? node.host : null;
};

const isPositioned = (element: Element): boolean => getComputedStyle(element).position !== 'static';

const isScrolling = (element: Element): boolean => {
  // The shorthand as well as the two axes: not every environment expands
  // `overflow` into `overflow-x`/`overflow-y` when it computes.
  const style = getComputedStyle(element);
  return OVERFLOW_BOX.test(style.overflow) || OVERFLOW_BOX.test(style.overflowX) || OVERFLOW_BOX.test(style.overflowY);
};

/**
 * A badge inside the scroll frame moves with the target under the scroll, where
 * a badge in an outer box would stay put. The walk crosses slot boundaries and
 * passes through the boxes that cannot hold a layer (a table part, a `<slot>`),
 * so a table row lands on the box above its table, where its own content is.
 */
export const portalParentOf = (target: Element): HTMLElement | null => {
  for (let node = flattenedParentOf(target); node !== null; node = flattenedParentOf(node)) {
    if (!holdsPortal(node)) continue;
    if (isPositioned(node) || isScrolling(node)) return node;
  }
  return nearestBoxOf(target);
};

const nearestBoxOf = (target: Element): HTMLElement | null => {
  for (let node = flattenedParentOf(target); node !== null; node = flattenedParentOf(node)) {
    if (holdsPortal(node)) return node;
  }
  return null;
};

/**
 * A box that is merely scrolling is not the containing block of an absolute
 * child, so its layer would be laid out against an outer box and would not move
 * with the scroll; adopting it with `position: relative` — inert, since no
 * offset is given — puts the layer in that box's own coordinates. `previous` is
 * `null` when the box was already positioned and nothing has to be restored.
 */
type ContainingBlock = { count: number; readonly previous: string | null };

const containingBlocks = new Map<HTMLElement, ContainingBlock>();

const adoptContainingBlock = (parent: HTMLElement): void => {
  const existing = containingBlocks.get(parent);
  if (existing !== undefined) {
    existing.count += 1;
    return;
  }
  const previous = isPositioned(parent) ? null : parent.style.position;
  if (previous !== null) parent.style.position = 'relative';
  containingBlocks.set(parent, { count: 1, previous });
};

const releaseContainingBlock = (parent: HTMLElement): void => {
  const existing = containingBlocks.get(parent);
  if (existing === undefined) return;
  existing.count -= 1;
  if (existing.count > 0) return;
  if (existing.previous !== null) parent.style.position = existing.previous;
  containingBlocks.delete(parent);
};

/**
 * The parent is not the target's `offsetParent` (a table row has none, a slotted
 * mark's own box is skipped), so its offset is not its place in the parent.
 */
const needsMeasuring = (target: Element, parent: HTMLElement): boolean =>
  !(target instanceof HTMLElement) || target.offsetParent !== parent;

/**
 * `offsetParent` boxes are read as offsets — exact through a pan and a zoom, and
 * free of layout reads. Anything else is measured against the parent: it costs a
 * rect and follows a scroll of any box between the two. Both describe the
 * parent's *content* box, which is where the layer is laid out;
 * `clientLeft`/`clientTop` are the border that origin sits inside.
 */
const boxOf = (target: Element, parent: HTMLElement, measured: boolean): Box | null => {
  if (target.getClientRects().length === 0) return null;
  if (!measured && target instanceof HTMLElement) {
    return { left: target.offsetLeft, top: target.offsetTop, width: target.offsetWidth, height: target.offsetHeight };
  }
  // A transformed parent (a zoomed canvas) reports a scaled rect: undo it to stay in its own units.
  const rect = target.getBoundingClientRect();
  const parentRect = parent.getBoundingClientRect();
  const scale = parent.offsetWidth > 0 && parentRect.width > 0 ? parentRect.width / parent.offsetWidth : 1;
  return {
    left: (rect.left - parentRect.left) / scale - parent.clientLeft + parent.scrollLeft,
    top: (rect.top - parentRect.top) / scale - parent.clientTop + parent.scrollTop,
    width: rect.width / scale,
    height: rect.height / scale,
  };
};

/**
 * How far below a mark's top its first line of text sits, centred on a badge
 * of `badgeHeight`: past the border and padding of a boxed paragraph, and half
 * the difference between the line and the badge.
 */
const firstLineOffset = (target: Element, badgeHeight: number): number => {
  const style = getComputedStyle(target);
  const px = (value: string): number => Number.parseFloat(value) || 0;
  const line = Number.parseFloat(style.lineHeight) || px(style.fontSize) * 1.2;
  return target.clientTop + px(style.paddingTop) + Math.max(0, (line - badgeHeight) / 2);
};

const LAYER_CSS = (portalClass: string): string => `
  .${portalClass} {
    position: absolute;
    inset: 0;
    z-index: var(--dpk-badge-layer-z, 1);
    pointer-events: none;
  }
  /* A badge's own \`display\` would otherwise outrank the attribute. */
  .${portalClass} > [hidden] {
    display: none;
  }
`;

export class BadgePortalController<B extends PortalBadgeBinding> implements ReactiveController {
  readonly #options: BadgePortalOptions<B>;
  readonly #records = new Map<string, BadgeRecord>();
  readonly #portals = new Map<HTMLElement, Portal>();
  #frame: number | null = null;
  #settle = 0;
  #settleFrame: number | null = null;
  /** Whether this pass created or re-homed a badge, so the layout it landed in may still be on its way. */
  #drew = false;
  /**
   * A view may lay its marks out again on its own (a board re-flows its notes to
   * a new width) without the host rendering, and an offset badge's position is in
   * its parent's coordinates: it would stay where the mark used to be.
   */
  #resize: ResizeObserver | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: BadgePortalOptions<B>) {
    this.#options = options;
    host.addController(this);
  }

  hostDisconnected(): void {
    this.#stopLoop();
    this.#stopSettle();
    this.#clear();
  }

  hostUpdated(): void {
    if (!this.#options.active()) {
      this.#stopLoop();
      this.#stopSettle();
      this.#clear();
      return;
    }
    this.#sync();
    this.#place();
    this.#followTargets();
  }

  /** For a feature that saw its marks change without its host rendering. */
  refresh(): void {
    if (!this.#options.active()) {
      this.#stopLoop();
      this.#stopSettle();
      this.#clear();
      return;
    }
    this.#sync();
    this.#place();
    this.#followTargets();
  }

  #sync(): void {
    const { spec } = this.#options;
    this.#drew = false;
    const seen = new Set<string>();
    for (const binding of this.#options.bindings()) {
      const key = spec.keyOf(binding);
      seen.add(key);
      const existing = this.#records.get(key);
      if (existing !== undefined && existing.target === binding.target) {
        spec.update(existing.button, binding);
        existing.width = existing.button.offsetWidth;
        existing.height = existing.button.offsetHeight;
        existing.gutter = spec.gutterOf?.(binding) ?? false;
        this.#reparent(existing);
        continue;
      }
      if (existing !== undefined) this.#discard(existing);
      this.#create(binding, key);
    }
    for (const [key, record] of this.#records) {
      if (!seen.has(key)) this.#discard(record);
    }
    this.#observe();
    // A claim about the parent's badges, not about whether one is in view now:
    // the shell reserves the gutter's column for as long as it holds any.
    for (const portal of this.#portals.values()) {
      portal.parent.toggleAttribute(
        BADGE_GUTTER_ATTRIBUTE,
        portal.records.some((record) => record.gutter),
      );
    }
    if (this.#drew) {
      this.#drew = false;
      this.#settle = SETTLE_FRAMES;
      this.#requestSettle();
    }
  }

  #create(binding: B, key: string): void {
    // A mark a view has rendered but not attached yet has no box to be placed in:
    // everything above it computes as a plain static box, one that no longer holds
    // it once the page is attached. The next render, which attaching causes,
    // draws it.
    if (!binding.target.isConnected) return;
    const parent = portalParentOf(binding.target);
    if (parent === null) return;
    // The portal first: adopting the box is what makes it the target's
    // containing block, and so what `needsMeasuring` has to read.
    const portal = this.#portal(parent);
    const button = this.#options.spec.create(binding);
    this.#options.spec.update(button, binding);
    portal.layer.append(button);
    const record: BadgeRecord = {
      key,
      target: binding.target,
      button,
      portal,
      width: button.offsetWidth,
      height: button.offsetHeight,
      gutter: this.#options.spec.gutterOf?.(binding) ?? false,
      measured: needsMeasuring(binding.target, parent),
    };
    portal.records.push(record);
    this.#records.set(key, record);
    this.#drew = true;
  }

  /**
   * A mark can be laid out before the component around it renders (a view slots
   * its cards into a matrix that has not drawn its scroll frame yet), and the box
   * it landed in then is one the scroll passes under. An offset badge is in its
   * own `offsetParent`, so that read alone answers it; a measured one always sits
   * in some other box, so the box is searched for again.
   */
  #reparent(record: BadgeRecord): void {
    const target = record.target;
    if (!record.measured && target instanceof HTMLElement && target.offsetParent === record.portal.parent) return;
    const parent = portalParentOf(target);
    if (parent === null || parent === record.portal.parent) return;
    const from = record.portal;
    record.button.remove();
    const index = from.records.indexOf(record);
    if (index >= 0) from.records.splice(index, 1);
    if (from.records.length === 0) this.#discardPortal(from);
    const portal = this.#portal(parent);
    portal.layer.append(record.button);
    record.portal = portal;
    record.measured = needsMeasuring(target, parent);
    portal.records.push(record);
    this.#drew = true;
  }

  #portal(parent: HTMLElement): Portal {
    const existing = this.#portals.get(parent);
    if (existing !== undefined) return existing;
    adoptContainingBlock(parent);
    const layer = document.createElement('div');
    layer.className = this.#options.spec.portalClass;
    const style = document.createElement('style');
    style.textContent = `${LAYER_CSS(this.#options.spec.portalClass)}${this.#options.spec.styles}`;
    layer.append(style);
    parent.append(layer);
    const portal: Portal = { parent, layer, records: [], scrolls: isScrolling(parent) };
    this.#portals.set(parent, portal);
    return portal;
  }

  #discard(record: BadgeRecord): void {
    record.button.remove();
    this.#records.delete(record.key);
    const { portal } = record;
    const index = portal.records.indexOf(record);
    if (index >= 0) portal.records.splice(index, 1);
    if (portal.records.length > 0) return;
    this.#discardPortal(portal);
  }

  #discardPortal(portal: Portal): void {
    portal.layer.remove();
    portal.parent.removeAttribute(BADGE_GUTTER_ATTRIBUTE);
    portal.parent.style.minHeight = '';
    releaseContainingBlock(portal.parent);
    this.#portals.delete(portal.parent);
  }

  #observe(): void {
    if (typeof ResizeObserver === 'undefined') return;
    this.#resize ??= new ResizeObserver(this.#onResize);
    this.#resize.disconnect();
    for (const portal of this.#portals.values()) {
      this.#resize.observe(portal.parent);
      for (const record of portal.records) this.#resize.observe(record.target);
    }
  }

  /**
   * A view that laid its marks out again may have drawn new ones in their place
   * (a removed mark reports a size of zero): those are read again, as the host's
   * render would.
   */
  #onResize = (): void => {
    if (!this.#options.active()) return;
    if ([...this.#records.values()].some((record) => !record.target.isConnected)) {
      this.refresh();
      return;
    }
    for (const record of this.#records.values()) this.#reparent(record);
    if (this.#drew) this.#observe();
    this.#drew = false;
    this.#place();
  };

  #clear(): void {
    this.#resize?.disconnect();
    this.#stopSettle();
    for (const portal of this.#portals.values()) this.#discardPortal(portal);
    this.#portals.clear();
    this.#records.clear();
  }

  #place(): void {
    for (const portal of this.#portals.values()) this.#placePortal(portal);
  }

  #placePortal(portal: Portal): void {
    const badgeHeight = Math.max(0, ...portal.records.map((record) => record.height));
    const byTarget = new Map<Element, BadgeRecord[]>();
    for (const record of portal.records) {
      const list = byTarget.get(record.target);
      if (list === undefined) byTarget.set(record.target, [record]);
      else list.push(record);
    }
    const groups: BadgeGroup[] = [];
    const grouped: BadgeRecord[][] = [];
    for (const [target, records] of byTarget) {
      const box = boxOf(target, portal.parent, records[0]?.measured ?? false);
      for (const record of records) record.button.hidden = box === null;
      if (box === null) continue;
      grouped.push(records);
      const gutter = records.some((record) => record.gutter);
      groups.push({
        target: { left: box.left, top: box.top, right: box.left + box.width, bottom: box.top + box.height },
        widths: records.map((record) => record.width),
        gutter,
        ...(gutter ? { lineTop: box.top + firstLineOffset(target, badgeHeight) } : {}),
      });
    }
    // A scrolling parent's own box is only the window onto its content: badge
    // coordinates run over the whole content it scrolls, so a badge on a card far
    // down or far right of a matrix lands on it instead of being clamped to the
    // visible corner.
    const bounds = {
      width: portal.scrolls ? portal.parent.scrollWidth : portal.parent.clientWidth,
      height: portal.scrolls ? portal.parent.scrollHeight : portal.parent.clientHeight,
      badgeHeight,
    };
    // The gutter's badges may run past the bottom of a short parent, which grows
    // to its last badge rather than piling them up on its last line. A scroll
    // frame is never grown: it is already as tall as the content it scrolls.
    const bottom = gutterBottom(groups, bounds);
    const minHeight = bottom > 0 && !portal.scrolls ? `${Math.ceil(bottom)}px` : '';
    if (portal.parent.style.minHeight !== minHeight) portal.parent.style.minHeight = minHeight;
    const placed = layoutBadges(groups, { ...bounds, height: Math.max(bounds.height, bottom) });
    grouped.forEach((records, group) => {
      records.forEach((record, badge) => {
        const point = placed[group]?.[badge];
        if (point === undefined) return;
        const left = `${point.x}px`;
        const top = `${point.y}px`;
        if (record.button.style.left !== left) record.button.style.left = left;
        if (record.button.style.top !== top) record.button.style.top = top;
      });
    });
  }

  /**
   * An offset badge needs no loop: it is a child of the same box as its target,
   * so the layout moves both. One measured badge anywhere runs the loop for every
   * portal.
   */
  #followTargets(): void {
    const measured = [...this.#portals.values()].some((portal) => portal.records.some((record) => record.measured));
    if (!measured) {
      this.#stopLoop();
      return;
    }
    if (this.#frame !== null) return;
    this.#frame = requestAnimationFrame(this.#tick);
  }

  #stopLoop(): void {
    if (this.#frame === null) return;
    cancelAnimationFrame(this.#frame);
    this.#frame = null;
  }

  #tick = (): void => {
    this.#frame = null;
    if (!this.#options.active()) return;
    this.#place();
    this.#frame = requestAnimationFrame(this.#tick);
  };

  /**
   * Re-homes the badges once the layout they were first placed in has settled.
   * A view draws its marks in its own render and hands them to the component
   * around them through slots in the same pass, but that component renders its
   * own shadow root a microtask later (a `<dpk-matrix>` draws the scroll frame
   * the cards move in). A badge created before that frame exists resolves to the
   * box above the component, where the scroll passes under it, and sits still
   * while its card slides away horizontally.
   */
  #requestSettle(): void {
    if (this.#settleFrame !== null) return;
    this.#settleFrame = requestAnimationFrame(this.#settleTick);
  }

  #settleTick = (): void => {
    this.#settleFrame = null;
    if (!this.#options.active() || this.#settle <= 0) return;
    this.#settle -= 1;
    for (const record of this.#records.values()) this.#reparent(record);
    this.#place();
    this.#followTargets();
    // A badge that had to move may have moved into a box whose own frame is still
    // being drawn; one that did not is where it belongs already.
    if (this.#drew) {
      this.#observe();
      this.#settle = SETTLE_FRAMES;
    }
    this.#drew = false;
    if (this.#settle > 0) this.#requestSettle();
  };

  #stopSettle(): void {
    this.#settle = 0;
    this.#drew = false;
    if (this.#settleFrame === null) return;
    cancelAnimationFrame(this.#settleFrame);
    this.#settleFrame = null;
  }
}
