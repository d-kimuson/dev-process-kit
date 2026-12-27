import type { EndFrame } from '../../lib/layout/path-steps';
import type { SequenceDiagramMessages } from './messages';

import { classNames, type ElementState } from '../base/model';
import {
  flattenMessages,
  messageLabelBox,
  messageNumbers,
  type SequenceDiagramData,
  type SequenceFragment,
  type SequenceLayout,
  type SequenceMessage,
  type SequenceParticipant,
} from './model';

export type SequenceSelection =
  | { readonly kind: 'participant'; readonly id: string }
  | { readonly kind: 'message'; readonly id: string };

/** Each participant takes the next hue in turn, and the messages it sends carry that hue. */
const PARTICIPANT_HUES = ['blue', 'violet', 'green', 'amber'] as const;

/** Async is an open head; every other style keeps a filled arrow. */
export type SequenceMarker = 'arrow' | 'openArrow';

export type SequenceParticipantView = {
  readonly id: string;
  readonly className: string;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly center: number;
  readonly hue: string;
  readonly selected: boolean;
  readonly titleText: string;
  readonly symbol: string;
  readonly name: string;
  readonly role: string | null;
};

export type SequenceFrameBoxView = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export type SequenceFrameHeaderView = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly collapsed: boolean;
  readonly ariaLabel: string;
  readonly operator: string;
  readonly title: string;
  /** Only a folded frame says how many messages it hides. */
  readonly count: string | null;
};

export type SequenceBranchView = {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
};

export type SequenceFoldView = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly labels: string;
};

export type SequenceMessageEdgeView = {
  readonly id: string;
  readonly className: string;
  readonly title: string;
  readonly ariaLabel: string;
  readonly d: string;
  readonly style: string;
  readonly cssText: string;
  readonly marker: SequenceMarker;
  readonly endFrame: EndFrame;
};

export type SequenceLabelView = {
  readonly id: string;
  readonly className: string;
  readonly grillQuestions: string | null;
  readonly target: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly cssText: string;
  readonly title: string;
  readonly number: string;
  readonly text: string;
};

export type SequenceCanvasView = {
  readonly width: number;
  readonly height: number;
  readonly lifelines: readonly { readonly id: string; readonly x: number }[];
  readonly dividers: readonly { readonly x: number; readonly y: number; readonly width: number }[];
  readonly messages: readonly SequenceMessageEdgeView[];
  readonly frames: readonly SequenceFrameBoxView[];
  readonly headers: readonly SequenceFrameHeaderView[];
  readonly branches: readonly SequenceBranchView[];
  readonly folds: readonly SequenceFoldView[];
  readonly labels: readonly SequenceLabelView[];
};

export type SequenceRailView = {
  readonly participantsLabel: string;
  readonly participants: readonly SequenceParticipantView[];
};

export type SequenceSource = {
  readonly data: SequenceDiagramData;
  readonly layout: SequenceLayout;
  readonly numbers: ReadonlyMap<string, string>;
  readonly collapsed: (fragment: SequenceFragment) => boolean;
  readonly selection: SequenceSelection | null;
  readonly relatedMessages: ReadonlySet<string>;
  readonly relatedParticipants: ReadonlySet<string>;
  readonly m: SequenceDiagramMessages;
  readonly commentRef: (kind: string, id: string) => string;
  readonly questionsOf: (item: { readonly questions?: string | null }) => string | null;
};

const stateOf = (selected: boolean, related: boolean, anySelected: boolean): ElementState => ({
  selected,
  related,
  dimmed: anySelected && !selected && !related,
  depth: null,
});

export const presentHue = (data: SequenceDiagramData, participantId: string): string => {
  const index = data.participants.findIndex((participant) => participant.id === participantId);
  return `--sequence-hue:var(--dpk-${PARTICIPANT_HUES[Math.max(0, index) % PARTICIPANT_HUES.length]})`;
};

/** A toned message stands out in its tone; once any message is toned, the rest step back. */
export const presentEmphasis = (
  message: SequenceMessage,
  anyToned: boolean,
): { readonly className: string | false; readonly style: string } =>
  message.tone !== null
    ? { className: 'is-toned', style: `--sequence-tone:var(--dpk-${message.tone})` }
    : { className: anyToned && 'is-quiet', style: '' };

export const presentTooltip = (message: SequenceMessage, m: SequenceDiagramMessages): string => {
  const detail = message.detail === null ? null : `${m.detailLabel(message.style)}: ${message.detail}`;
  return [message.guard, detail].filter((value) => value !== null).join('\n') || message.title;
};

const presentParticipant = (participant: SequenceParticipant, source: SequenceSource): SequenceParticipantView => {
  const anySelected = source.selection !== null;
  const selected = source.selection?.kind === 'participant' && source.selection.id === participant.id;
  const related = !selected && source.relatedParticipants.has(participant.id);
  const state = stateOf(selected, related, anySelected);
  return {
    id: participant.id,
    className: classNames(
      'sequence-participant',
      participant.external && 'is-external',
      state.selected && 'is-selected',
      state.related && 'is-related',
      state.dimmed && 'is-dimmed',
    ),
    grillQuestions: source.questionsOf(participant),
    target: source.commentRef('participant', participant.id),
    center: source.layout.x.get(participant.id) ?? 0,
    hue: presentHue(source.data, participant.id),
    selected: state.selected,
    titleText: participant.description ?? participant.name,
    symbol: participant.symbol ?? participant.name.slice(0, 2),
    name: participant.name,
    role: participant.role,
  };
};

const presentMessageState = (message: SequenceMessage, source: SequenceSource): ElementState => {
  const selected = source.selection?.kind === 'message' && source.selection.id === message.id;
  const related = !selected && source.relatedMessages.has(message.id);
  return stateOf(selected, related, source.selection !== null);
};

