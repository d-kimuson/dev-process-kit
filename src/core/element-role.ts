/**
 * What an element is to a page, declared by its own class and read off the
 * custom element registry: a page's content is a view or a board, and an
 * author's panel section stands beside that content. A tag name says where an
 * element is registered, not what the shell should do with it.
 */
export type ElementRole = 'view' | 'board' | 'panel-section';

type RoleDeclaringConstructor = { readonly dpkRole?: ElementRole };

/** Declared on a class every one of its elements shares, so the role is known from the registry. */
export const roleOf = (element: Element): ElementRole | null => {
  // `null` for an element whose class no entry has defined yet: it declares nothing.
  const declaring: unknown = customElements.get(element.localName);
  return isRoleDeclaring(declaring) ? (declaring.dpkRole ?? null) : null;
};

const isRoleDeclaring = (value: unknown): value is RoleDeclaringConstructor => {
  if (typeof value !== 'function' || !('dpkRole' in value)) return false;
  const role: unknown = value.dpkRole;
  return role === 'view' || role === 'board' || role === 'panel-section';
};

export const hasRole = (element: Element, role: ElementRole): boolean => roleOf(element) === role;
