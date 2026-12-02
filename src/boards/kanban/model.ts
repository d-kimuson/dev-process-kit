import * as v from 'valibot';

import type { ElementActionResult } from '../../core/element-actions';
import type { DraftAction } from '../../core/types';
import type { KanbanMessages } from './messages';

import { blockerOptions, dependentOptions, findBlockerCycle, waitsOn } from '../../core/dependencies';
import { defaultMemberTone, MEMBER_TONES, memberRows, type Member, type MemberRow } from '../../core/members';
import { httpUrlSchema } from '../../lib/link';
import { matchesQuery } from '../../lib/search';
import { elementRefSegments } from '../base/model';

/**
 * Domain model of the kanban board: columns in reading order (left to right),
 * each holding its cards in priority order (top to bottom). Column and card ids
 * are unique on the board, so a card is found without knowing its column.
 *
 * Reviewers reshape the board from the page: `ADD_CARD` and `MOVE_CARD` element
 * actions are replayed over the authored board (`reduceKanbanActions`) and the
 * cards they touch are marked, so the agent can fold them into the JSON later.
 */

/** A card's number, unique on the board; it is the `TASK-<number>` key people say. */
const cardNumberSchema = v.pipe(v.number(), v.integer(), v.minValue(1));

/** A card's link: a web address and an optional label to read it by (esa, Slack, a PR). */
export type KanbanLink = {
  readonly url: string;
  readonly label: string | null;
};

const linkSchema = v.strictObject({
  url: httpUrlSchema,
  label: v.exactOptional(v.pipe(v.string(), v.minLength(1))),
});

const cardSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  number: v.optional(cardNumberSchema),
  title: v.pipe(v.string(), v.minLength(1)),
  description: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  /** Legacy free text: a member is referenced by `assigneeId` now. */
  assignee: v.optional(v.string()),
  assigneeId: v.optional(v.pipe(v.string(), v.minLength(1))),
  blockedBy: v.optional(v.array(v.pipe(v.string(), v.minLength(1)))),
  links: v.optional(v.array(linkSchema)),
  questions: v.optional(v.string()),
});

/** Someone a card may be assigned to: a name, a color and a stable id. */
const memberSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  name: v.pipe(v.string(), v.minLength(1)),
  tone: v.optional(v.picklist(MEMBER_TONES)),
});

/** Theme accents a column heading can take; named so they follow the theme. */
export const KANBAN_COLORS = ['gray', 'blue', 'green', 'amber', 'violet', 'red'] as const;

export type KanbanColor = (typeof KANBAN_COLORS)[number];

const columnSchema = v.strictObject({
  id: v.pipe(v.string(), v.minLength(1)),
  label: v.pipe(v.string(), v.minLength(1)),
  description: v.optional(v.string()),
  color: v.optional(v.picklist(KANBAN_COLORS)),
  limit: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1))),
  /** The column a card is finished in; a board may have at most one. */
  done: v.optional(v.boolean()),
  cards: v.optional(v.array(cardSchema)),
});

const boardSchema = v.strictObject({
  columns: v.array(columnSchema),
  members: v.optional(v.array(memberSchema), []),
});

export type KanbanMember = Member;

/** What a draft action did to a card: `added` wins over `moved`. */
export type KanbanCardChange = 'added' | 'moved' | null;

export type KanbanCard = {
  readonly id: string;
  /**
   * The card's number, unique on the board: people call the card by its key
   * `TASK-<number>`. Data that leaves it out numbers the card after the
   * highest number, in board order.
   */
  readonly number: number;
  readonly title: string;
  readonly description: string | null;
  readonly tags: readonly string[];
  /** The member the card is assigned to, or `null`; the model from now on. */
  readonly assigneeId: string | null;
  /**
   * A legacy assignee that names no member: kept as the text the author wrote,
   * shown as it is. A card with `assigneeId` has none.
   */
  readonly assignee: string | null;
  /** The cards that must be finished before this one can start, in the order it lists them. */
  readonly blockedBy: readonly string[];
  /** Related links, in the order the card lists them. */
  readonly links: readonly KanbanLink[];
  /** Space-separated grill question ids. */
  readonly questions?: string;
  /** Id of the column the card is in now. */
  readonly column: string;
  readonly change: KanbanCardChange;
};

