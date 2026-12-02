export type JsonChildResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

/**
 * The base data block is the first JSON child that another consumer has not
 * claimed: `exclude` names the attributes that mark a block as someone else's,
 * since which attributes those are is the caller's knowledge, not this module's.
 */
export const jsonChildSelector = (exclude: readonly string[] = []): string =>
  `script[type="application/json"]${exclude.map((attribute) => `:not([${attribute}])`).join('')}`;

/** `null` when the element has no JSON block at all (yet). */
export const readJsonChild = <T>(
  host: Element,
  parse: (input: unknown) => T,
  exclude: readonly string[] = [],
): JsonChildResult<T> | null => {
  const script = host.querySelector(jsonChildSelector(exclude));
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
  exclude: readonly string[] = [],
): (() => void) => {
  // `undefined` before the first read, `null` without a block.
  let text: string | null | undefined;
  const refresh = (): void => {
    const script = host.querySelector(jsonChildSelector(exclude));
    const next = script === null ? null : (script.textContent ?? '');
    if (next === text) return;
    text = next;
    const result = readJsonChild(host, parse, exclude);
    if (result !== null) onChange(result);
  };
  refresh();
  const observer = new MutationObserver(refresh);
  observer.observe(host, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
};
