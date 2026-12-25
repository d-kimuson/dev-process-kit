import { nothing, type CSSResultGroup, type TemplateResult } from 'lit';

import type { CommentTargetOption } from '../../core/types';
import type { CanvasDetail } from '../base/components/detail-fields';

import { BoardCanvasChromeElement } from '../base/canvas/element';
import { tagStateMatches } from '../base/model';
import { diagramStyles } from '../base/styles';
import { layoutGitGraph, type GitLayout } from './layout';
import { gitGraphMessages } from './messages';
import { emptyGitGraphData, parseGitGraphData, type GitGraphData } from './model';
import { presentCanvas, presentDetail, presentLegend, type GitSelection } from './present';
import { renderCanvas, renderLegend, type GitHandlers } from './render/canvas';
import { gitGraphStyles } from './styles';

export type { GitSelection };

/** Below this the messages are too small to read, so a long history opens at its start at 100% instead. */
const READABLE_SCALE = 0.7;

/**
 * Branches as lanes, commits in time order along them; forks and merges bend
 * between lanes. Selecting a commit lights everything it is built on.
 */
export class DpkBoardGitGraph extends BoardCanvasChromeElement<GitGraphData, GitSelection> {
  protected boardName(): string {
    return 'git-graph';
  }

  static override styles: CSSResultGroup = [diagramStyles, gitGraphStyles];

  #layout: GitLayout | null = null;
  #layoutOf: GitGraphData | null = null;
  #matches: ReadonlySet<string> | null = null;
  #signature = '';
  #version = 0;

  protected override parseData(input: unknown): GitGraphData {
    return parseGitGraphData(input);
  }

  protected override emptyData(): GitGraphData {
    return emptyGitGraphData();
  }

  protected override defaultHeading(): string {
    return gitGraphMessages(this.locale).heading;
  }

  protected override shellClass(): string {
    return 'git-graph';
  }

  protected override emptyMessage(): string {
    return gitGraphMessages(this.locale).empty;
  }

  protected override commentItems(): readonly CommentTargetOption[] {
    const items = this.items();
    const branchLabel = (id: string) => items.branches.find((branch) => branch.id === id)?.label ?? id;
    return [
      ...items.branches.map((branch) => ({ value: this.commentRef('branch', branch.id), label: branch.label })),
      ...items.commits.map((commit) => ({
        value: this.commentRef('commit', commit.id),
        label: `${commit.message} · ${branchLabel(commit.branch)}`,
      })),
    ];
  }

  protected override hasSelection(selection: GitSelection): boolean {
    const items = this.items();
    return selection.kind === 'branch'
      ? items.branches.some((branch) => branch.id === selection.id)
      : items.commits.some((commit) => commit.id === selection.id);
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override detailFields(selection: GitSelection): CanvasDetail | null {
    return presentDetail(this.items(), selection, gitGraphMessages(this.locale));
  }

  protected override tagItems(): readonly (readonly string[])[] {
    return this.items().commits.map((commit) => commit.tags);
  }

  protected override contentSize(): { readonly width: number; readonly height: number } | null {
    const layout = this.#layout;
    if (layout === null || layout.commits.length === 0) return null;
    if (this.#matches !== null && this.#matches.size === 0) return null;
    return { width: layout.width, height: layout.height };
  }

  protected override isEmpty(): boolean {
    return this.contentSize() === null;
  }

  protected override layoutVersion(): number {
    return this.#version;
  }

  /** Filtering dims what does not match and keeps every commit in its column, so the reader's view stays put. */
  protected override refreshContent(): void {
    const data = this.items();
    if (data !== this.#layoutOf) {
      this.#layoutOf = data;
      this.#layout = layoutGitGraph(data);
    }
    const state = this.tagFilter;
    this.#matches =
      state.active.length === 0
        ? null
        : new Set(data.commits.filter((commit) => tagStateMatches(commit.tags, state)).map((commit) => commit.id));
    const signature = [
      this.chromeless ? 'figure' : 'chrome',
      data.commits.map((commit) => commit.id).join(','),
      data.branches.map((branch) => branch.id).join(','),
      this.#matches?.size === 0 ? 'none' : 'some',
    ].join('|');
    if (signature !== this.#signature) {
      this.#signature = signature;
      this.#version += 1;
    }
  }

  protected override initialView(): void {
    this.#openingView();
  }

  /**
   * The whole history when it fits readably; otherwise 100% at its start, the
   * oldest commits, so the messages stay legible. The zoom control still fits.
   */
  override resetView(): void {
    this.#openingView();
  }

  #openingView(): void {
    const viewport = this.viewport;
    if (viewport === null) return;
    if (this.chromeless) {
      this.fitViewport();
      return;
    }
    viewport.fit();
    if (viewport.view().scale < READABLE_SCALE) viewport.reset();
  }

  #commitKey(event: KeyboardEvent, id: string): void {
    const layout = this.#layout;
    if (layout === null) return;
    const commits = layout.commits;
    const index = commits.findIndex((entry) => entry.commit.id === id);
    const current = commits[index];
    if (current === undefined) return;
    const laneIndex = layout.lanes.findIndex((lane) => lane.branch.id === current.commit.branch);
    const nearestOn = (lane: number) => {
      const branch = layout.lanes[lane]?.branch.id;
      return commits
        .filter((entry) => entry.commit.branch === branch)
        .reduce<(typeof commits)[number] | undefined>(
          (best, entry) =>
            best === undefined || Math.abs(entry.column - current.column) < Math.abs(best.column - current.column)
              ? entry
              : best,
          undefined,
        );
    };
    const findLane = (step: number) => {
      for (let lane = laneIndex + step; lane >= 0 && lane < layout.lanes.length; lane += step) {
        const found = nearestOn(lane);
        if (found !== undefined) return found;
      }
      return undefined;
    };
    const moves: Record<string, () => (typeof commits)[number] | undefined> = {
      ArrowRight: () => commits[index + 1],
      ArrowLeft: () => commits[index - 1],
      ArrowDown: () => findLane(1),
      ArrowUp: () => findLane(-1),
      Home: () => commits[0],
      End: () => commits.at(-1),
    };
    const move = moves[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const target = move();
    if (target === undefined) return;
    const escaped = CSS.escape(target.commit.id);
    this.renderRoot.querySelector<HTMLElement>(`[data-commit="${escaped}"]`)?.focus();
  }

  readonly #handlers: GitHandlers = {
    openCommit: (id) => this.openSelection({ kind: 'commit', id }),
    openBranch: (id) => this.openSelection({ kind: 'branch', id }),
    commitKey: (event, id) => this.#commitKey(event, id),
  };

  protected override renderLegend(): TemplateResult | typeof nothing {
    return renderLegend(presentLegend(this.items(), gitGraphMessages(this.locale)));
  }

  protected override renderCanvas(): TemplateResult {
    const layout = this.#layout;
    if (layout === null) return renderCanvas(null, this.#handlers);
    return renderCanvas(
      presentCanvas({
        data: this.items(),
        layout,
        selection: this.selection,
        matches: this.#matches,
        m: gitGraphMessages(this.locale),
        commentRef: (kind, id) => this.commentRef(kind, id),
        questionsOf: (item) => {
          const questions = this.questionsOf(item);
          return questions === nothing ? null : questions;
        },
      }),
      this.#handlers,
    );
  }
}