export const presentRail = (source: SequenceSource): SequenceRailView => ({
  participantsLabel: source.m.participants,
  participants: source.layout.participants.map((participant) => presentParticipant(participant, source)),
});

export const presentCanvas = (
  source: SequenceSource,
  frameOf: (points: readonly { readonly x: number; readonly y: number }[]) => EndFrame,
): SequenceCanvasView => {
  const { layout, m } = source;
  const anyToned = flattenMessages(source.data.items).some((message) => message.tone !== null);
  const messages = layout.rows.map((row): SequenceMessageEdgeView => {
    const from = layout.x.get(row.message.from) ?? 0;
    const to = layout.x.get(row.message.to) ?? 0;
    const self = from === to;
    const y = row.y;
    const d = self ? `M${from} ${y} h42 v25 H${from}` : `M${from} ${y} H${to}`;
    const points = self
      ? [
          { x: from, y },
          { x: from + 42, y },
          { x: from + 42, y: y + 25 },
          { x: from, y: y + 25 },
        ]
      : [
          { x: from, y },
          { x: to, y },
        ];
    const state = presentMessageState(row.message, source);
    const emphasis = presentEmphasis(row.message, anyToned);
    return {
      id: row.message.id,
      className: classNames(
        'sequence-message-row',
        'd-edge',
        `is-${row.message.style}`,
        state.related && 'is-lit',
        (state.related || state.selected) && 'is-flowing',
        emphasis.className,
        state.selected && 'is-selected',
        state.related && 'is-related',
        state.dimmed && 'is-dimmed',
      ),
      title: presentTooltip(row.message, m),
      ariaLabel: m.selectMessage(row.message.title),
      d,
      style: row.message.style,
      cssText: `${presentHue(source.data, row.message.from)}; ${emphasis.style}`,
      marker: row.message.style === 'async' ? 'openArrow' : 'arrow',
      endFrame: frameOf(points),
    };
  });
  const labels = layout.rows.map((row): SequenceLabelView => {
    const from = layout.x.get(row.message.from) ?? 0;
    const to = layout.x.get(row.message.to) ?? 0;
    const box = messageLabelBox(from, to);
    const state = presentMessageState(row.message, source);
    const emphasis = presentEmphasis(row.message, anyToned);
    return {
      id: row.message.id,
      className: classNames(
        'sequence-label',
        `is-${row.message.style}`,
        emphasis.className,
        state.selected && 'is-selected',
        state.related && 'is-related',
        state.dimmed && 'is-dimmed',
      ),
      grillQuestions: source.questionsOf(row.message),
      target: source.commentRef('message', row.message.id),
      left: box.left,
      top: row.y - 5,
      width: box.width,
      cssText: `${presentHue(source.data, row.message.from)}; ${emphasis.style}`,
      title: presentTooltip(row.message, m),
      number: source.numbers.get(row.message.id) ?? '',
      text: row.message.title,
    };
  });
  return {
    width: layout.width,
    height: layout.height,
    lifelines: layout.participants.map((participant) => ({
      id: participant.id,
      x: layout.x.get(participant.id) ?? 0,
    })),
    dividers: layout.dividers.map((divider) => ({ x: divider.x, y: divider.y, width: divider.width })),
    messages,
    frames: layout.frames.map((frame) => ({
      id: frame.fragment.id,
      x: frame.x,
      y: frame.y,
      width: frame.width,
      height: frame.height,
    })),
    headers: layout.frames.map((frame) => {
      const collapsed = source.collapsed(frame.fragment);
      return {
        id: frame.fragment.id,
        x: frame.x,
        y: frame.y,
        width: frame.width,
        collapsed,
        ariaLabel: m.frameHeaderLabel(frame.fragment.operator, frame.fragment.title, collapsed),
        operator: frame.fragment.operator,
        title: frame.fragment.title,
        count: collapsed ? m.frameCount(frame.count) : null,
      };
    }),
    branches: layout.branches.map((branch) => ({
      label: branch.label,
      x: branch.x,
      y: branch.y,
      width: branch.width,
    })),
    folds: layout.folds.map((fold) => ({
      x: fold.x,
      y: fold.y,
      width: fold.width,
      labels: fold.fragment.branches.map((branch) => `[${branch.label}]`).join(' / '),
    })),
    labels,
  };
};

export type SequenceDetailView = {
  readonly kind: string;
  readonly name: string;
  readonly fields: readonly { readonly label: string; readonly value: string | null }[];
};

export const presentDetail = (
  data: SequenceDiagramData,
  selection: SequenceSelection,
  m: SequenceDiagramMessages,
): SequenceDetailView | null => {
  const participantName = (id: string) => data.participants.find((participant) => participant.id === id)?.name ?? id;
  if (selection.kind === 'participant') {
    const participant = data.participants.find((candidate) => candidate.id === selection.id);
    if (participant === undefined) return null;
    return {
      kind: m.participant,
      name: participant.name,
      fields: [
        { label: m.detailRole, value: participant.role },
        { label: m.detailDescription, value: participant.description },
      ],
    };
  }
  const message = flattenMessages(data.items).find((candidate) => candidate.id === selection.id);
  if (message === undefined) return null;
  const number = messageNumbers(data).get(message.id);
  return {
    kind: m.message,
    name: number === undefined ? message.title : `${number} ${message.title}`,
    fields: [
      { label: m.detailFrom, value: participantName(message.from) },
      { label: m.detailTo, value: participantName(message.to) },
      { label: m.detailGuard, value: message.guard },
      { label: m.detailLabel(message.style), value: message.detail },
    ],
  };
};
