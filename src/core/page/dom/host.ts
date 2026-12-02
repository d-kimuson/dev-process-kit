import type { Locale } from '../../i18n';
import type {
  ActionInput,
  ActionTarget,
  BatchDispatchOutcome,
  DispatchOutcome,
  Navigation,
  NavigationPatch,
} from '../../types';

/**
 * A page holds one view or board as its content and leaves the draft, the hash
 * and the review to the app: everything the content would have done to its own
 * shell goes through this host, with targets already in the app's terms.
 */
import { composedParent } from '../../../lib/dom/deep';
import { PAGE_NAME_PATTERN, resolvePageTarget } from '../page-target';

export const PAGE_TAG = 'dpk-page';
export const APP_TAG = 'dpk-app';
export const PAGE_NAME_ATTRIBUTE = 'name';
export const DRAFT_PAGE_ATTRIBUTE = 'data-dpk-draft-page';

/**
 * Whether the element is a page the draft added, or the content that page holds.
 * Its content reads it to know that it may start without a base JSON, which the
 * agent writes from the draft.
 */
export const inDraftPage = (element: Element): boolean =>
  element.hasAttribute(DRAFT_PAGE_ATTRIBUTE) || element.parentElement?.hasAttribute(DRAFT_PAGE_ATTRIBUTE) === true;

/** The app publishes its host under this key, so a page can find it without importing the app. */
export const PAGE_HOST: unique symbol = Symbol.for('dev-process-kit.page-host');

export type PageHost = {
  locale(): Locale;
  theme(): string | undefined;
  navigation(): Navigation;
  pageNames(): ReadonlySet<string>;
  dispatch(input: ActionInput): DispatchOutcome;
  dispatchBatch(inputs: readonly ActionInput[]): BatchDispatchOutcome;
  editComment(id: string, body: string): DispatchOutcome;
  removeAction(id: string): void;
  clearActions(): void;
  navigate(patch: NavigationPatch, options?: { replace?: boolean }): void;
  hashFor(patch: NavigationPatch): string;
  requestComment(target: string, options?: { readonly quote?: string }): void;
};

const readName = (element: Element): string | null => {
  const name = element.getAttribute(PAGE_NAME_ATTRIBUTE);
  return name !== null && PAGE_NAME_PATTERN.test(name) ? name : null;
};

type PageHostHolder = Element & { readonly [PAGE_HOST]?: unknown };

const holdsPageHost = (element: Element): element is PageHostHolder => PAGE_HOST in element;

const publishedHost = (element: Element): PageHost | null => {
  if (!holdsPageHost(element)) return null;
  const host = element[PAGE_HOST];
  return isPageHost(host) ? host : null;
};

/**
 * Read from the markup alone: the page may not be upgraded yet when its content
 * connects.
 */
export const pageNameOf = (element: Element): string | null => {
  const parent = element.parentElement;
  return parent?.localName === PAGE_TAG ? readName(parent) : null;
};

export const appPageNameOf = (element: Element): string | null =>
  element.parentElement?.localName === APP_TAG ? readName(element) : null;

/**
 * The page an element of a page's content belongs to, wherever in the content's
 * shadow roots it sits: the nearest page above it, and that page's host.
 */
export const pageAround = (
  element: Element,
): { readonly name: string | null; readonly host: PageHost | null } | null => {
  for (let node: Node | null = element; node !== null; node = composedParent(node)) {
    if (node instanceof Element && node.localName === PAGE_TAG) {
      return { name: readName(node), host: publishedHost(node) };
    }
  }
  return null;
};

export const pageHostOf = (element: Element): PageHost | null => {
  const page = element.parentElement;
  if (page === null || page.localName !== PAGE_TAG) return null;
  return publishedHost(page);
};

/**
 * Resolves once the app has handed the page its part of the draft and its
 * navigation, which is what a page content's `api.ready` waits for. `null`
 * outside a page.
 */
export const pageDeliveryOf = (element: Element): Promise<void> | null => {
  const page = element.parentElement;
  if (page === null || page.localName !== PAGE_TAG) return null;
  const delivered: unknown = Reflect.get(page, 'delivered');
  return delivered instanceof Promise ? delivered : null;
};

export const appHostOf = (element: Element): PageHost | null => {
  const app = element.parentElement;
  if (app === null || app.localName !== APP_TAG) return null;
  return publishedHost(app);
};

const isPageHost = (value: unknown): value is PageHost =>
  typeof value === 'object' && value !== null && 'dispatch' in value && 'navigation' in value;

/**
 * `target` as the page that holds `element` names it: inside a page of an app a
 * target is stored with the page appended (`section:summary@design-doc`), which
 * is what the app's own definitions answer for. A target outside a page, or one
 * that already names one, comes back unchanged.
 */
export const pageScopedTarget = (target: ActionTarget | null, element: Element | null): ActionTarget | null => {
  if (target === null || element === null) return target;
  const page = pageAround(element);
  if (page === null || page.name === null || page.host === null) return target;
  return resolvePageTarget(target, page.name, page.host.pageNames());
};

/** The page a grill mark sits in, walking out through shadow roots. */
export const pageOfMark = (mark: Element): string | null => {
  let node: Element | null = mark;
  while (node !== null) {
    const page = pageNameOf(node);
    if (page !== null) return page;
    const root = node.getRootNode();
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return null;
};
