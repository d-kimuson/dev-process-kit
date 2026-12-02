import { afterEach, describe, expect, it, vi } from 'vitest';

import { askToShow, findTarget, isShown, REVEAL_TARGET_EVENT, type RevealTargetDetail } from './reveal';

const RECTS = [new DOMRect(0, 0, 40, 20)] as unknown as DOMRectList;

/** happy-dom draws every element, so a test says which ones are on screen. */
const drawn = (element: Element, shown: boolean): void => {
  vi.spyOn(element, 'getClientRects').mockReturnValue(shown ? RECTS : ([] as unknown as DOMRectList));
};

const mount = (): { host: HTMLElement; pane: HTMLElement; target: HTMLElement } => {
  const host = document.createElement('div');
  host.innerHTML = '<div id="pane" hidden><span data-dpk-target="element:lending/code"></span></div>';
  document.body.append(host);
  const pane = host.querySelector<HTMLElement>('#pane')!;
  const target = host.querySelector<HTMLElement>('[data-dpk-target]')!;
  drawn(pane, false);
  drawn(target, false);
  return { host, pane, target };
};

const ref = 'element:lending/code';

afterEach(() => {
  document.body.replaceChildren();
});

describe('reveal', () => {
  it('asks the component that hides a target to show it, then finds it drawn', async () => {
    const { host, pane, target } = mount();
    const seen: RevealTargetDetail[] = [];
    pane.addEventListener(REVEAL_TARGET_EVENT, (event) => {
      if (!(event instanceof CustomEvent)) throw new Error('not a custom event');
      seen.push(event.detail as RevealTargetDetail);
      event.preventDefault();
      pane.hidden = false;
      drawn(target, true);
    });

    expect(isShown(findTarget(host, ref)!)).toBe(false);
    await expect(askToShow(target, ref)).resolves.toBe(true);
    expect(seen).toEqual([{ ref }]);
    const found = findTarget(host, ref);
    expect(found).toBe(target);
    expect(isShown(found!)).toBe(true);
  });

  it('crosses a shadow root to reach the component that hides the target', async () => {
    const { pane, target } = mount();
    const inner = document.createElement('div');
    const shadow = pane.attachShadow({ mode: 'open' });
    shadow.append(inner);
    inner.append(target);
    pane.addEventListener(REVEAL_TARGET_EVENT, (event) => {
      event.preventDefault();
      drawn(target, true);
    });

    await expect(askToShow(target, ref)).resolves.toBe(true);
  });

  it('is a cancelable, composed event carrying the target', async () => {
    const { target } = mount();
    const listener = vi.fn();
    document.addEventListener(REVEAL_TARGET_EVENT, listener);
    await askToShow(target, ref);

    expect(listener).toHaveBeenCalledTimes(1);
    const event = listener.mock.calls[0]?.[0] as CustomEvent<RevealTargetDetail>;
    expect(event.cancelable).toBe(true);
    expect(event.bubbles).toBe(true);
    expect(event.composed).toBe(true);
    expect(event.detail).toEqual({ ref });
    document.removeEventListener(REVEAL_TARGET_EVENT, listener);
  });

  it('reports a target no component took the request for, and leaves it hidden', async () => {
    const { host, target } = mount();

    await expect(askToShow(target, ref)).resolves.toBe(false);
    expect(isShown(findTarget(host, ref)!)).toBe(false);
  });

  it('waits for the draw that shows the target, not only for the request', async () => {
    const { target } = mount();
    target.addEventListener(REVEAL_TARGET_EVENT, (event) => {
      event.preventDefault();
      requestAnimationFrame(() => drawn(target, true));
    });

    await expect(askToShow(target, ref)).resolves.toBe(true);
    expect(isShown(target)).toBe(true);
  });

  it('does not ask for a target already on screen', async () => {
    const { target } = mount();
    drawn(target, true);
    const listener = vi.fn();
    target.addEventListener(REVEAL_TARGET_EVENT, listener);

    await expect(askToShow(target, ref)).resolves.toBe(true);
    expect(listener).not.toHaveBeenCalled();
  });
});