export type KanbanColumn = {
  readonly id: string;
  readonly label: string;
  readonly description: string | null;
  /** Accent of the heading; `null` keeps it plain. */
  readonly color: KanbanColor | null;
  /** WIP limit; `null` when the column has none. */
  readonly limit: number | null;
  /** Whether a card in it is finished: what a dependency waits for. */
  readonly done: boolean;
  readonly cards: readonly KanbanCard[];
};

export type KanbanData = {
  readonly columns: readonly KanbanColumn[];
  /** The people a card may be assigned to, in the order the settings list them. */
  readonly members: readonly KanbanMember[];
};

/** Where a card goes: before `before` in `column`, or at its end when `before` is `null`. */
export type KanbanPosition = { readonly column: string; readonly before: string | null };

export const emptyKanbanData = (): KanbanData => ({ columns: [], members: [] });

/* ------------------------------------------------------------------ parsing */

export const parseKanbanData = (input: unknown): KanbanData => {
  const parsed = v.parse(boardSchema, input);
  const columnIds = new Set<string>();
  const cardIds = new Set<string>();
  const memberIds = new Set<string>();
  const members: readonly KanbanMember[] = parsed.members.map((member, index) => {
    if (memberIds.has(member.id)) throw new Error(`duplicate member id: ${member.id}`);
    if (columnIds.has(member.id) || cardIds.has(member.id)) throw new Error(`duplicate id: ${member.id}`);
    memberIds.add(member.id);
    return { id: member.id, name: member.name, tone: member.tone ?? defaultMemberTone(index) };
  });
  const doneColumns = parsed.columns.filter((column) => column.done === true);
  if (doneColumns.length > 1) throw new Error('two columns are marked done');
  // Authored numbers stay as they are; a card without one takes the next number
  // after the highest, in board order (column order, then card order).
  const numbers = parsed.columns.flatMap((column) =>
    (column.cards ?? []).flatMap((card) => (card.number === undefined ? [] : [card.number])),
  );
  const repeated = numbers.find((number, index) => numbers.indexOf(number) !== index);
  if (repeated !== undefined) throw new Error(`duplicate card number: ${repeated}`);
  let nextNumber = Math.max(0, ...numbers);
  const membersById = new Map(members.map((member) => [member.id, member]));
  const membersByName = new Map(members.map((member) => [member.name, member]));
  const columns = parsed.columns.map((column): KanbanColumn => {
    if (columnIds.has(column.id)) throw new Error(`duplicate column id: ${column.id}`);
    if (cardIds.has(column.id) || memberIds.has(column.id)) throw new Error(`duplicate id: ${column.id}`);
    columnIds.add(column.id);
    return {
      id: column.id,
      label: column.label,
      description: column.description ?? null,
      color: column.color ?? null,
      limit: column.limit ?? null,
      done: column.done === true,
      cards: (column.cards ?? []).map((card): KanbanCard => {
        if (cardIds.has(card.id)) throw new Error(`duplicate card id: ${card.id}`);
        if (columnIds.has(card.id) || memberIds.has(card.id)) throw new Error(`duplicate id: ${card.id}`);
        cardIds.add(card.id);
        const links = (card.links ?? []).map((link): KanbanLink => ({ url: link.url, label: link.label ?? null }));
        const urls = links.map((link) => link.url);
        if (new Set(urls).size !== urls.length) throw new Error(`card "${card.id}" links the same URL twice`);
        if (card.assigneeId !== undefined && !membersById.has(card.assigneeId)) {
          throw new Error(`card "${card.id}" references unknown assigneeId "${card.assigneeId}"`);
        }
        // `assigneeId` is the model. A legacy string is matched to a member by id,
        // then by name; one that matches no member stays as the text it is.
        const legacy = card.assignee === undefined ? null : card.assignee.trim() === '' ? null : card.assignee.trim();
        const matched =
          card.assigneeId === undefined && legacy !== null
            ? (membersById.get(legacy) ?? membersByName.get(legacy))
            : undefined;
        const assigneeId = card.assigneeId ?? matched?.id ?? null;
        return {
          id: card.id,
          number: card.number ?? ++nextNumber,
          title: card.title,
          description: card.description ?? null,
          tags: card.tags ?? [],
          assigneeId,
          assignee: assigneeId === null ? legacy : null,
          blockedBy: card.blockedBy ?? [],
          links,
          ...(card.questions === undefined ? {} : { questions: card.questions }),
          column: column.id,
          change: null,
        };
      }),
    };
  });
  const cards = columns.flatMap((column) => column.cards);
  const known = new Set(cards.map((card) => card.id));
  for (const card of cards) {
    if (card.blockedBy.includes(card.id)) throw new Error(`card "${card.id}" is blocked by itself`);
    if (new Set(card.blockedBy).size !== card.blockedBy.length) {
      throw new Error(`card "${card.id}" has a blocker twice`);
    }
    const unknown = card.blockedBy.find((id) => !known.has(id));
    if (unknown !== undefined) throw new Error(`card "${card.id}" references unknown blocker "${unknown}"`);
  }
  const cycle = findBlockerCycle(cards);
  if (cycle !== null) throw new Error(`cards block one another in a cycle: ${cycle.join(' \u2192 ')}`);
  return { columns, members };
};

