import { LitElement, html, nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { Locale } from '../../core/i18n';
import type { ActionTarget, DraftAction } from '../../core/types';

import { findNodeTarget, nodeTargetOf } from '../../core/element-comment/locator';
import { COMMENT_MODE_OFF, reduceCommentMode, type CommentMode } from '../../core/element-comment/mode';
import { nearestCommentTarget, pickableAt } from '../../core/element-comment/pick';
import { elementCommentPins, pinTitle } from '../../core/element-comment/present';
import {
  ELEMENT_COMMENT_EXIT_EVENT,
  type ElementCommentLabel,
  type ElementCommentSubmission,
} from '../../core/element-comment/surface';
import { pickedElement } from '../../core/element-comment/target';
import { coreMessages } from '../../core/messages';
import { pageLocalRef, pageLocalTarget } from '../../core/page/page-target';
import { targetRef } from '../../core/target';
import { controls, popoverSurface, tokens } from '../../core/theme';
import { queryAllDeep } from '../../lib/dom/deep';
import { placeBoxOver, placeMarkOver } from '../../lib/dom/overlay';
import { CommentPopoverController } from '../comment-composer/controller';
import { elementCommentStyles, renderElementCommentLayer } from './view';

/** The comment on an element: no kinds, one review comment for the agent. */
type OverlayMode = CommentMode<ActionTarget, 'comment'>;

const PIN_REF_ATTRIBUTE = 'data-dpk-target';
const PIN_COMMENT_ATTRIBUTE = 'data-dpk-comment';

/**
 * `<dpk-internal-element-comment-overlay>` — the shell's element comment mode,
 * drawn over the page: the box under the pointer with a label naming it, a pin
 * on every comment the page can show, and the composer anchored at the element
 * the reader picked.
 *
 * The mode listens on the page rather than laying a sheet over it, so the
 * kit's own chrome (the rail, the review panel, dialogs, menus, the composer
 * itself) keeps working while the mode is on: only what the shell marks as
 * content is pickable (`data-dpk-pick`).
 */
export class DpkInternalElementCommentOverlay extends LitElement {
  static override styles: CSSResultGroup = [tokens, controls, popoverSurface, elementCommentStyles];

  static override properties = {
    active: { type: Boolean },
    comments: { attribute: false },
    locale: { type: String },
    labelOf: { attribute: false },
    onComment: { attribute: false },
  };

  declare active: boolean;
  /** The draft's comments: the pins of the ones this page can show. */
  declare comments: readonly DraftAction[];
  declare locale: Locale;
  /** The composer's name for a target: the template's label, or the locator's. */
  declare labelOf: ElementCommentLabel | null;
  declare onComment: ElementCommentSubmission | null;

  readonly #popovers = new CommentPopoverController(this);
  #mode: OverlayMode = COMMENT_MODE_OFF;
  #hover: Element | null = null;
  #anchor: Element | null = null;
  #placement: number | null = null;
  #watching = false;

  constructor() {
    super();
    this.active = false;
    this.comments = [];
    this.locale = 'en';
    this.labelOf = null;
    this.onComment = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.active) this.#watch();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#unwatch();
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (!changed.has('active')) return;
    if (this.active) {
      this.#mode = reduceCommentMode(this.#mode, { kind: 'toggle' }, 'comment');
      this.#watch();
    } else {
      this.#mode = COMMENT_MODE_OFF;
      this.#hover = null;
      this.#anchor = null;
      this.#popovers.close();
      this.#unwatch();
    }
  }

  protected override updated(): void {
    this.#popovers.sync(this.renderRoot.querySelector<HTMLElement>('.comment-pop'));
    this.#place();
  }

  protected override render(): TemplateResult | typeof nothing {
    if (!this.active) return nothing;
    return html`${renderElementCommentLayer(elementCommentPins(this.comments))}
    ${this.#popovers.render({
      locale: this.locale,
      submit: (target, body) => this.#submit(target, body),
    })}`;
  }

  // ------------------------------------------------------------------ picking

  #watch(): void {
    if (this.#watching) return;
    this.#watching = true;
    window.addEventListener('pointermove', this.#onPointerMove, true);
    window.addEventListener('mousedown', this.#onMouseDown, true);
    window.addEventListener('click', this.#onClick, true);
    window.addEventListener('keydown', this.#onKeyDown, true);
    window.addEventListener('scroll', this.#onScroll, { capture: true, passive: true });
    window.addEventListener('resize', this.#onScroll);
  }

  #unwatch(): void {
    if (!this.#watching) return;
    this.#watching = false;
    window.removeEventListener('pointermove', this.#onPointerMove, true);
    window.removeEventListener('mousedown', this.#onMouseDown, true);
    window.removeEventListener('click', this.#onClick, true);
    window.removeEventListener('keydown', this.#onKeyDown, true);
    window.removeEventListener('scroll', this.#onScroll, true);
    window.removeEventListener('resize', this.#onScroll);
    if (this.#placement !== null) cancelAnimationFrame(this.#placement);
    this.#placement = null;
  }

  #onPointerMove = (event: PointerEvent): void => {
    const hit = pickableAt(event.clientX, event.clientY);
    if (hit === this.#hover) return;
    this.#hover = hit;
    this.#place();
  };

  /** The click is the pick, so the page's own controls never run under it. */
  #onMouseDown = (event: MouseEvent): void => {
    if (pickableAt(event.clientX, event.clientY) !== null) event.preventDefault();
  };

  #onClick = (event: MouseEvent): void => {
    const hit = pickableAt(event.clientX, event.clientY);
    if (hit === null) return;
    event.preventDefault();
    event.stopPropagation();
    this.#pick(hit);
  };

  #onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    this.dispatchEvent(new CustomEvent(ELEMENT_COMMENT_EXIT_EVENT, { bubbles: true, composed: true }));
  };

  #onScroll = (): void => {
    this.#place();
  };

  #pick(element: Element): void {
    const target = nearestCommentTarget(element) ?? nodeTargetOf(element);
    this.#anchor = element;
    this.#mode = reduceCommentMode(this.#mode, { kind: 'pick', target }, 'comment');
    this.#anchor = element;
    const picked = pickedElement(element);
    this.#popovers.open(
      targetRef(target),
      element,
      this.#labelOf(target, element),
      picked.quote === undefined ? {} : { quote: picked.quote },
    );
    this.requestUpdate();
  }

  #labelOf(target: ActionTarget, element: Element): string {
    return this.labelOf?.(target, element) ?? targetRef(target);
  }

  #submit(target: string, body: string): boolean {
    const element = this.#pickedElement() ?? this.#anchor;
    if (element === null) return false;
    const accepted = this.onComment?.(target, body, element) ?? false;
    if (!accepted) return false;
    this.#mode = reduceCommentMode(this.#mode, { kind: 'submitted' }, 'comment');
    this.requestUpdate();
    return true;
  }

  // ---------------------------------------------------------------- placement

  /** The element being commented on: the picked one, or the one its target names again after a redraw. */
  #pickedElement(): Element | null {
    if (this.#anchor !== null && this.#anchor.isConnected) return this.#anchor;
    if (this.#mode.kind !== 'composing') return null;
    const target = this.#mode.target;
    const found =
      target.type === 'node'
        ? findNodeTarget(document, pageLocalTarget(target).id)
        : findCommentTarget(document, targetRef(target));
    if (found !== null) this.#anchor = found;
    return this.#anchor;
  }

  #place(): void {
    const layer = this.renderRoot.querySelector<HTMLElement>('.dpk-pick-layer');
    if (layer === null) return;
    const origin = { left: 0, top: 0 };
    const hover = layer.querySelector<HTMLElement>('.dpk-pick-hover');
    const label = layer.querySelector<HTMLElement>('.dpk-pick-label');
    if (hover !== null) placeBoxOver(hover, this.#hover, origin);
    if (label !== null) {
      if (this.#hover === null) {
        label.hidden = true;
      } else {
        label.hidden = false;
        label.textContent = this.#labelOf(nearestCommentTarget(this.#hover) ?? nodeTargetOf(this.#hover), this.#hover);
        placeMarkOver(label, this.#hover, origin, 'left');
      }
    }
    const picked = layer.querySelector<HTMLElement>('.dpk-pick-picked');
    if (picked !== null) placeBoxOver(picked, this.#pickedElement(), origin);
    this.#placePins(layer, origin);
  }

  /**
   * Numbers the pins in draft order among the ones this page can show, and
   * puts each on its element; a pin whose element is gone stays hidden, the
   * way a mark of the prototype's own UI comment mode does.
   */
  #placePins(layer: HTMLElement, origin: { readonly left: number; readonly top: number }): void {
    const messages = coreMessages(this.locale);
    let number = 0;
    for (const pin of layer.querySelectorAll<HTMLElement>('.dpk-pick-pin')) {
      const element = pinElement(pin);
      if (element === null) {
        pin.hidden = true;
        continue;
      }
      number += 1;
      pin.textContent = String(number);
      pin.title = pinTitle(messages, number, pin.dataset['body'] ?? '');
      placeMarkOver(pin, element, origin, 'right');
    }
  }
}

/** The element a pin's comment is about: its locator, or the element carrying the target it names. */
const pinElement = (pin: HTMLElement): Element | null => {
  const type = pin.dataset['type'] ?? '';
  const locator = pin.dataset['locator'] ?? '';
  // A comment stored inside a page names its locator with the page appended.
  if (type === 'node') return findNodeTarget(document, pageLocalTarget({ type, id: locator }).id);
  return findCommentTarget(document, pin.dataset['ref'] ?? '');
};

/**
 * The element whose `data-dpk-target` / `data-dpk-comment` carries `ref`,
 * through shadow roots. A target stored inside a page carries its page as
 * `@<page>` (`element:card/x@kanban`), which the markup itself does not.
 */
const findCommentTarget = (root: ParentNode, ref: string): Element | null => {
  const refs = [ref, pageLocalRef(ref)];
  const marked = queryAllDeep(root, `[${PIN_REF_ATTRIBUTE}], [${PIN_COMMENT_ATTRIBUTE}]`);
  return (
    marked.find((element) =>
      refs.includes(element.getAttribute(PIN_REF_ATTRIBUTE) ?? element.getAttribute(PIN_COMMENT_ATTRIBUTE) ?? ''),
    ) ?? null
  );
};

export const defineElementCommentOverlay = (): void => {
  if (!customElements.get('dpk-internal-element-comment-overlay')) {
    customElements.define('dpk-internal-element-comment-overlay', DpkInternalElementCommentOverlay);
  }
};
