import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';
import type { ViewState } from '../../lib/layout/viewport';
import type { CanvasDetail } from '../base/components/detail-fields';

import { endFrame } from '../../lib/layout/path-steps';
import { BoardCanvasChromeElement } from '../base/canvas/element';
import { CHROMELESS_FIGURE_PADDING } from '../base/element';
import { tagStateMatches } from '../base/model';
import { diagramStyles } from '../base/styles';
import { sequenceDiagramMessages } from './messages';
import {
  emptySequenceData,
  flattenMessages,
  layoutSequence,
  messageNumbers,
  parseSequenceData,
  type SequenceDiagramData,
  type SequenceFragment,
  type SequenceItem,
  type SequenceLayout,
} from './model';
import {
  presentCanvas,
  presentDetail,
  presentRail,
  type SequenceCanvasView,
  type SequenceRailView,
  type SequenceSelection,
  type SequenceSource,
} from './present';
import { renderCanvas, renderRail, type SequenceHandlers } from './render/canvas';
import { sequenceStyles } from './styles';

export type { SequenceSelection };

/**
 * Interaction diagram: participants on a rail, messages as numbered rows. It
 * reads as a document figure rather than a canvas — the rows keep the place
 * the layout gives them and the canvas scrolls, sideways no further than the
 * diagram's own edges — so there is no zoom and nothing to pan off its spot.
 */
export class DpkBoardSequenceDiagram extends BoardCanvasChromeElement<SequenceDiagramData, SequenceSelection> {
  protected boardName(): string {
    return 'sequence-diagram';
  }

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
    return presentDetail(this.items(), selection, sequenceDiagramMessages(this.locale));
  }

  protected override tagItems(): readonly (readonly string[])[] {
    return flattenMessages(this.items().items).map((message) => message.tags);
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

  #toggleFragment(id: string): void {
    const fragment = this.#layout?.frames.find((frame) => frame.fragment.id === id)?.fragment;
    const collapsed = this.#collapsed.get(id) ?? fragment?.collapsed ?? false;
    this.#collapsed.set(id, !collapsed);
    this.requestUpdate();
  }

  #railView(): SequenceRailView | null {
    const source = this.#source();
    return source === null ? null : presentRail(source);
  }

  #canvasView(): SequenceCanvasView | null {
    const source = this.#source();
    return source === null ? null : presentCanvas(source, (points) => endFrame(points, 'end'));
  }

  #source(): SequenceSource | null {
    const layout = this.#layout;
    if (layout === null) return null;
    return {
      data: this.#viewData(),
      layout,
      numbers: this.#numbers,
      collapsed: (fragment) => this.#isCollapsed(fragment),
      selection: this.selection,
      relatedMessages: this.#relatedMessages,
      relatedParticipants: this.#relatedParticipants,
      m: sequenceDiagramMessages(this.locale),
      commentRef: (kind, id) => this.commentRef(kind, id),
      questionsOf: (item) => {
        const questions = this.questionsOf(item);
        return questions === nothing ? null : questions;
      },
    };
  }

  readonly #handlers: SequenceHandlers = {
    openParticipant: (id) => this.openSelection({ kind: 'participant', id }),
    openMessage: (id) => this.openSelection({ kind: 'message', id }),
    toggleFragment: (id) => this.#toggleFragment(id),
  };

  protected override renderAboveCanvas(): TemplateResult | typeof nothing {
    const view = this.#railView();
    return view === null ? nothing : renderRail(view, this.#handlers);
  }

  protected override renderCanvas(): TemplateResult {
    return renderCanvas(this.#canvasView(), this.#handlers);
  }
}