/* ---------------------------------------------------------------- structure */

export const findCard = (data: KanbanData, id: string): KanbanCard | undefined =>
  data.columns.flatMap((column) => column.cards).find((card) => card.id === id);

export const allCards = (data: KanbanData): readonly KanbanCard[] => data.columns.flatMap((column) => column.cards);

/** Every column stays, so the board keeps its shape; only non-matching cards go. */
export const visibleKanban = (data: KanbanData, matches: ((card: KanbanCard) => boolean) | null): KanbanData =>
  matches === null
    ? data
    : {
        columns: data.columns.map((column) => ({ ...column, cards: column.cards.filter(matches) })),
        members: data.members,
      };

/** Whether moving `id` to `column` before `before` would leave it where it is. */
export const isSamePosition = (data: KanbanData, id: string, column: string, before: string | null): boolean => {
  const card = findCard(data, id);
  if (card === undefined || card.column !== column) return false;
  if (before === id) return true;
  const cards = data.columns.find((item) => item.id === column)?.cards ?? [];
  const index = cards.findIndex((item) => item.id === id);
  return (cards[index + 1]?.id ?? null) === before;
};

/* ---------------------------------------------------------------- members */

export const findMember = (data: KanbanData, id: string | undefined): KanbanMember | undefined => {
  if (id === undefined) return undefined;
  return data.members.find((member) => member.id === id);
};

/** The member a card is assigned to, if any. */
export const assigneeOf = (data: KanbanData, card: KanbanCard): KanbanMember | undefined =>
  findMember(data, card.assigneeId ?? undefined);

/** The members in order, each with how many of the cards it holds: the settings' rows. */
export const memberRowsOf = (data: KanbanData): readonly MemberRow[] => {
  const cards = allCards(data);
  return memberRows(data.members, (id) => cards.filter((card) => card.assigneeId === id).length, cards.length);
};

/* ----------------------------------------------------------- dependencies */

/** Whether a card is finished: it sits in the column the board marks done. */
export const isCardFinished = (data: KanbanData, card: KanbanCard): boolean =>
  data.columns.find((column) => column.id === card.column)?.done === true;

/** The cards that wait on `cardId`, in board order. */
export const dependentsOf = (data: KanbanData, cardId: string): readonly KanbanCard[] =>
  allCards(data).filter((card) => card.blockedBy.includes(cardId));

/** Of the card's blockers, how many are not finished yet: while any is, it cannot start. */
export const openBlockersOf = (data: KanbanData, card: KanbanCard): number =>
  card.blockedBy.filter((id) => {
    const blocker = findCard(data, id);
    return blocker !== undefined && !isCardFinished(data, blocker);
  }).length;

/** One card a dependency picker offers, with the column it sits in so like-named cards tell apart. */
export type KanbanDependencyChoice = {
  readonly card: KanbanCard;
  readonly place: readonly string[];
};

