import type { SelectionBarAction } from '../../components/selection-bar/index';
import type { TagState } from '../../core/board-model';
import type { KanbanMessages } from './messages';

import { initialOf, memberToneStyle } from '../../core/members';
import { describeLink, type LinkKind } from '../../lib/link-label';
import { classNames, tagStateMatches } from '../base/model';
import { allInColumn, cardRange, tagCoverage, toggleCard } from './bulk';
import {
  allCards,
  assigneeOf,
  cardKey,
  findCard,
  openBlockersOf,
  type KanbanCard,
  type KanbanColumn,
  type KanbanData,
  type KanbanPosition,
} from './model';

export type KanbanSelection = {
  readonly kind: 'column' | 'card';
  readonly id: string;
};

/** Links on a card before the rest collapse into a `+n` chip. */
export const MAX_CARD_LINKS = 3;

export type KanbanAddView =
  | { readonly kind: 'button'; readonly label: string }
  | {
      readonly kind: 'input';
      readonly label: string;
      readonly ariaLabel: string;
      readonly placeholder: string;
      readonly value: string;
      readonly failed: boolean;
      readonly error: string;
    };

export type KanbanLinkView = {
  readonly url: string;
  readonly kind: LinkKind;
  readonly title: string;
  readonly label: string;
};

export type KanbanCardView = {
  readonly id: string;
  readonly title: string;
  readonly key: string;
  readonly className: string;
  readonly dragging: boolean;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly titleText: string;
  readonly selected: boolean;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly blocked: { readonly text: string; readonly title: string } | null;
  readonly assignee: {
    readonly name: string;
    readonly initial: string;
    readonly style: string;
  } | null;
  readonly links: readonly KanbanLinkView[];
  readonly moreLinks: number;
  readonly moveFailed: boolean;
  readonly moveError: string;
};

export type KanbanColumnView = {
  readonly id: string;
  readonly label: string;
  readonly color: string | null;
  readonly className: string;
  readonly selected: boolean;
  readonly target: string;
  readonly titleText: string;
  readonly countText: string;
  readonly countTitle: string | null;
  readonly description: string | null;
  readonly cards: readonly KanbanCardView[];
  readonly dropBefore: string | null;
  readonly dropAtEnd: boolean;
  readonly add: KanbanAddView;
};

export type KanbanBoardView = {
  readonly columns: readonly KanbanColumnView[];
};

export type KanbanSelectionBarView = {
  readonly count: number;
  readonly actions: readonly SelectionBarAction[];
};

export type KanbanSource = {
  readonly data: KanbanData;
  readonly visible: KanbanData;
  readonly m: KanbanMessages;
  readonly selection: KanbanSelection | null;
  readonly picked: readonly string[];
  readonly dragging: string | null;
  readonly drop: KanbanPosition | null;
  readonly adding: {
    readonly column: string;
    readonly title: string;
    readonly failed: boolean;
  } | null;
  readonly moveFailed: string | null;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
};

export const presentColumnCount = (column: KanbanColumn, count: number): string =>
  column.limit === null ? `${count}` : `${count} / ${column.limit}`;

const presentAdd = (column: KanbanColumn, source: KanbanSource): KanbanAddView => {
  const adding = source.adding?.column === column.id ? source.adding : null;
  const m = source.m;
  if (adding === null) return { kind: 'button', label: m.addCardButton };
  return {
    kind: 'input',
    label: m.addCardButton,
    ariaLabel: m.addCardAriaLabel(column.label),
    placeholder: m.addCardPlaceholder,
    value: adding.title,
    failed: adding.failed,
    error: m.notRecorded,
  };
};

const presentAssignee = (data: KanbanData, card: KanbanCard): KanbanCardView['assignee'] => {
  const member = assigneeOf(data, card);
  if (member !== undefined)
    return {
      name: member.name,
      initial: initialOf(member.name),
      style: memberToneStyle(member.tone),
    };
  if (card.assignee === null) return null;
  return {
    name: card.assignee,
    initial: initialOf(card.assignee),
    style: '--tone: var(--dpk-ink-faint)',
  };
};

const presentBlocked = (data: KanbanData, card: KanbanCard, m: KanbanMessages): KanbanCardView['blocked'] => {
  const open = openBlockersOf(data, card);
  if (open === 0) return null;
  const keys = card.blockedBy.map((id) => {
    const blocker = findCard(data, id);
    return blocker === undefined ? id : cardKey(blocker);
  });
  return { text: m.blockedChip(open), title: m.blockedChipTitle(keys) };
};

