/** Remembers the JSON signature of the last value it accepted, so a caller acts only when that value changes. */
export class ChangedSignature {
  #last = '';

  /** `true` when `value` differs from the last accepted one, which it then replaces. */
  accept(value: unknown): boolean {
    const signature = JSON.stringify(value);
    if (signature === this.#last) return false;
    this.#last = signature;
    return true;
  }

  /** Forgets the last accepted value, so the next `accept` returns `true`. */
  reset(): void {
    this.#last = '';
  }
}