const placeOf = (data: KanbanData, card: KanbanCard): readonly string[] => {
  const column = data.columns.find((candidate) => candidate.id === card.column);
  return column === undefined ? [] : [column.label];
};

/**
 * The cards the card's picker offers on one side (only those that keep the
 * graph free of cycles), narrowed to the ones whose key, title or column holds
 * every word of the query.
 */
export const dependencyChoices = (
  data: KanbanData,
  cardId: string,
  side: 'blocker' | 'dependent',
  query: string,
): readonly KanbanDependencyChoice[] => {
  const options =
    side === 'blocker' ? blockerOptions(allCards(data), cardId) : dependentOptions(allCards(data), cardId);
  return options.flatMap((card) => {
    const place = placeOf(data, card);
    return matchesQuery([cardKey(card), card.title, ...place].join(' '), query) ? [{ card, place }] : [];
  });
};

/* --------------------------------------------------------------- card keys */

/** The key people call a card by: `TASK-12`. */
export const cardKey = (card: Pick<KanbanCard, 'number'>): string => `TASK-${card.number}`;

/** The number a card added now takes: one after the highest on the board. */
export const nextCardNumber = (data: KanbanData): number =>
  Math.max(0, ...allCards(data).map((card) => card.number)) + 1;

/* ---------------------------------------------------------- element actions */

export const ADD_CARD = 'ADD_CARD';
export const MOVE_CARD = 'MOVE_CARD';
export const SET_CARD_TITLE = 'SET_CARD_TITLE';
export const SET_CARD_DESCRIPTION = 'SET_CARD_DESCRIPTION';
export const SET_CARD_ASSIGNEE = 'SET_CARD_ASSIGNEE';
export const ADD_CARD_BLOCKER = 'ADD_CARD_BLOCKER';
export const REMOVE_CARD_BLOCKER = 'REMOVE_CARD_BLOCKER';
export const ADD_CARD_TAG = 'ADD_CARD_TAG';
export const REMOVE_CARD_TAG = 'REMOVE_CARD_TAG';
export const ADD_CARD_LINK = 'ADD_CARD_LINK';
export const REMOVE_CARD_LINK = 'REMOVE_CARD_LINK';
export const ADD_MEMBER = 'ADD_MEMBER';
export const SET_MEMBER_NAME = 'SET_MEMBER_NAME';
export const SET_MEMBER_TONE = 'SET_MEMBER_TONE';
export const DELETE_MEMBER = 'DELETE_MEMBER';
export const REORDER_MEMBER = 'REORDER_MEMBER';

const addCardPayloadSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  title: v.pipe(v.string(), v.trim(), v.minLength(1)),
  /** A stored draft names the number it took; without one the card takes the next free number. */
  number: v.optional(cardNumberSchema),
});

const moveCardPayloadSchema = v.object({
  column: v.pipe(v.string(), v.minLength(1)),
  before: v.nullable(v.pipe(v.string(), v.minLength(1))),
});

/** `<board-id>/<kind>/<id>` → the id, when the kind matches. */
const idOfTarget = (targetId: string, kind: 'column' | 'card' | 'member'): string | null => {
  const segments = elementRefSegments(targetId);
  return segments?.length === 3 && segments[1] === kind ? (segments[2] ?? null) : null;
};

/** Whether the target is the board-wide collection `kind` (a page-level add, e.g. `members`). */
const isCollectionTarget = (targetId: string, kind: string): boolean => {
  const segments = elementRefSegments(targetId);
  return segments?.length === 2 && segments[1] === kind;
};

const withoutCard = (data: KanbanData, id: string): KanbanData => ({
  ...data,
  columns: data.columns.map((column) =>
    column.cards.some((card) => card.id === id)
      ? { ...column, cards: column.cards.filter((card) => card.id !== id) }
      : column,
  ),
});

const insertCard = (data: KanbanData, card: KanbanCard, position: KanbanPosition): KanbanData => ({
  ...data,
  columns: data.columns.map((column) => {
    if (column.id !== position.column) return column;
    const placed = { ...card, column: column.id };
    const index = position.before === null ? -1 : column.cards.findIndex((item) => item.id === position.before);
    return {
      ...column,
      cards:
        index < 0 ? [...column.cards, placed] : [...column.cards.slice(0, index), placed, ...column.cards.slice(index)],
    };
  }),
});

