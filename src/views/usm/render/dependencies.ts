import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { DependencyGraph, DependencyNode } from '../dependency-graph';
import type { UsmChromeIntents } from '../intents';
import type { UsmMessages } from '../messages';
import type { StatusTone } from '../model';
import type { UsmHighlightView } from '../present';

import { renderHighlightToggle } from './highlight';
import { statusIcon, statusToneStyle } from './tone';

/** The diagram's own tone for a status tone: only `gray` has another name there. */
const diagramTone = (tone: StatusTone | undefined): string =>
  tone === undefined || tone === 'gray' ? 'neutral' : tone;

/**
 * The dependencies tab: the map's blocking relations drawn by the kit's
 * diagram component — the same figure the dependency graph board and the
 * catalog use. It lays the boxes out, routes the lines, bridges their
 * crossings, and (on a click) focuses the selected story's lines while the
 * rest fades, so what depends on what can be followed instead of guessed.
 *
 * What is the map's own is the face of a box (status, key, place), the dimming
 * of a finished story, and the critical path: its boxes and arrows are marked
 * only while the map's own toggle is on, which the figure offers in its head.
 */
export const renderDependencyGraph = (
  m: UsmMessages,
  highlight: UsmHighlightView,
  chrome: UsmChromeIntents,
  graph: DependencyGraph,
  selection: string | null,
  open: (storyId: string) => void,
): TemplateResult => {
  if (graph.dependencies === 0) {
    return html`<section class="usm-dependencies" data-testid="usm-dependencies">
      <div class="empty">
        <h2>${m.dependenciesEmptyTitle}</h2>
        <p>${m.dependenciesEmptyBody}</p>
      </div>
    </section>`;
  }
  const highlighting = selection !== null && graph.nodes.some((node) => node.id === selection);
  return html`<section class="usm-dependencies" data-testid="usm-dependencies">
    <div class="dep-bar">
      <span class="dep-summary">${m.dependencySummary(graph.nodes.length, graph.dependencies)}</span>
      ${
        graph.unrelated === 0
          ? nothing
          : html`<span class="dep-unrelated">${m.dependenciesUnrelated(graph.unrelated)}</span>`
      }
      ${
        // The legend says what the marks mean, so it is there only while they are drawn.
        graph.nodes.some((node) => node.critical) || graph.edges.some((edge) => edge.critical)
          ? html`<span class="dep-legend">
              <span class="dep-legend-item" data-kind="critical">${m.dependenciesCriticalLegend}</span>
            </span>`
          : nothing
      }
      ${renderHighlightToggle(m, highlight, chrome)}
    </div>
    <div class="dep-figure">
      <dpk-diagram
        label=${m.dependenciesCanvas}
        direction="right"
        layout="auto"
        .selection=${highlighting ? { kind: 'node', id: selection } : null}
        @dpk-diagram-select=${(event: CustomEvent<{ readonly selection: { kind: string; id: string } | null }>) => {
          const picked = event.detail.selection;
          if (picked?.kind === 'node') open(picked.id);
        }}
      >
        ${repeat(
          graph.nodes,
          (node) => node.id,
          (node) => renderNode(m, node),
        )}
        ${repeat(
          graph.edges,
          (edge) => edge.id,
          (edge) =>
            html`<dpk-diagram-edge
              id=${edge.id}
              from=${edge.from}
              to=${edge.to}
              end="arrow"
              tone=${edge.critical ? 'accent' : 'neutral'}
              ?emphasis=${edge.critical}
            ></dpk-diagram-edge>`,
        )}
      </dpk-diagram>
    </div>
    ${
      graph.nodes.some((node) => node.finished)
        ? html`<p class="dep-finished-note">${m.dependenciesFinishedLegend}</p>`
        : nothing
    }
  </section>`;
};

const renderNode = (m: UsmMessages, node: DependencyNode): TemplateResult => html`<dpk-diagram-node
  id=${node.id}
  tone=${diagramTone(node.status?.tone)}
  data-story=${node.id}
  data-finished=${String(node.finished)}
  data-critical=${String(node.critical)}
  aria-label=${`${node.key} ${node.name}`}
>
  <span class="dep-node">
    <span class="dep-node-head">
      ${node.status === null ? nothing : statusIcon(node.status)}
      <span class="dep-node-name">${node.name}</span>
    </span>
    <span class="dep-node-meta" style=${statusToneStyle(node.status?.tone)} title=${node.key}>
      <span class="dep-node-key">${node.key}</span>
      ${node.place === '' ? nothing : html`<span class="dep-node-place">${node.place}</span>`}
    </span>
    ${node.critical ? html`<span class="dep-node-mark" title=${m.dependenciesCriticalLegend}></span>` : nothing}
  </span>
</dpk-diagram-node>`;
