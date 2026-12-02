export const parseAddress = (input: string, current: string): URL | null => {
  const text = input.trim();
  if (text === '') return null;
  try {
    if (text.startsWith('/')) return new URL(text, current);
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
};

export const addressKey = (url: URL): string => `${url.origin}${url.pathname.replace(/\/+$/, '')}`;

export const sameAddress = (a: string, b: string, current: string): boolean => {
  const left = parseAddress(a, current);
  const right = parseAddress(b, current);
  return left !== null && right !== null && addressKey(left) === addressKey(right);
};

export const typedAddress = (input: string, current: string): string => {
  const text = input.trim();
  if (text.startsWith('/')) return parseAddress(text, current)?.href ?? text;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
};

export const hostOf = (url: string): string => {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
};