type Step = { readonly data: KanbanData; readonly result: ElementActionResult };

const addCard = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const title = m.addCardTitle;
  const columnId = idOfTarget(action.target.id, 'column');
  const column = data.columns.find((item) => item.id === columnId);
  if (column === undefined) return { data, result: { id: action.id, title, stale: 'target-missing' } };
  const payload = v.safeParse(addCardPayloadSchema, action.payload);
  if (!payload.success || findCard(data, payload.output.id) !== undefined) {
    return { data, result: { id: action.id, title, stale: 'constraint-violated' } };
  }
  const number = payload.output.number ?? nextCardNumber(data);
  if (allCards(data).some((card) => card.number === number)) {
    return { data, result: { id: action.id, title, stale: 'constraint-violated' } };
  }
  const card: KanbanCard = {
    id: payload.output.id,
    number,
    title: payload.output.title,
    description: null,
    tags: [],
    assigneeId: null,
    assignee: null,
    blockedBy: [],
    links: [],
    column: column.id,
    change: 'added',
  };
  return {
    data: insertCard(data, card, { column: column.id, before: null }),
    result: { id: action.id, title, summary: m.addSummary(column.label, card.title), tone: 'create' },
  };
};

const moveCard = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const title = m.moveCardTitle;
  const cardId = idOfTarget(action.target.id, 'card');
  const card = cardId === null ? undefined : findCard(data, cardId);
  if (card === undefined) return { data, result: { id: action.id, title, stale: 'target-missing' } };
  const payload = v.safeParse(moveCardPayloadSchema, action.payload);
  const from = data.columns.find((column) => column.id === card.column);
  const to = payload.success ? data.columns.find((column) => column.id === payload.output.column) : undefined;
  const before = payload.success ? payload.output.before : null;
  const beforeFound = before === null || (before !== card.id && to?.cards.some((item) => item.id === before) === true);
  if (!payload.success || from === undefined || to === undefined || !beforeFound) {
    return { data, result: { id: action.id, title, stale: 'constraint-violated' } };
  }
  const moved: KanbanCard = { ...card, change: card.change ?? 'moved' };
  const summary =
    from.id === to.id ? m.moveSummarySame(card.title, to.label) : m.moveSummaryAcross(card.title, from.label, to.label);
  return {
    data: insertCard(withoutCard(data, card.id), moved, { column: to.id, before }),
    result: { id: action.id, title, summary, tone: 'move' },
  };
};

/** A card edit: the next card, or `null` when the patch cannot apply. */
type CardEdit = (card: KanbanCard) => KanbanCard | null;

/** Replaces one card in place, keeping its column and its order. */
const withCard = (data: KanbanData, next: KanbanCard): KanbanData => ({
  ...data,
  columns: data.columns.map((column) =>
    column.cards.some((card) => card.id === next.id)
      ? { ...column, cards: column.cards.map((card) => (card.id === next.id ? next : card)) }
      : column,
  ),
});

/** Applies one edit to the card a target names, and reports it as applied or stale. */
const editCard = (m: KanbanMessages, data: KanbanData, action: DraftAction, title: string, edit: CardEdit): Step => {
  const cardId = idOfTarget(action.target.id, 'card');
  const card = cardId === null ? undefined : findCard(data, cardId);
  if (card === undefined) return { data, result: { id: action.id, title, stale: 'target-missing' } };
  const next = edit(card);
  if (next === null) return { data, result: { id: action.id, title, stale: 'constraint-violated' } };
  return {
    data: withCard(data, next),
    result: { id: action.id, title, summary: m.editSummary(cardKey(card), card.title), tone: 'update' },
  };
};

