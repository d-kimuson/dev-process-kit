export type JsonChildResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

// Mirrors `core/element.ts`'s own `BASE_SELECTOR`: a board may sit beside a `data-dpk-changes` or a
// `data-dpk-grill` script, and neither is this element's own base data. The attribute names are literals
// here because `lib/` keeps no dependency on `core/`.
export const JSON_CHILD_SELECTOR = 'script[type="application/json"]:not([data-dpk-changes]):not([data-dpk-grill])';

/** `null` when the element has no JSON block at all (yet). */
export const readJsonChild = <T>(host: Element, parse: (input: unknown) => T): JsonChildResult<T> | null => {
  const script = host.querySelector(JSON_CHILD_SELECTOR);
  if (!script) return null;
  const text = script.textContent ?? '';
  if (text.trim() === '') return { ok: false, error: 'JSON block is empty' };
  try {
    return { ok: true, value: parse(JSON.parse(text)) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
};

/**
 * Reads the JSON child now, and again whenever its text changes, since a parser may append it later.
 * A block that is present but invalid is reported at once rather than awaited.
 */
export const observeJsonChild = <T>(
  host: Element,
  parse: (input: unknown) => T,
  onChange: (result: JsonChildResult<T>) => void,
): (() => void) => {
  // `undefined` before the first read, `null` without a block.
  let text: string | null | undefined;
  const refresh = (): void => {
    const script = host.querySelector(JSON_CHILD_SELECTOR);
    const next = script === null ? null : (script.textContent ?? '');
    if (next === text) return;
    text = next;
    const result = readJsonChild(host, parse);
    if (result !== null) onChange(result);
  };
  refresh();
  const observer = new MutationObserver(refresh);
  observer.observe(host, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
};
