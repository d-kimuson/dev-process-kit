import { LitElement, css, html, nothing, type CSSResultGroup, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import {
  clearTags,
  setTagMatch,
  tagStateMatches,
  toggleTag,
  type TagMatch,
  type TagState,
} from '../../boards/base/model';
import { toTagMatch } from '../../core/board-model';
import { LocaleController } from '../../core/locale-controller';
import { SelectController } from '../../core/select/controller';
import { controls, tokens } from '../../core/theme';
import { observeJsonChild } from '../../lib/dom/base-data';
import { tagFilterMessages, type TagFilterMessages } from './messages';
import { normalizeOptions, parseTagFilterData, type TagFilterOption } from './model';

/** Short on purpose: the mode sits inside the chips' own row, so it reads as a word between them. */
const MATCH_LABELS: Readonly<Record<TagMatch, string>> = { all: 'AND', any: 'OR' };

const MATCH_OPTIONS = (['all', 'any'] as const).map((value) => ({ value, label: MATCH_LABELS[value] }));

/**
 * `<dpk-tag-filter>` — a row of tag chips with an AND / OR match mode
 * (AND by default): the filter row every board uses.
 *
 * Give the tags as the `tags` property or a JSON child (a list, or
 * `{ "tags": [...], "active": [...], "match": "any" }`); a tag is a name or
 * `{ "tag", "count" }`. The reader's pick is view state: it is never recorded
 * in the draft. Every change fires `dpk-tag-filter-change` with
 * `{ active, match }`, and `passes(tags)` answers whether an item's tags pass.
 *
 * With no tags to filter by there is nothing to filter and nothing to call a
 * match mode about, so the whole row renders nothing instead of an empty bar.
 * A match mode is only offered once two tags can differ under it.
 */
export class DpkTagFilter extends LitElement {
  static override styles: CSSResultGroup = [
    tokens,
    controls,
    css`
      :host {
        display: block;
        flex-shrink: 0;
      }

      .diagram-tags {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        padding: 7px 12px;
        border-bottom: 1px solid var(--dpk-rule);
        background: var(--dpk-paper);
      }

      :host([bare]) .diagram-tags {
        padding: 0;
        border-bottom: 0;
        background: none;
      }

      /*
       * Inside a host's control row on a narrow screen, the chips stay on one
       * line that scrolls sideways: wrapped, a board with many tags spent
       * several rows of a phone's height before its diagram began.
       */
      @media (max-width: 720px) {
        :host([bare]) .diagram-tags {
          flex-wrap: nowrap;
          overflow-x: auto;
          scrollbar-width: none;
        }

        :host([bare]) .diagram-tags > * {
          flex-shrink: 0;
        }
      }

      /*
       * The match mode is one small word in the chips' row, not a segmented
       * control of its own: it borrows the kit's select (trigger and listbox)
       * at the chips' scale, since a full-height control would set the row's
       * height by itself.
       */
      .dpk-rich-select.diagram-match {
        gap: 3px;
        min-height: 22px;
        padding: 0 5px 0 8px;
        border-color: var(--dpk-rule);
        background: var(--dpk-paper-sunken);
        color: var(--dpk-ink-soft);
        font-size: 11px;
        font-weight: 650;
        letter-spacing: 0.01em;
        box-shadow: none;
      }

      .dpk-rich-select.diagram-match:hover {
        border-color: var(--dpk-rule-strong);
        color: var(--dpk-ink);
      }

      .dpk-rich-select.diagram-match:focus-visible {
        border-color: var(--dpk-blue);
        box-shadow: var(--dpk-focus);
      }

      .diagram-match .dpk-rich-select-chevron svg {
        width: 10px;
        height: 10px;
      }

      .dpk-tag {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        max-width: 100%;
        padding: 4px 9px;
        border: 1px solid transparent;
        border-radius: var(--dpk-radius-xs);
        background: var(--dpk-paper-inset);
        color: var(--dpk-ink-soft);
        font-size: 11px;
        cursor: pointer;
        transition:
          background 140ms var(--dpk-ease),
          color 140ms var(--dpk-ease),
          border-color 140ms var(--dpk-ease),
          box-shadow 140ms var(--dpk-ease);
      }

      .dpk-tag:hover {
        background: var(--dpk-paper-sunken);
        color: var(--dpk-ink);
      }

      .dpk-tag[aria-pressed='true'] {
        border-color: color-mix(in srgb, var(--dpk-blue) 45%, transparent);
        background: var(--dpk-blue-soft);
        color: color-mix(in srgb, var(--dpk-blue) 78%, var(--dpk-ink));
        font-weight: 600;
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dpk-blue) 20%, transparent);
      }

      .dpk-tag-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .dpk-tag-count {
        flex: none;
        font-family: var(--dpk-mono);
        font-size: 11px;
        font-variant-numeric: tabular-nums;
      }

      .dpk-tag-clear {
        border: 0;
        background: none;
        padding: 4px 6px;
        color: var(--dpk-ink-soft);
        font-size: 11px;
        cursor: pointer;
      }

      button:focus-visible {
        outline: none;
        box-shadow: var(--dpk-focus);
      }
    `,
  ];

  static override properties = {
    tags: { attribute: false },
    active: { attribute: false },
    match: { type: String, reflect: true },
  };

  /** The tags offered, in order. */
  declare tags: readonly TagFilterOption[];
  /** The tags picked. */
  declare active: readonly string[];

  readonly #i18n = new LocaleController(this);
  readonly #matchSelect = new SelectController(this);
  #stopJsonChild: (() => void) | null = null;
  #match: TagMatch = 'all';

  constructor() {
    super();
    this.tags = [];
    this.active = [];
  }

  /**
   * How the picked tags combine. Anything but `any` is `all`: a page written
   * while the element offered a third mode (`single`) still filters rather
   * than falling into a mode it never asked for.
   */
  get match(): TagMatch {
    return this.#match;
  }

  set match(next: TagMatch) {
    this.#match = toTagMatch(next);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#stopJsonChild = observeJsonChild(this, parseTagFilterData, (result) => {
      if (!result.ok) {
        console.warn(`[dev-process-kit] ${this.localName}: ${result.error}`);
        return;
      }
      this.tags = result.value.tags;
      if (result.value.active !== null) this.active = result.value.active;
      if (result.value.match !== null) this.match = result.value.match;
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopJsonChild?.();
    this.#stopJsonChild = null;
  }

  /** Whether an item carrying `tags` passes the filter (always, with nothing picked). */
  passes(tags: readonly string[]): boolean {
    return tagStateMatches(tags, this.#state);
  }

  protected override render(): TemplateResult | typeof nothing {
    const options = normalizeOptions(this.tags);
    // Nothing to filter by: with no tags and no meaning for a match mode, the
    // row itself has nothing to show, so it collapses rather than leaving an
    // empty bar.
    if (options.length === 0) return nothing;
    const m = this.#m;
    const match = this.#match;
    return html`
      <div class="diagram-tags" part="row" role="group" aria-label=${m.tagFilter}>
        ${
          // One tag reads the same under either mode, so the mode only appears
          // once it can change what the filter shows.
          options.length < 2
            ? nothing
            : this.#matchSelect.render({
                options: MATCH_OPTIONS,
                value: match,
                onChange: (value) => this.#change(setTagMatch(this.#state, toTagMatch(value))),
                ariaLabel: m.tagMatchValue(MATCH_LABELS[match]),
                className: 'diagram-match',
              })
        }
        ${repeat(
          options,
          (option) => option.tag,
          (option) => html`
            <button
              type="button"
              class="dpk-tag"
              data-tag=${option.tag}
              aria-pressed=${this.active.includes(option.tag) ? 'true' : 'false'}
              @click=${() => this.#change(toggleTag(this.#state, option.tag))}
            >
              <span class="dpk-tag-name" title=${option.tag}>${option.tag}</span>${
                option.count === null ? nothing : html`<span class="dpk-tag-count">${option.count}</span>`
              }
            </button>
          `,
        )}
        ${
          this.active.length > 0
            ? html`<button type="button" class="dpk-tag-clear" @click=${() => this.#change(clearTags(this.#state))}>
                ${m.clearTags}
              </button>`
            : nothing
        }
      </div>
    `;
  }

  get #m(): TagFilterMessages {
    return tagFilterMessages(this.#i18n.locale);
  }

  get #state(): TagState {
    return { active: this.active, match: this.#match };
  }

  #change(next: TagState): void {
    this.active = next.active;
    this.match = next.match;
    this.dispatchEvent(
      new CustomEvent('dpk-tag-filter-change', {
        detail: { active: next.active, match: next.match },
        bubbles: true,
        composed: true,
      }),
    );
  }
}