const setCardTitlePayload = v.object({ title: v.pipe(v.string(), v.trim(), v.minLength(1)) });
const setCardDescriptionPayload = v.object({ description: v.string() });
const setCardAssigneePayload = v.union([
  /** The legacy free text: what a card carried before members existed. */
  v.object({ assignee: v.string() }),
  v.object({ memberId: v.nullable(v.pipe(v.string(), v.minLength(1))) }),
]);
const cardBlockerPayload = v.object({ blockerId: v.pipe(v.string(), v.minLength(1)) });
const addMemberPayload = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  name: v.pipe(v.string(), v.trim(), v.minLength(1)),
  tone: v.picklist(MEMBER_TONES),
});
const setMemberNamePayload = v.object({ name: v.pipe(v.string(), v.trim(), v.minLength(1)) });
const setMemberTonePayload = v.object({ tone: v.picklist(MEMBER_TONES) });
const reorderMemberPayload = v.object({ after: v.nullable(v.pipe(v.string(), v.minLength(1))) });
const cardTagPayload = v.object({ tag: v.pipe(v.string(), v.trim(), v.minLength(1)) });
const addCardLinkPayload = v.object({
  url: httpUrlSchema,
  label: v.exactOptional(v.pipe(v.string(), v.trim(), v.minLength(1))),
});
const removeCardLinkPayload = v.object({ url: v.pipe(v.string(), v.minLength(1)) });

const setCardTitle = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(setCardTitlePayload, action.payload);
  if (!payload.success)
    return { data, result: { id: action.id, title: m.setTitleTitle, stale: 'constraint-violated' } };
  return editCard(m, data, action, m.setTitleTitle, (card) => ({ ...card, title: payload.output.title }));
};

const setCardDescription = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(setCardDescriptionPayload, action.payload);
  if (!payload.success)
    return { data, result: { id: action.id, title: m.setDescriptionTitle, stale: 'constraint-violated' } };
  const description = payload.output.description.trim() === '' ? null : payload.output.description;
  return editCard(m, data, action, m.setDescriptionTitle, (card) => ({ ...card, description }));
};

const setCardAssignee = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(setCardAssigneePayload, action.payload);
  if (!payload.success)
    return { data, result: { id: action.id, title: m.setAssigneeTitle, stale: 'constraint-violated' } };
  if ('memberId' in payload.output) {
    const memberId = payload.output.memberId;
    if (memberId !== null && findMember(data, memberId) === undefined) {
      return { data, result: { id: action.id, title: m.setAssigneeTitle, stale: 'constraint-violated' } };
    }
    return editCard(m, data, action, m.setAssigneeTitle, (card) => ({
      ...card,
      assigneeId: memberId,
      assignee: null,
    }));
  }
  const assignee = payload.output.assignee.trim() === '' ? null : payload.output.assignee.trim();
  return editCard(m, data, action, m.setAssigneeTitle, (card) => ({ ...card, assignee, assigneeId: null }));
};

const addCardBlocker = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(cardBlockerPayload, action.payload);
  const cardId = idOfTarget(action.target.id, 'card');
  const card = cardId === null ? undefined : findCard(data, cardId);
  if (card === undefined) return { data, result: { id: action.id, title: m.addBlockerTitle, stale: 'target-missing' } };
  const blockerId = payload.success ? payload.output.blockerId : null;
  const blocker = blockerId === null ? undefined : findCard(data, blockerId);
  // Waiting on itself, or on a card that already waits on it, would never let either start.
  if (
    !payload.success ||
    blocker === undefined ||
    blocker.id === card.id ||
    card.blockedBy.includes(blocker.id) ||
    waitsOn(allCards(data), blocker.id, card.id)
  ) {
    return { data, result: { id: action.id, title: m.addBlockerTitle, stale: 'constraint-violated' } };
  }
  return {
    data: withCard(data, { ...card, blockedBy: [...card.blockedBy, blocker.id] }),
    result: {
      id: action.id,
      title: m.addBlockerTitle,
      summary: m.blockerAdded(cardKey(card), cardKey(blocker)),
      tone: 'update',
    },
  };
};

const removeCardBlocker = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(cardBlockerPayload, action.payload);
  const cardId = idOfTarget(action.target.id, 'card');
  const card = cardId === null ? undefined : findCard(data, cardId);
  if (card === undefined)
    return { data, result: { id: action.id, title: m.removeBlockerTitle, stale: 'target-missing' } };
  const blockerId = payload.success ? payload.output.blockerId : null;
  if (blockerId === null || !card.blockedBy.includes(blockerId)) {
    return { data, result: { id: action.id, title: m.removeBlockerTitle, stale: 'constraint-violated' } };
  }
  return {
    data: withCard(data, { ...card, blockedBy: card.blockedBy.filter((id) => id !== blockerId) }),
    result: {
      id: action.id,
      title: m.removeBlockerTitle,
      summary: m.blockerRemoved(cardKey(card), blockerId),
      tone: 'update',
    },
  };
};

