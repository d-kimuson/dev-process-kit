import { html, nothing, svg, type TemplateResult } from 'lit';

import type { GitCanvasView, GitCommitView, GitLaneView, GitLegendView, GitLinkView } from '../present';

import { LANE_GUTTER } from '../layout';

export type GitHandlers = {
  readonly openCommit: (id: string) => void;
  readonly openBranch: (id: string) => void;
  readonly commitKey: (event: KeyboardEvent, id: string) => void;
};

const DASH = { solid: nothing, dashed: '6 5', dotted: '1.5 4.5' } as const;

const renderLink = (link: GitLinkView): TemplateResult => svg`<path
  class=${link.className}
  data-link=${link.id}
  data-tone=${link.tone}
  d=${link.d}
  stroke-dasharray=${DASH[link.line]}
></path>`;

const renderRail = (lane: GitLaneView, width: number): TemplateResult => svg`<line
  class="git-rail"
  data-tone=${lane.tone}
  x1=${LANE_GUTTER - 8}
  x2=${width}
  y1=${lane.y}
  y2=${lane.y}
></line>`;

const renderLane = (lane: GitLaneView, handlers: GitHandlers): TemplateResult => html`<button
  type="button"
  class=${lane.className}
  data-branch=${lane.id}
  data-tone=${lane.tone}
  data-dpk-target=${lane.target}
  data-grill-questions=${lane.grillQuestions ?? nothing}
  style="top:${lane.y}px; width:${LANE_GUTTER - 24}px"
  aria-pressed=${lane.selected ? 'true' : 'false'}
  title=${lane.title}
  @click=${() => handlers.openBranch(lane.id)}
>
  <i class="git-lane-swatch" aria-hidden="true"></i><span class="git-lane-label">${lane.label}</span>
</button>`;

const renderCommit = (commit: GitCommitView, handlers: GitHandlers): TemplateResult => html`<button
  type="button"
  class=${commit.className}
  data-commit=${commit.id}
  data-tone=${commit.tone}
  data-dpk-target=${commit.target}
  data-grill-questions=${commit.grillQuestions ?? nothing}
  style="left:${commit.x}px; top:${commit.y}px"
  aria-pressed=${commit.selected ? 'true' : 'false'}
  aria-label=${commit.ariaLabel}
  title=${commit.title}
  @click=${() => handlers.openCommit(commit.id)}
  @keydown=${(event: KeyboardEvent) => handlers.commitKey(event, commit.id)}
>
  ${
    commit.tags.length === 0
      ? nothing
      : html`<span class="git-tags">${commit.tags.map((tag) => html`<span class="git-tag">${tag}</span>`)}</span>`
  }
  <i class="git-dot" aria-hidden="true"></i>
  <span class="git-message">${commit.message}</span>
</button>`;

export const renderCanvas = (view: GitCanvasView | null, handlers: GitHandlers): TemplateResult => {
  if (view === null) return html``;
  const merges = view.links.filter((link) => link.beneath);
  const others = view.links.filter((link) => !link.beneath);
  return html`<div class="git-world" style="width:${view.width}px; height:${view.height}px">
    <svg
      class="diagram-edges git-edges"
      width=${view.width}
      height=${view.height}
      viewBox="0 0 ${view.width} ${view.height}"
      aria-hidden="true"
    >
      ${view.lanes.map((lane) => renderRail(lane, view.width))} ${merges.map(renderLink)} ${others.map(renderLink)}
    </svg>
    <div class="git-lanes" role="group" aria-label=${view.lanesLabel}>
      ${view.lanes.map((lane) => renderLane(lane, handlers))}
    </div>
    <div class="git-commits">${view.commits.map((commit) => renderCommit(commit, handlers))}</div>
  </div>`;
};

export const renderLegend = (view: GitLegendView | null): TemplateResult | typeof nothing =>
  view === null
    ? nothing
    : html`<div class="diagram-legend" role="group" aria-label=${view.label}>
        ${view.kinds.map(
          (kind) =>
            html`<span
              ><svg
                class="git-legend-line"
                data-tone=${kind.tone ?? 'neutral'}
                width="22"
                height="6"
                aria-hidden="true"
              >
                <line x1="1" x2="21" y1="3" y2="3" stroke-dasharray=${DASH[kind.line]}></line></svg
              >${kind.label}</span
            >`,
        )}
      </div>`;
