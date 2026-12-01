import { html, svg, nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';
import type { LayoutPoint } from '../../lib/layout/layered';
import type { CanvasDetail } from '../base/detail-fields';
import type { ViewState } from '../base/viewport';

import { END_MARKERS, edgeEnds } from '../../components/diagram/edge';
import { iconChevronDown, iconChevronRight } from '../../core/icons';
import { endFrame } from '../../lib/layout/path-steps';
import { BoardCanvasChromeElement, CHROMELESS_FIGURE_PADDING } from '../base/element';
import { tagStateMatches, type ElementState } from '../base/model';
import { diagramStyles } from '../base/styles';
import { sequenceDiagramMessages } from './messages';
import {
  emptySequenceData,
  flattenMessages,
  messageLabelBox,
  layoutSequence,
  messageNumbers,
  PARTICIPANT_PITCH,
  parseSequenceData,
  type SequenceDiagramData,
  type SequenceFragment,
  type SequenceItem,
  type SequenceLayout,
  type SequenceMessage,
  type SequenceParticipant,
} from './model';
import { sequenceStyles } from './styles';

/** Each participant takes the next hue in turn, and the messages it sends carry that hue. */
const PARTICIPANT_HUES = ['blue', 'violet', 'green', 'amber'] as const;

export type SequenceSelection =
  | { readonly kind: 'participant'; readonly id: string }
  | { readonly kind: 'message'; readonly id: string };

/**
 * Interaction diagram: participants on a rail, messages as numbered rows. It
 * reads as a document figure rather than a canvas — the rows keep the place
 * the layout gives them and the canvas scrolls, sideways no further than the
 * diagram's own edges — so there is no zoom and nothing to pan off its spot.
 */
export class DpkBoardSequenceDiagram extends BoardCanvasChromeElement<SequenceDiagramData, SequenceSelection> {
  static override styles: CSSResultGroup = [diagramStyles, sequenceStyles];

  #layout: SequenceLayout | null = null;
  #numbers: ReadonlyMap<string, string> = new Map();
  #collapsed = new Map<string, boolean>();
  #relatedMessages = new Set<string>();
  #relatedParticipants = new Set<string>();
  #signature = '';
  #version = 0;

  /** Each message keeps its sequence number, matching the badge the canvas renders beside it. */
  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    const numbers = messageNumbers(items);
    return [
      ...items.participants.map((participant) => ({
        value: this.commentRef('participant', participant.id),
        label: participant.name,
      })),
      ...flattenMessages(items.items).map((message) => ({
        value: this.commentRef('message', message.id),
        label: `${numbers.get(message.id) ?? ''} ${message.title}`.trim(),
      })),
    ];
  }

  protected override parseData(input: unknown): SequenceDiagramData {
    this.#collapsed.clear();
    return parseSequenceData(input);
  }

  protected override emptyData(): SequenceDiagramData {
    return emptySequenceData();
  }

  protected override defaultHeading(): string {
    return sequenceDiagramMessages(this.locale).heading;
  }

  protected override shellClass(): string {
    return 'sequence';
  }

  protected override emptyMessage(): string {
    return sequenceDiagramMessages(this.locale).empty;
  }

  protected override get scrollCanvas(): boolean {
    return true;
  }

  /**
   * The rail follows the canvas's own scroll, in the same `x` a panned world
   * would carry, so a card stays under its lifeline. The scale is the
   * canvas's: 1 for the board, the figure's fit when `chrome="none"`.
   */
  protected override onViewChange(view: ViewState): void {
    const rail = this.renderRoot.querySelector<HTMLElement>('.sequence-rail-world');
    if (rail === null) return;
    // With where its cards sit, not their size: a scaled card would grow past
    // the rail's height and be cut off.
    rail.style.transform = `translateX(${view.x}px)`;
    rail.style.setProperty('--sequence-scale', String(view.scale));
  }

  protected override hasSelection(selection: SequenceSelection): boolean {
    const items = this.items();
    return selection.kind === 'participant'
      ? items.participants.some((participant) => participant.id === selection.id)
      : flattenMessages(items.items).some((message) => message.id === selection.id);
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: SequenceSelection): CanvasDetail | null {
    const m = sequenceDiagramMessages(this.locale);
    const items = this.items();
    const participantName = (id: string) => items.participants.find((participant) => participant.id === id)?.name ?? id;
    if (selection.kind === 'participant') {
      const participant = items.participants.find((candidate) => candidate.id === selection.id);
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
    const message = flattenMessages(items.items).find((candidate) => candidate.id === selection.id);
    if (message === undefined) return null;
    const number = messageNumbers(items).get(message.id);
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
  }

  protected override tagItems(): readonly (readonly string[])[] {
    return flattenMessages(this.items().items).map((message) => message.tags);
  }

  protected override statsText(): string {
    const layout = this.#layout;
    const total = flattenMessages(this.items().items).length;
    return layout === null ? '' : sequenceDiagramMessages(this.locale).stats(layout.rows.length, total);
  }

  protected override contentSize(): { readonly width: number; readonly height: number } | null {
    const layout = this.#layout;
    if (layout === null || layout.rows.length === 0) return null;
    return { width: layout.width, height: layout.height };
  }

  protected override isEmpty(): boolean {
    return this.contentSize() === null;
  }

  protected override layoutVersion(): number {
    return this.#version;
  }

  protected override refreshContent(): void {
    const data = this.#viewData();
    const state = this.tagFilter;
    const signature = [
      state.match,
      this.chromeless ? 'figure' : 'chrome',
      [...state.active].join(','),
      [...this.#collapsed].map(([id, value]) => `${id}:${value}`).join(','),
      flattenMessages(data.items)
        .map((message) => message.id)
        .join(','),
    ].join('|');
    if (signature !== this.#signature) {
      this.#signature = signature;
      this.#version += 1;
      this.#numbers = messageNumbers(this.items());
      const margins = this.chromeless
        ? { topMargin: CHROMELESS_FIGURE_PADDING, bottomMargin: CHROMELESS_FIGURE_PADDING }
        : {};
      this.#layout = layoutSequence(data, (message) => tagStateMatches(message.tags, state), margins);
    }
    this.#relatedMessages = new Set();
    this.#relatedParticipants = new Set();
    const selection = this.selection;
    const layout = this.#layout;
    if (selection !== null && layout !== null) {
      if (selection.kind === 'message') {
        const row = layout.rows.find((entry) => entry.message.id === selection.id);
        this.#relatedMessages.add(selection.id);
        if (row) {
          this.#relatedParticipants.add(row.message.from);
          this.#relatedParticipants.add(row.message.to);
        }
      } else {
        for (const row of layout.rows) {
          if (row.message.from !== selection.id && row.message.to !== selection.id) continue;
          this.#relatedMessages.add(row.message.id);
        }
      }
    }
  }

  /** The guard and what the message guarantees, which only the tooltip carries. */
  #tooltip(message: SequenceMessage, m: ReturnType<typeof sequenceDiagramMessages>): string {
    const detail = message.detail === null ? null : `${m.detailLabel(message.style)}: ${message.detail}`;
    return [message.guard, detail].filter((value) => value !== null).join('\n') || message.title;
  }

  /** The data with local collapse overrides applied. */
  #viewData(): SequenceDiagramData {
    const items = this.items();
    const apply = (entries: readonly SequenceItem[]): readonly SequenceItem[] =>
      entries.map((entry) => {
        if (entry.kind === 'message') return entry;
        return {
          ...entry,
          collapsed: this.#collapsed.get(entry.id) ?? entry.collapsed,
          branches: entry.branches.map((branch) => ({ label: branch.label, items: apply(branch.items) })),
        };
      });
    return { participants: items.participants, items: apply(items.items) };
  }

  #isCollapsed(fragment: SequenceFragment): boolean {
    return (
      this.#layout?.frames.find((frame) => frame.fragment.id === fragment.id)?.fragment.collapsed ?? fragment.collapsed
    );
  }

  #toggleFragment(fragment: SequenceFragment): void {
    this.#collapsed.set(fragment.id, !this.#isCollapsed(fragment));
    this.requestUpdate();
  }

  #messageState(id: string): ElementState {
    const selected = this.selection?.kind === 'message' && this.selection.id === id;
    const related = !selected && this.#relatedMessages.has(id);
    return {
      selected,
      related,
      dimmed: this.selection !== null && !selected && !related,
      depth: null,
    };
  }

  #participantState(id: string): ElementState {
    const selected = this.selection?.kind === 'participant' && this.selection.id === id;
    const related = !selected && this.#relatedParticipants.has(id);
    return {
      selected,
      related,
      dimmed: this.selection !== null && !selected && !related,
      depth: null,
    };
  }

  protected override renderAboveCanvas(): TemplateResult | typeof nothing {
    const layout = this.#layout;
    if (layout === null) return nothing;
    const m = sequenceDiagramMessages(this.locale);
    return html`
      <div
        class="sequence-rail"
        role="group"
        aria-label=${m.participants}
        style="--sequence-pitch:${PARTICIPANT_PITCH}px"
      >
        <div class="sequence-rail-world">
          ${layout.participants.map((participant) => this.#renderParticipant(participant, layout))}
        </div>
      </div>
    `;
  }

  /** A toned message stands out in its tone; once any message is toned, the rest step back. */
  #emphasis(message: SequenceMessage): { readonly className: string | false; readonly style: string } {
    if (message.tone !== null) return { className: 'is-toned', style: `--sequence-tone:var(--dpk-${message.tone})` };
    const anyToned = flattenMessages(this.items().items).some((candidate) => candidate.tone !== null);
    return { className: anyToned && 'is-quiet', style: '' };
  }

  #hue(participantId: string): string {
    const index = this.items().participants.findIndex((participant) => participant.id === participantId);
    return `--sequence-hue:var(--dpk-${PARTICIPANT_HUES[Math.max(0, index) % PARTICIPANT_HUES.length]})`;
  }

  #renderParticipant(participant: SequenceParticipant, layout: SequenceLayout): TemplateResult {
    const center = layout.x.get(participant.id) ?? 0;
    const state = this.#participantState(participant.id);
    return html`
      <button
        type="button"
        class=${this.elementClass(state, 'sequence-participant', participant.external && 'is-external')}
        data-participant=${participant.id}
        data-grill-questions=${this.questionsOf(participant)}
        data-dpk-target=${this.commentRef('participant', participant.id)}
        style="--sequence-center:${center}px; ${this.#hue(participant.id)}"
        aria-pressed=${state.selected ? 'true' : 'false'}
        title=${participant.description ?? participant.name}
        @click=${() => this.openSelection({ kind: 'participant', id: participant.id })}
      >
        <span class="sequence-symbol" aria-hidden="true">${participant.symbol ?? participant.name.slice(0, 2)}</span>
        <span class="sequence-names">
          <span class="sequence-name">${participant.name}</span>
          ${participant.role === null ? nothing : html`<span class="sequence-role">${participant.role}</span>`}
        </span>
      </button>
    `;
  }

  protected override renderCanvas(): TemplateResult {
    const layout = this.#layout;
    if (layout === null) return html``;
    const m = sequenceDiagramMessages(this.locale);
    return html`
      ${this.#renderEdges(layout, m)}
      ${layout.frames.map(
        (frame) => html`<div
          class="sequence-frame"
          style="left:${frame.x}px; top:${frame.y}px; width:${frame.width}px; height:${frame.height}px"
        ></div>`,
      )}
      ${layout.frames.map((frame) =>
        this.#renderFrameHeader(frame.fragment, frame.x, frame.y, frame.width, frame.count, m),
      )}
      ${layout.branches.map(
        (branch) => html`<span
          class="sequence-branch"
          style="left:${branch.x}px; top:${branch.y}px; max-width:${branch.width}px"
          title=${branch.label}
          >[${branch.label}]</span
        >`,
      )}
      ${layout.folds.map((fold) => {
        const labels = fold.fragment.branches.map((branch) => `[${branch.label}]`).join(' / ');
        return html`<span
          class="sequence-fold"
          style="left:${fold.x}px; top:${fold.y}px; max-width:${fold.width}px"
          title=${labels}
          >${labels}</span
        >`;
      })}
      ${layout.rows.map((row) => this.#renderMessage(row.y, row.message, layout, m))}
    `;
  }

  #renderEdges(layout: SequenceLayout, m: ReturnType<typeof sequenceDiagramMessages>): TemplateResult {
    const lifelines = layout.participants.map(
      (participant) =>
        svg`<path
          class="sequence-lifeline"
          d=${`M${layout.x.get(participant.id) ?? 0} 0 V${layout.height}`}
        ></path>`,
    );
    const dividers = layout.dividers.map(
      (divider) => svg`<path class="sequence-divider" d=${`M${divider.x} ${divider.y} h${divider.width}`}></path>`,
    );
    const messages = layout.rows.map((row) => {
      const from = layout.x.get(row.message.from) ?? 0;
      const to = layout.x.get(row.message.to) ?? 0;
      const self = from === to;
      // A message is a hand-drawn line (a self-message is a square loop, not a
      // routed bend), so the board keeps its own `sequence-message` path and only
      // adds the inline head, placed from the same polyline.
      const d = self ? `M${from} ${row.y} h42 v25 H${from}` : `M${from} ${row.y} H${to}`;
      const points: readonly LayoutPoint[] = self
        ? [
            { x: from, y: row.y },
            { x: from + 42, y: row.y },
            { x: from + 42, y: row.y + 25 },
            { x: from, y: row.y + 25 },
          ]
        : [
            { x: from, y: row.y },
            { x: to, y: row.y },
          ];
      const state = this.#messageState(row.message.id);
      // Async is an open head; every other style keeps a filled arrow. Selection
      // and relation recolour the head through `--d-edge-line`, as before.
      const marker = row.message.style === 'async' ? END_MARKERS.openArrow : END_MARKERS.arrow;
      const select = () => this.openSelection({ kind: 'message', id: row.message.id });
      const emphasis = this.#emphasis(row.message);
      return svg`
        <g
          class=${this.elementClass(
            state,
            'sequence-message-row',
            'd-edge',
            `is-${row.message.style}`,
            state.related && 'is-lit',
            emphasis.className,
          )}
          data-message=${row.message.id}
          style="${this.#hue(row.message.from)}; ${emphasis.style}"
        >
          <title>${this.#tooltip(row.message, m)}</title>
          <path class="d-edge-hit" d=${d} role="button" tabindex="0"
            aria-label=${m.selectMessage(row.message.title)}
            @click=${select}
            @keydown=${(event: KeyboardEvent) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              select();
            }}></path>
          <path class="sequence-message is-${row.message.style}" d=${d}></path>
          <path class="d-edge-flow" d=${d}></path>
          ${edgeEnds([{ side: 'end', marker, frame: endFrame(points, 'end') }])}
        </g>
      `;
    });
    return html`<svg class="diagram-edges" width=${layout.width} height=${layout.height}>
      ${lifelines} ${dividers} ${messages}
    </svg>`;
  }

  #renderFrameHeader(
    fragment: SequenceFragment,
    x: number,
    y: number,
    width: number,
    count: number,
    m: ReturnType<typeof sequenceDiagramMessages>,
  ): TemplateResult {
    const collapsed = this.#isCollapsed(fragment);
    return html`
      <button
        type="button"
        class="sequence-frame-header"
        data-fragment=${fragment.id}
        style="left:${x}px; top:${y}px; width:${width}px"
        aria-expanded=${collapsed ? 'false' : 'true'}
        aria-label=${m.frameHeaderLabel(fragment.operator, fragment.title, collapsed)}
        @click=${() => this.#toggleFragment(fragment)}
      >
        <span class="sequence-frame-chevron">${collapsed ? iconChevronRight() : iconChevronDown()}</span>
        <span class="sequence-operator">${fragment.operator}</span>
        <span class="sequence-text">${fragment.title}</span>
        ${collapsed ? html`<span class="sequence-frame-count">${m.frameCount(count)}</span>` : nothing}
      </button>
    `;
  }

  #renderMessage(
    y: number,
    message: SequenceMessage,
    layout: SequenceLayout,
    m: ReturnType<typeof sequenceDiagramMessages>,
  ): TemplateResult {
    const from = layout.x.get(message.from) ?? 0;
    const to = layout.x.get(message.to) ?? 0;
    const state = this.#messageState(message.id);
    const { left, width } = messageLabelBox(from, to);
    const emphasis = this.#emphasis(message);
    return html`
      <button
        type="button"
        class=${this.elementClass(state, 'sequence-label', `is-${message.style}`, emphasis.className)}
        data-message-label=${message.id}
        data-grill-questions=${this.questionsOf(message)}
        data-dpk-target=${this.commentRef('message', message.id)}
        data-dpk-check="off"
        style="left:${left}px; top:${y - 5}px; width:${width}px; ${this.#hue(message.from)}; ${emphasis.style}"
        title=${this.#tooltip(message, m)}
        @click=${() => this.openSelection({ kind: 'message', id: message.id })}
      >
        <span class="sequence-number">${this.#numbers.get(message.id) ?? ''}</span>
        <span class="sequence-text">${message.title}</span>
      </button>
    `;
  }
}
