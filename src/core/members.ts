/**
 * The people a story or a card may be assigned to, shared by the contents
 * that have assignees (the USM map and the kanban board). A member is just a
 * name, a color and a stable id: the kit knows nothing of accounts.
 *
 * Pure: no DOM, no Lit, no content's own vocabulary.
 */

/** Theme accents a member may take. `gray` is the neutral ink, as in a status. */
export const MEMBER_TONES = ['gray', 'blue', 'violet', 'green', 'amber', 'accent'] as const;

export type MemberTone = (typeof MEMBER_TONES)[number];

export type Member = {
  readonly id: string;
  readonly name: string;
  readonly tone: MemberTone;
};

/** A member without its own tone takes the palette by position, skipping the neutral gray. */
export const defaultMemberTone = (index: number): MemberTone =>
  MEMBER_TONES[(index + 1) % MEMBER_TONES.length] ?? 'blue';

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** The letter a member's avatar shows: the first character of their name, or "?" for a blank one. */
export const initialOf = (name: string): string => {
  const [first] = graphemes.segment(name.trim());
  return first ? first.segment.toUpperCase() : '?';
};

/**
 * A member's color as the `--tone` custom property the shared avatar and chip
 * styles read; `gray` reads as the neutral ink rather than a hue.
 */
export const memberToneStyle = (tone: MemberTone): string =>
  `--tone: var(--dpk-${tone === 'gray' ? 'ink-faint' : tone})`;

/** One line of the members' settings: who a member is, where it sits, and how much work it holds. */
export type MemberRow = {
  readonly id: string;
  readonly name: string;
  readonly tone: MemberTone;
  /** The member right before it, `null` for the first: where "move up" goes. */
  readonly previousId: string | null;
  /** The member right after it, `null` for the last: where "move down" goes. */
  readonly nextId: string | null;
  /** How many of the content's items are assigned to it. */
  readonly count: number;
  /** Fraction of every item (0 when there are none). */
  readonly share: number;
};

/** The members in order, each with how many of `total` items it holds. */
export const memberRows = (
  members: readonly Member[],
  countOf: (memberId: string) => number,
  total: number,
): readonly MemberRow[] =>
  members.map((member, index) => {
    const count = countOf(member.id);
    return {
      id: member.id,
      name: member.name,
      tone: member.tone,
      previousId: members[index - 1]?.id ?? null,
      nextId: members[index + 1]?.id ?? null,
      count,
      share: total === 0 ? 0 : count / total,
    };
  });
