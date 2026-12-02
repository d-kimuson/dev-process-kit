import { html, nothing, svg, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { DependencyEdge, DependencyGraph, DependencyNode } from '../dependency-graph';
import type { UsmMessages } from '../messages';

import { statusIcon, statusToneStyle } from './tone';

/**
 * The dependencies tab: every story in a relation as a box, every blocking relation as an
 * arrow from the story that must come first to the one waiting on it. The
 * figure sits in the kit's canvas panel (`dpk-dialog-panel canvas`), so it pans,
 * zooms and fits like the boards do, and a box is a button that opens its story
 * in the panel beside the map.
 *
 * The boxes and lines come laid out from `presentDependencyGraph`; this only
 * draws them. A finished story is dimmed — it holds no one up any more — and
 * the arrows and boxes on the critical path are brought forward.
 */
export const renderDependencyGraph = (
  m: UsmMessages,
  graph: DependencyGraph,
  open: (storyId: string) => void,
  selected: string | undefined,
): TemplateResult => {
  if (graph.dependencies === 0) {
    return html`<section class="usm-dependencies" data-testid="usm-dependencies">
      <div class="empty">
        <h2>${m.dependenciesEmptyTitle}</h2>
        <p>${m.dependenciesEmptyBody}</p>
      </div>
    </section>`;
  }
  const title = m.dependenciesCanvas;
  return html`<section class="usm-dependencies" data-testid="usm-dependencies">
    <dpk-dialog-panel
      class="dep-panel"
      canvas
      label=${title}
      align="start"
      initial="fit"
      content-width=${graph.width}
      content-height=${graph.height}
    >
      <div slot="heading" class="dep-head">
        <span class="dep-summary">${m.dependencySummary(graph.nodes.length, graph.dependencies)}</span>
        ${graph.unrelated === 0 ? nothing : html`<span class="dep-unrelated">${m.dependenciesUnrelated(graph.unrelated)}</span>`}
        <span class="dep-legend">
          <span class="dep-legend-item" data-kind="critical">${m.dependenciesCriticalLegend}</span>
          <span class="dep-legend-item" data-kind="finished">${m.dependenciesFinishedLegend}</span>
        </span>
      </div>
      <div class="dep-hint">${m.dependenciesArrowHint}</div>
      <svg class="dep-lines" width=${graph.width} height=${graph.height} aria-hidden="true">
        <defs>
          <marker
            id="usm-dep-arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path class="dep-arrow" d="M0,0 L8,4 L0,8 z"></path>
          </marker>
          <marker
            id="usm-dep-arrow-critical"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path class="dep-arrow" data-kind="critical" d="M0,0 L8,4 L0,8 z"></path>
          </marker>
        </defs>
        ${repeat(
          graph.edges,
          (edge) => edge.id,
          (edge) => renderEdge(edge),
        )}
      </svg>
      ${repeat(
        graph.nodes,
        (node) => node.id,
        (node) => renderNode(m, node, node.id === selected, open),
      )}
    </dpk-dialog-panel>
  </section>`;
};

const pointsOf = (edge: DependencyEdge): string => edge.points.map((point) => `${point.x},${point.y}`).join(' ');

const renderEdge = (edge: DependencyEdge): TemplateResult => svg`<polyline
  class="dep-line"
  data-critical=${String(edge.critical)}
  points=${pointsOf(edge)}
  marker-end=${`url(#${edge.critical ? 'usm-dep-arrow-critical' : 'usm-dep-arrow'})`}
></polyline>`;

const renderNode = (
  m: UsmMessages,
  node: DependencyNode,
  selected: boolean,
  open: (storyId: string) => void,
): TemplateResult => html`<button
  class="dep-node"
  type="button"
  data-story=${node.id}
  data-finished=${String(node.finished)}
  data-critical=${String(node.critical)}
  aria-current=${selected ? 'true' : nothing}
  aria-label=${`${node.key} ${node.name}`}
  style=${`${statusToneStyle(node.status?.tone)};left:${node.x}px;top:${node.y}px;width:${node.width}px;height:${node.height}px`}
  title=${node.name}
  @click=${() => open(node.id)}
>
  <span class="dep-node-head">
    ${node.status === null ? nothing : statusIcon(node.status)}
    <span class="dep-node-name">${node.name}</span>
  </span>
  <span class="dep-node-meta"
    ><span class="dep-node-key">${node.key}</span>
    ${node.place === '' ? nothing : html`<span class="dep-node-place">${node.place}</span>`}</span
  >
  ${node.critical ? html`<span class="dep-node-mark" title=${m.dependenciesCriticalLegend}></span>` : nothing}
</button>`;