const presentCard = (card: KanbanCard, source: KanbanSource, selected: boolean): KanbanCardView => {
  const shown = card.links.slice(0, MAX_CARD_LINKS);
  return {
    id: card.id,
    title: card.title,
    key: cardKey(card),
    className: classNames(
      'dpk-card',
      'kanban-card',
      card.change === 'added' && 'is-added',
      card.change === 'moved' && 'is-moved',
    ),
    dragging: source.dragging === card.id,
    grillQuestions: source.questionsOf(card),
    target: source.commentRef('card', card.id),
    titleText: card.description ?? card.title,
    selected,
    description: card.description,
    tags: card.tags,
    blocked: presentBlocked(source.data, card, source.m),
    assignee: presentAssignee(source.data, card),
    links: shown.map((link) => {
      const label = describeLink(link.url);
      return {
        url: link.url,
        kind: label.kind,
        title: link.label ?? label.title,
        label: link.label ?? label.text,
      };
    }),
    moreLinks: card.links.length - shown.length,
    moveFailed: source.moveFailed === card.id,
    moveError: source.m.notRecorded,
  };
};

export const presentBoard = (source: KanbanSource): KanbanBoardView => {
  const picked = presentBulk(source);
  const counts = new Map(source.data.columns.map((column) => [column.id, column.cards.length]));
  return {
    columns: source.visible.columns.map((column) => {
      const count = counts.get(column.id) ?? 0;
      const over = column.limit !== null && count > column.limit;
      const drop = source.drop?.column === column.id ? source.drop : null;
      const selected = source.selection?.kind === 'column' && source.selection.id === column.id;
      return {
        id: column.id,
        label: column.label,
        color: column.color,
        className: classNames(
          'kanban-column',
          over && 'is-over',
          selected && 'is-selected',
          drop !== null && 'is-drop-target',
        ),
        selected,
        target: source.commentRef('column', column.id),
        titleText: column.description ?? column.label,
        countText: presentColumnCount(column, count),
        countTitle: column.limit === null ? null : source.m.wipLimit(column.limit),
        description: column.description,
        cards: column.cards.map((card) =>
          presentCard(
            card,
            source,
            picked.length > 0
              ? picked.includes(card.id)
              : source.selection?.kind === 'card' && source.selection.id === card.id,
          ),
        ),
        dropBefore: drop?.before ?? null,
        dropAtEnd: drop !== null && drop.before === null,
        add: presentAdd(column, source),
      };
    }),
  };
};

/** The picked cards that are still on show; fewer than two is no bulk action. */
export const presentBulk = (source: { visible: KanbanData; picked: readonly string[] }): readonly string[] => {
  const shown = new Set(allCards(source.visible).map((card) => card.id));
  const picked = source.picked.filter((id) => shown.has(id));
  return picked.length < 2 ? [] : picked;
};

export const presentSelectionBar = (
  data: KanbanData,
  picked: readonly string[],
  m: KanbanMessages,
): KanbanSelectionBarView | null => {
  if (picked.length === 0) return null;
  const cards = allCards(data).filter((card) => picked.includes(card.id));
  const tags = [...new Set(allCards(data).flatMap((card) => card.tags))];
  return {
    count: picked.length,
    actions: [
      {
        name: 'move',
        label: m.bulkMoveLabel,
        options: data.columns.map((column) => ({
          value: column.id,
          label: column.label,
          disabled: allInColumn(data, picked, column.id),
        })),
      },
      {
        name: 'tag',
        label: m.bulkTagsLabel,
        options: tags.map((tag) => {
          const coverage = tagCoverage(data, picked, tag);
          const tagged = cards.filter((card) => card.tags.includes(tag)).length;
          return {
            value: tag,
            label: tag,
            checked: coverage === 'all' ? true : coverage === 'some' ? 'mixed' : false,
            hint: `${tagged}/${cards.length}`,
          };
        }),
        entry: { placeholder: m.bulkTagPlaceholder },
      },
    ],
  };
};

export type KanbanCardDetailView = {
  readonly key: string;
  readonly kind: string;
  readonly title: string;
  readonly card: KanbanCard;
  readonly data: KanbanData;
};

export const presentCardDetail = (card: KanbanCard, data: KanbanData, m: KanbanMessages): KanbanCardDetailView => ({
  key: card.id,
  kind: m.cards,
  title: cardKey(card),
  card,
  data,
});

/** Card ids between an anchor and the clicked card, in show order. */
export const presentCardRange = (visible: KanbanData, anchor: string, id: string): readonly string[] =>
  cardRange(
    allCards(visible).map((card) => card.id),
    anchor,
    id,
  );

/** Cmd/Ctrl toggles one card in the picked set; a single leftover keeps the selection on it. */
export const presentTogglePick = (
  picked: readonly string[],
  id: string,
  current: KanbanSelection | null,
): { readonly picked: readonly string[]; readonly anchor: string } => {
  const seed = picked.length > 0 ? picked : current?.kind === 'card' && current.id !== id ? [current.id] : [];
  const next = toggleCard(seed, id);
  const [only] = next;
  const anchor = next.includes(id) ? id : (only ?? id);
  return { picked: next, anchor };
};

export const presentTagMatches = (card: KanbanCard, tags: TagState): boolean => tagStateMatches(card.tags, tags);
