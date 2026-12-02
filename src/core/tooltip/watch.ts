import {
  cleanLabelText,
  shortenedLabelAt,
  shortenedLabelWithin,
  titledAncestorOf,
  type ShortenedLabel,
} from './shortened-text';
import { labelTooltipOf, type LabelTooltipContent } from './surface';

/**
 * How long the pointer rests on a label before its full text is offered. Long
 * enough that a pointer crossing the drawing on its way somewhere else does not
 * flash tooltips, short enough that a label left under the pointer explains itself.
 */
export const LABEL_TOOLTIP_DELAY = 400;

/**
 * Shows the full text of every label the drawing under `scope` shortens, on
 * hover and on keyboard focus.
 *
 * Hover waits out {@link LABEL_TOOLTIP_DELAY}, focus does not: a pointer is
 * often just passing over the drawing, but a reader who tabs to a node means to
 * be there. The tooltip is one element per document (`labelTooltipOf`) and
 * never takes the pointer, so hovering a label while dragging, clicking or
 * selecting text still reaches the drawing. A `title` the drawing already put on
 * the label — usually a description — is drawn as a second line and held back
 * while the tooltip is up, so the browser's own tooltip does not follow it.
 *
 * Call it from an element's `connectedCallback`; the returned function undoes it.
 */
export const watchShortenedLabels = (scope: HTMLElement): (() => void) => {
  const tooltip = labelTooltipOf(scope);
  const owner = scope.ownerDocument;
  const listeners = new AbortController();
  const { signal } = listeners;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let hovered: Element | null = null;
  let shownFor: Element | null = null;
  let suppressed: { readonly element: Element; readonly title: string } | null = null;

  const clearTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const releaseTitle = (): void => {
    if (suppressed === null) return;
    suppressed.element.setAttribute('title', suppressed.title);
    suppressed = null;
  };

  const hide = (): void => {
    clearTimer();
    hovered = null;
    shownFor = null;
    releaseTitle();
    tooltip.hide();
  };

  /**
   * Holds the browser's own tooltip back while this one explains the label. A
   * title already emptied by another watcher on the same label is not captured
   * again, so the element keeps the value it started with — the one that is put
   * back when the tooltip goes.
   */
  const holdTitle = (titled: Element | null): string => {
    if (titled === null) return '';
    const title = cleanLabelText(titled.getAttribute('title') ?? '');
    if (title === '') return '';
    suppressed = { element: titled, title };
    titled.setAttribute('title', '');
    return title;
  };

  const contentOf = (found: ShortenedLabel): LabelTooltipContent => {
    const title = holdTitle(titledAncestorOf(found.element, scope));
    return { text: found.text, detail: title === '' || title === found.text ? null : title };
  };

  const present = (found: ShortenedLabel): void => {
    hovered = found.element;
    shownFor = found.element;
    tooltip.show(found.element, contentOf(found));
  };

  const onPointerOver = (event: PointerEvent): void => {
    const found = shortenedLabelAt(event.composedPath(), scope);
    if (found === null) {
      if (hovered !== null || shownFor !== null) hide();
      return;
    }
    if (found.element === hovered) return;
    hide();
    hovered = found.element;
    timer = setTimeout(() => {
      timer = null;
      present(found);
    }, LABEL_TOOLTIP_DELAY);
  };

  /** The label a focused element draws inside itself, which its own path does not reach. */
  const focusedLabelWithin = (path: readonly EventTarget[], scope: Node): ShortenedLabel | null => {
    const focused = path[0];
    if (!(focused instanceof Element) || focused === scope) return null;
    return shortenedLabelWithin(focused);
  };

  const onPointerOut = (event: PointerEvent): void => {
    // The browser retargets `relatedTarget` to the shadow host, so the path of
    // the event that left is what tells whether the pointer was on the label.
    if ((shownFor ?? hovered) === null) return;
    if (!event.composedPath().includes(shownFor ?? hovered ?? scope)) return;
    hide();
  };

  const onFocusIn = (event: FocusEvent): void => {
    const path = event.composedPath();
    const found = shortenedLabelAt(path, scope) ?? focusedLabelWithin(path, scope);
    if (found === null) return;
    hide();
    present(found);
  };

  const onFocusOut = (): void => {
    if (shownFor !== null) hide();
  };

  const onDismiss = (): void => hide();

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') hide();
  };

  const passive = { capture: true, passive: true, signal } as const;
  scope.addEventListener('pointerover', onPointerOver, { signal });
  scope.addEventListener('pointerout', onPointerOut, { signal });
  scope.addEventListener('focusin', onFocusIn, { signal });
  scope.addEventListener('focusout', onFocusOut, { signal });
  owner.addEventListener('scroll', onDismiss, passive);
  owner.addEventListener('pointerdown', onDismiss, passive);
  owner.addEventListener('wheel', onDismiss, passive);
  owner.addEventListener('keydown', onKeyDown, { signal });

  return () => {
    listeners.abort();
    hide();
  };
};
