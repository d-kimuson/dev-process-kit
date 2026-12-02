export const closestLang = (node: Node): string | null => {
  let current: Node | null = node;
  while (current !== null) {
    if (current instanceof Element) {
      const lang = current.getAttribute('lang');
      if (lang !== null) return lang;
    }
    current = current instanceof ShadowRoot ? current.host : current.parentNode;
  }
  return null;
};
