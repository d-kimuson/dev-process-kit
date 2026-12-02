import { CHANGES_ATTRIBUTE } from '../changes';
import { GRILL_ATTRIBUTE } from '../grill';

/**
 * A view or board may sit beside a change log and a questions block; neither is
 * its own base data.
 */
export const BASE_DATA_EXCLUDE: readonly string[] = [CHANGES_ATTRIBUTE, GRILL_ATTRIBUTE];

/**
 * A base block is not necessarily there when the element upgrades: a parser may
 * stream the HTML, an agent may write the JSON after the markup, and the block
 * may be invalid when it first appears and be fixed later.
 */
export type BaseRead<S> = {
  readonly state: S;
  /** `null` once the block reads. */
  readonly error: string | null;
};

export type BaseSource<S> = {
  readonly host: Element;
  /** For log lines. */
  readonly name: () => string;
  readonly script: () => Element | null;
  readonly parse: (input: unknown) => S;
  readonly empty: () => S;
  /**
   * Whether having no readable block is normal: a page the draft added starts
   * without one, and the agent writes it from the draft.
   */
  readonly optional: () => boolean;
  readonly onChange: (read: BaseRead<S>) => void;
};

const EMPTY_BLOCK = 'the <script type="application/json"> child is empty';
const MISSING_BLOCK = 'no <script type="application/json"> child found';

export class BaseDataController<S> {
  readonly #source: BaseSource<S>;
  /** The text last read; `undefined` before the first read, `null` without a block. */
  #text: string | null | undefined;
  #error: string | null = null;
  #observer: MutationObserver | undefined;

  constructor(source: BaseSource<S>) {
    this.#source = source;
  }

  get error(): string | null {
    return this.#error;
  }

  read(): S {
    return this.#adopt(this.#textOf()).state;
  }

  observe(): void {
    if (this.#observer !== undefined) return;
    this.#observer = new MutationObserver(() => this.#refresh());
    this.#observer.observe(this.#source.host, { childList: true, subtree: true, characterData: true });
  }

  disconnect(): void {
    this.#observer?.disconnect();
    this.#observer = undefined;
  }

  #refresh(): void {
    const text = this.#textOf();
    if (text === this.#text) return;
    this.#source.onChange(this.#adopt(text));
  }

  #textOf(): string | null {
    const script = this.#source.script();
    return script === null ? null : (script.textContent ?? '');
  }

  #adopt(text: string | null): BaseRead<S> {
    this.#text = text;
    if (text === null || text.trim().length === 0) {
      // An optional block may still arrive, so its absence is not an error.
      if (this.#source.optional()) {
        this.#error = null;
      } else {
        this.#error = text === null ? MISSING_BLOCK : EMPTY_BLOCK;
        console.warn(
          `[dev-process-kit] ${this.#source.name()} has ${text === null ? 'no' : 'an empty'} base JSON; starting from an empty state.`,
        );
      }
      return { state: this.#source.empty(), error: this.#error };
    }
    try {
      const state = this.#source.parse(JSON.parse(text));
      this.#error = null;
      return { state, error: null };
    } catch (error) {
      console.error('[dev-process-kit] invalid base data:', error);
      this.#error = error instanceof Error ? error.message : String(error);
      return { state: this.#source.empty(), error: this.#error };
    }
  }
}
