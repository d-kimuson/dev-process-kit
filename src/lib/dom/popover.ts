import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  size as fitSize,
  type VirtualElement,
  type Placement,
  type Boundary,
} from '@floating-ui/dom';

export type PopoverAnchor = { readonly top: number; readonly bottom: number; readonly right: number };
export type PopoverSize = { readonly width: number; readonly height: number };
export type PopoverOptions = {
  readonly placement?: Placement;
  readonly trackTransform?: boolean;
  /**
   * Keeps the popover from flipping or shifting past this element's edges on top of the plain viewport
   * boundary, so it never escapes into chrome the host page draws above or beside it. Defaults to the
   * viewport alone.
   */
  readonly boundary?: Boundary;
};
export const pointAnchor = (x: number, y: number): PopoverAnchor => ({ top: y, bottom: y, right: x });

/** Fixed top-layer coordinates never include document scroll offsets; the owner must dispose the
 * observer on replacement, close, and disconnection. */
export const openPopover = (
  element: HTMLElement,
  anchor: Element | PopoverAnchor,
  size: PopoverSize,
  options: PopoverOptions = {},
): (() => void) => {
  if (typeof element.showPopover !== 'function') return () => {};
  try {
    element.showPopover();
  } catch {
    return () => {};
  }
  let active = true;
  let revision = 0;
  const reference: Element | VirtualElement =
    anchor instanceof Element
      ? anchor
      : {
          getBoundingClientRect: () => ({
            x: anchor.right,
            y: anchor.top,
            left: anchor.right,
            right: anchor.right,
            top: anchor.top,
            bottom: anchor.bottom,
            width: 0,
            height: anchor.bottom - anchor.top,
          }),
        };
  // A custom property, not an inline width: the surface's own CSS decides how
  // wide it ends up, and one sized by its text can say so.
  element.style.setProperty('--dpk-popover-width', `${size.width}px`);
  element.style.setProperty('--dpk-popover-max-height', `${size.height}px`);
  // The UA's `[popover]` rule pins all four insets (`inset: 0`) and centres the box with `margin: auto`,
  // so a surface whose own CSS did not unset them would ignore the coordinates below. The helper always
  // places the box itself, so the insets it does not compute are cleared here.
  element.style.inset = 'auto';
  const update = (): void => {
    const request = ++revision;
    void computePosition(reference, element, {
      strategy: 'fixed',
      placement: options.placement ?? 'bottom-end',
      middleware: [
        offset(8),
        flip({
          padding: 8,
          fallbackAxisSideDirection: 'end',
          ...(options.boundary === undefined ? {} : { boundary: options.boundary }),
        }),
        shift({ padding: 8, ...(options.boundary === undefined ? {} : { boundary: options.boundary }) }),
        fitSize({
          padding: 8,
          ...(options.boundary === undefined ? {} : { boundary: options.boundary }),
          apply: ({ availableWidth, availableHeight }) => {
            if (!active || request !== revision) return;
            element.style.setProperty('--dpk-popover-width', `${Math.max(0, Math.min(size.width, availableWidth))}px`);
            element.style.setProperty(
              '--dpk-popover-max-height',
              `${Math.max(0, Math.min(size.height, availableHeight))}px`,
            );
          },
        }),
      ],
    })
      .then(({ x, y }) => {
        if (!active || request !== revision || !element.isConnected) return;
        element.style.left = `${x}px`;
        element.style.top = `${y}px`;
      })
      .catch(() => {
        /* The reference may have left the document during measurement. */
      });
  };
  const dispose = autoUpdate(reference, element, update, {
    animationFrame: options.trackTransform ?? false,
    elementResize: typeof ResizeObserver !== 'undefined',
    layoutShift: typeof IntersectionObserver !== 'undefined',
  });
  return () => {
    active = false;
    dispose();
  };
};

export const closePopover = (element: HTMLElement | null | undefined): void => {
  if (!element || typeof element.hidePopover !== 'function') return;
  try {
    element.hidePopover();
  } catch {
    /* already hidden or removed */
  }
};