/** A member edit: the next member, or `null` when the patch cannot apply. */
type MemberEdit = (member: KanbanMember) => KanbanMember | null;

const withMember = (data: KanbanData, next: KanbanMember): KanbanData => ({
  members: data.members.map((member) => (member.id === next.id ? next : member)),
  columns: data.columns,
});

/** Applies one edit to the member a target names, and reports it as applied or stale. */
const editMember = (data: KanbanData, action: DraftAction, title: string, edit: MemberEdit): Step => {
  const id = idOfTarget(action.target.id, 'member');
  const member = id === null ? undefined : findMember(data, id);
  if (member === undefined) return { data, result: { id: action.id, title, stale: 'target-missing' } };
  const next = edit(member);
  if (next === null) return { data, result: { id: action.id, title, stale: 'constraint-violated' } };
  return { data: withMember(data, next), result: { id: action.id, title, summary: next.name, tone: 'update' } };
};

const addMember = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(addMemberPayload, action.payload);
  // A member's id is unique across the board, like a column's or a card's.
  const taken =
    findMember(data, payload.success ? payload.output.id : '') !== undefined ||
    data.columns.some((column) => column.id === (payload.success ? payload.output.id : '')) ||
    allCards(data).some((card) => card.id === (payload.success ? payload.output.id : ''));
  if (!payload.success || !isCollectionTarget(action.target.id, 'members') || taken) {
    return { data, result: { id: action.id, title: m.addMemberTitle, stale: 'constraint-violated' } };
  }
  const member: KanbanMember = { id: payload.output.id, name: payload.output.name, tone: payload.output.tone };
  return {
    data: { members: [...data.members, member], columns: data.columns },
    result: { id: action.id, title: m.addMemberTitle, summary: member.name, tone: 'create' },
  };
};

const setMemberName = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(setMemberNamePayload, action.payload);
  if (!payload.success)
    return { data, result: { id: action.id, title: m.renameMemberTitle, stale: 'constraint-violated' } };
  return editMember(data, action, m.renameMemberTitle, (member) => ({ ...member, name: payload.output.name }));
};

const setMemberTone = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  // `m` names the action in the report when the payload cannot apply.
  const payload = v.safeParse(setMemberTonePayload, action.payload);
  if (!payload.success)
    return { data, result: { id: action.id, title: m.recolorMemberTitle, stale: 'constraint-violated' } };
  return editMember(data, action, m.recolorMemberTitle, (member) => ({ ...member, tone: payload.output.tone }));
};

const deleteMember = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const id = idOfTarget(action.target.id, 'member');
  const member = id === null ? undefined : findMember(data, id);
  if (member === undefined)
    return { data, result: { id: action.id, title: m.deleteMemberTitle, stale: 'target-missing' } };
  return {
    data: {
      members: data.members.filter((candidate) => candidate.id !== member.id),
      columns: data.columns.map((column) => ({
        ...column,
        cards: column.cards.map((card) => (card.assigneeId === member.id ? { ...card, assigneeId: null } : card)),
      })),
    },
    result: { id: action.id, title: m.deleteMemberTitle, summary: member.name, tone: 'delete' },
  };
};

const reorderMember = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(reorderMemberPayload, action.payload);
  const id = idOfTarget(action.target.id, 'member');
  if (!payload.success || id === null || findMember(data, id) === undefined) {
    return { data, result: { id: action.id, title: m.reorderMemberTitle, stale: 'constraint-violated' } };
  }
  const after = payload.output.after;
  if (after !== null && after !== id && findMember(data, after) === undefined) {
    return { data, result: { id: action.id, title: m.reorderMemberTitle, stale: 'constraint-violated' } };
  }
  const moving = data.members.find((member) => member.id === id);
  if (moving === undefined)
    return { data, result: { id: action.id, title: m.reorderMemberTitle, stale: 'target-missing' } };
  const rest = data.members.filter((member) => member.id !== id);
  const index = after === null ? 0 : rest.findIndex((member) => member.id === after) + 1;
  return {
    data: { members: [...rest.slice(0, index), moving, ...rest.slice(index)], columns: data.columns },
    result: { id: action.id, title: m.reorderMemberTitle, summary: moving.name, tone: 'move' },
  };
};

