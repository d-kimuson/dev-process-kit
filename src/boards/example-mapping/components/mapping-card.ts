import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';

import type { ExampleMappingMessages } from '../messages';
import type { MappingCardKind } from '../model';
import type { MappingCardIntent, MappingCardMode } from '../ui-mode';

import { openContextMenuFromKeyboard } from '../../../core/context-menu/keyboard';
import { onCommit } from '../../../lib/dom/events';
import { classNames } from '../../base/model';

/** Board order of the four card kinds. */
export const CARD_KINDS = ['story', 'rule', 'example', 'question'] as const satisfies readonly MappingCardKind[];

/** Card color per kind — the single source for the cards. */
const CARD_PALETTE = {
  story: { bg: 'linear-gradient(178deg, #fff3a6, #fde77a)', ink: '#4a3a06' },
  rule: { bg: 'linear-gradient(178deg, #a3d1f5, #7cb8ea)', ink: '#0e2c4b' },
  example: { bg: 'linear-gradient(178deg, #c9eb95, #a8dc63)', ink: '#22380a' },
  question: { bg: 'linear-gradient(178deg, #fbc6d9, #f4a0c0)', ink: '#4b1029' },
} as const satisfies Record<MappingCardKind, { readonly bg: string; readonly ink: string }>;

/** The palette travels as custom properties, so the legend can reuse it. */
export const cardPaletteStyle = (kind: MappingCardKind): string => {
  const { bg, ink } = CARD_PALETTE[kind];
  return `--em-card-bg:${bg};--em-card-ink:${ink}`;
};

export type MappingCardProps = {
  readonly kind: MappingCardKind;
  readonly card: { readonly id: string; readonly name: string; readonly description?: string };
  readonly tilt: number;
  readonly mode: MappingCardMode;
  readonly focused: boolean;
  readonly dragging: boolean;
  readonly m: ExampleMappingMessages;
  readonly dpkTarget: string;
  /** Space-separated grill question ids this card answers, already normalized by `grillMark`. */
  readonly grillQuestions?: string;
  readonly onIntent: (intent: MappingCardIntent) => void;
  readonly onDragStart: (event: DragEvent) => void;
  readonly onDragEnd: (event: DragEvent) => void;
};

/** Text in a draggable element cannot be selected: typing turns dragging off. */
const toggleDraggable = (event: FocusEvent): void => {
  const target = event.currentTarget;
  if (target instanceof HTMLElement) target.draggable = event.type === 'focusout';
};

/** Shift+F10 / the ContextMenu key on anything in a card opens the card's right-click menu. */
const openMenuFromKeyboard = (event: KeyboardEvent): void => {
  if (event.currentTarget instanceof Element) openContextMenuFromKeyboard(event, event.currentTarget);
};

/**
 * The board positions and tilts the card; it only paints itself and reports
 * `MappingCardIntent`s through `onIntent`. Which card is being edited is the
 * host's decision, and a card never dispatches actions itself.
 */
export const renderMappingCard = (props: MappingCardProps): TemplateResult => {
  const { kind, card, tilt, mode, focused, dragging, m, dpkTarget, grillQuestions, onIntent, onDragStart, onDragEnd } =
    props;
  const label = m.kindLabel(kind);
  return html`
    <div
      class=${classNames('em-card', focused && 'is-focused', dragging && 'is-dragging')}
      data-card=${card.id}
      data-card-kind=${kind}
      data-mode=${mode}
      data-dpk-target=${dpkTarget}
      data-grill-questions=${ifDefined(grillQuestions)}
      style=${`${cardPaletteStyle(kind)};--em-tilt:${tilt}deg`}
      draggable="true"
      @click=${() => onIntent({ kind: 'select' })}
      @focusin=${toggleDraggable}
      @focusout=${toggleDraggable}
      @dragstart=${onDragStart}
      @dragend=${onDragEnd}
      @keydown=${openMenuFromKeyboard}
    >
      <div class="card-kind">${label}</div>
      <dpk-inline-edit
        class="card-name"
        ?wrap=${true}
        ?seamless=${true}
        .value=${card.name}
        .label=${m.nameField(label)}
        @dpk-commit=${onCommit((name) => onIntent({ kind: 'rename', name }))}
      ></dpk-inline-edit>
      ${card.description ? html`<div class="card-text">${card.description}</div>` : nothing}
    </div>
  `;
};
