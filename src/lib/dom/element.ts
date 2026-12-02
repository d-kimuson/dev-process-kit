/**
 * `event.target` and queried nodes are typed loosely, and `instanceof` keeps the narrowing honest where a
 * type assertion would only silence the compiler.
 */
export const elementOf = <T extends Element>(value: unknown, type: new () => T): T | null => {
  return value instanceof type ? value : null;
};