const addCardTag = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(cardTagPayload, action.payload);
  if (!payload.success) return { data, result: { id: action.id, title: m.addTagTitle, stale: 'constraint-violated' } };
  const tag = payload.output.tag;
  return editCard(m, data, action, m.addTagTitle, (card) =>
    card.tags.includes(tag) ? null : { ...card, tags: [...card.tags, tag] },
  );
};

const removeCardTag = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(cardTagPayload, action.payload);
  if (!payload.success)
    return { data, result: { id: action.id, title: m.removeTagTitle, stale: 'constraint-violated' } };
  const tag = payload.output.tag;
  return editCard(m, data, action, m.removeTagTitle, (card) =>
    !card.tags.includes(tag) ? null : { ...card, tags: card.tags.filter((item) => item !== tag) },
  );
};

const addCardLink = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(addCardLinkPayload, action.payload);
  if (!payload.success) return { data, result: { id: action.id, title: m.addLinkTitle, stale: 'constraint-violated' } };
  const link: KanbanLink = { url: payload.output.url, label: payload.output.label ?? null };
  return editCard(m, data, action, m.addLinkTitle, (card) =>
    card.links.some((item) => item.url === link.url) ? null : { ...card, links: [...card.links, link] },
  );
};

const removeCardLink = (m: KanbanMessages, data: KanbanData, action: DraftAction): Step => {
  const payload = v.safeParse(removeCardLinkPayload, action.payload);
  if (!payload.success)
    return { data, result: { id: action.id, title: m.removeLinkTitle, stale: 'constraint-violated' } };
  const url = payload.output.url;
  return editCard(m, data, action, m.removeLinkTitle, (card) =>
    !card.links.some((item) => item.url === url)
      ? null
      : { ...card, links: card.links.filter((item) => item.url !== url) },
  );
};

/**
 * Replays the draft's element actions over the authored board, in order.
 * Each action is reported on: applied, or why it is stale. Pure.
 */
const STEPS: Readonly<Record<string, (m: KanbanMessages, data: KanbanData, action: DraftAction) => Step>> = {
  [ADD_CARD]: addCard,
  [MOVE_CARD]: moveCard,
  [SET_CARD_TITLE]: setCardTitle,
  [SET_CARD_DESCRIPTION]: setCardDescription,
  [SET_CARD_ASSIGNEE]: setCardAssignee,
  [ADD_CARD_TAG]: addCardTag,
  [REMOVE_CARD_TAG]: removeCardTag,
  [ADD_CARD_LINK]: addCardLink,
  [REMOVE_CARD_LINK]: removeCardLink,
  [ADD_CARD_BLOCKER]: addCardBlocker,
  [REMOVE_CARD_BLOCKER]: removeCardBlocker,
  [ADD_MEMBER]: addMember,
  [SET_MEMBER_NAME]: setMemberName,
  [SET_MEMBER_TONE]: setMemberTone,
  [DELETE_MEMBER]: deleteMember,
  [REORDER_MEMBER]: reorderMember,
};

/**
 * Replays the draft's element actions over the authored board, in order.
 * Each action is reported on: applied, or why it is stale. Pure.
 */
export const reduceKanbanActions = (
  m: KanbanMessages,
  data: KanbanData,
  actions: readonly DraftAction[],
): { readonly data: KanbanData; readonly results: readonly ElementActionResult[] } => {
  let board = data;
  const results: ElementActionResult[] = [];
  for (const action of actions) {
    const step = STEPS[action.type];
    const next: Step =
      step === undefined
        ? {
            data: board,
            result: { id: action.id, title: action.type, stale: 'unsupported-action-type' },
          }
        : step(m, board, action);
    board = next.data;
    results.push(next.result);
  }
  return { data: board, results };
};
