import { css, html, nothing, type TemplateResult } from 'lit';

/** Which end of an edge a picker adds: what the item waits on, or what waits on it. */
export type DependencySide = 'blocker' | 'dependent';

/** What the reader typed into one of the detail's dependency pickers, and which choice is highlighted. */
export type DependencySearch = {
  readonly side: DependencySide;
  readonly query: string;
  readonly active: number;
};

/** The search the detail's pickers share (one list is open at most), and how to change it. */
export type DependencyPicker = {
  readonly search: DependencySearch | null;
  readonly set: (search: DependencySearch | null) => void;
};

/** One item a picker offers as a choice: its id, its name, where it sits, and an optional mark. */
export type DependencyChoiceView = {
  readonly id: string;
  readonly label: string;
  /** Where the item sits (its activity and step, or its column), so like-named items tell apart. */
  readonly place: readonly string[];
  /** A mark drawn before the name (a status icon, say); none draws nothing. */
  readonly leading?: TemplateResult | typeof nothing;
  /** Inline style for the name's row, e.g. the tone custom property a mark reads. */
  readonly toneStyle?: string;
};

export type DependencyPickerProps = {
  readonly side: DependencySide;
  /** The field's placeholder and accessible name, e.g. 「依存先を検索して追加…」. */
  readonly label: string;
  readonly noMatch: string;
  /** The items this side may take, narrowed by what the reader typed ('' for all of them). */
  readonly choicesFor: (query: string) => readonly DependencyChoiceView[];
  readonly state: DependencyPicker;
  readonly pick: (id: string) => void;
};

const keyOf = (event: KeyboardEvent): string => {
  if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return event.key;
  if (event.key === 'n') return 'ArrowDown';
  if (event.key === 'p') return 'ArrowUp';
  return event.key;
};

/**
 * A combobox that adds one side of an item's dependencies: typing narrows the
 * items it may take, the arrow keys move through them and Enter or a click
 * adds one. The list is open while the field has the focus; Escape closes it
 * before the panel takes the key. Nothing shows when no item is left to take.
 *
 * Shared by the USM map and the kanban board, so the field behaves the same in
 * either detail.
 */
export const renderDependencyPicker = (props: DependencyPickerProps): TemplateResult | typeof nothing => {
  const { side, label, noMatch, choicesFor, state, pick } = props;
  if (choicesFor('').length === 0) return nothing;
  const search = state.search?.side === side ? state.search : null;
  const choices = search ? choicesFor(search.query) : [];
  const active = Math.max(0, Math.min(search?.active ?? 0, choices.length - 1));
  const highlighted = search ? choices[active] : undefined;
  const listId = `dep-${side}-choices`;
  const optionId = (choice: DependencyChoiceView): string => `dep-${side}-${choice.id}`;
  const open = (event: Event): void => {
    if (search || !(event.currentTarget instanceof HTMLInputElement)) return;
    state.set({ side, query: event.currentTarget.value, active: 0 });
  };
  const choose = (choice: DependencyChoiceView): void => {
    pick(choice.id);
    state.set(null);
  };
  const onKeydown = (event: KeyboardEvent): void => {
    if (event.isComposing) return;
    switch (keyOf(event)) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (!search) {
          open(event);
          return;
        }
        if (choices.length === 0) return;
        const step = keyOf(event) === 'ArrowDown' ? 1 : -1;
        state.set({ ...search, active: (active + step + choices.length) % choices.length });
        return;
      }
      case 'Enter':
        if (!highlighted) return;
        event.preventDefault();
        choose(highlighted);
        return;
      case 'Escape':
        // Left alone while closed, so the panel takes it.
        if (!search) return;
        event.preventDefault();
        state.set(null);
        return;
    }
  };
  return html`<div class="dep-picker">
    <input
      class="dpk-input dep-search"
      type="text"
      role="combobox"
      data-role=${`add-${side}`}
      aria-label=${label}
      placeholder=${label}
      autocomplete="off"
      spellcheck="false"
      aria-autocomplete="list"
      aria-expanded=${String(choices.length > 0)}
      aria-controls=${listId}
      aria-activedescendant=${highlighted ? optionId(highlighted) : nothing}
      .value=${search?.query ?? ''}
      @focus=${open}
      @click=${open}
      @input=${(event: Event) => {
        if (event.currentTarget instanceof HTMLInputElement)
          state.set({ side, query: event.currentTarget.value, active: 0 });
      }}
      @keydown=${onKeydown}
      @blur=${() => {
        if (search) state.set(null);
      }}
    />
    ${
      !search
        ? nothing
        : choices.length === 0
          ? html`<p class="dep-none" role="status">${noMatch}</p>`
          : html`<ul id=${listId} class="dep-choices" role="listbox" aria-label=${label}>
              ${choices.map((choice) => renderChoice(choice, optionId(choice), choice === highlighted, choose))}
            </ul>`
    }
  </div>`;
};

const renderChoice = (
  choice: DependencyChoiceView,
  id: string,
  selected: boolean,
  choose: (choice: DependencyChoiceView) => void,
): TemplateResult => {
  return html`<li
    id=${id}
    role="option"
    data-item=${choice.id}
    aria-selected=${String(selected)}
    @pointerdown=${(event: PointerEvent) => event.preventDefault()}
    @click=${() => choose(choice)}
  >
    <span class="dep-choice-name" style=${choice.toneStyle ?? nothing}>
      ${choice.leading ?? nothing}<span>${choice.label}</span>
    </span>
    ${
      choice.place.length === 0
        ? nothing
        : html`<span class="dep-choice-place">${choice.place.map((name) => html`<span>${name}</span>`)}</span>`
    }
  </li>`;
};

export const dependencyPickerStyles = css`
  .dep-picker {
    display: grid;
    gap: 4px;
  }
  /* The choices push the panel's content down rather than float: the panel
     scrolls, and a list hanging out of it would be cut. */
  .dep-choices {
    display: grid;
    gap: 1px;
    max-height: 240px;
    margin: 0;
    padding: 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-paper-raised);
    box-shadow: var(--dpk-shadow-xs);
    list-style: none;
  }
  .dep-choices [role='option'] {
    display: grid;
    gap: 1px;
    padding: 5px 8px;
    border-radius: var(--dpk-radius-sm);
    cursor: pointer;
  }
  .dep-choices [role='option']:hover,
  .dep-choices [role='option'][aria-selected='true'] {
    background: var(--dpk-paper-sunken);
  }
  .dep-choice-name {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    color: var(--dpk-ink);
    font-size: 12.5px;
    font-weight: 600;
  }
  .dep-choice-name > span,
  .dep-choice-place {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dep-choice-place {
    padding-left: 22px;
    color: var(--dpk-ink-faint);
    font-size: 11px;
  }
  .dep-choice-place span + span::before {
    content: ' / ';
  }
  .dep-none {
    margin: 0;
    padding: 6px 2px;
    color: var(--dpk-ink-faint);
    font-size: 12px;
  }
`;
