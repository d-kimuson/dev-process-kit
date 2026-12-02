import { html, svg, nothing, type TemplateResult } from 'lit';

import type {
  SequenceCanvasView,
  SequenceFrameHeaderView,
  SequenceLabelView,
  SequenceMessageEdgeView,
  SequenceParticipantView,
  SequenceRailView,
} from '../present';

import { END_MARKERS, edgeEnds } from '../../../components/diagram/edge';
import { iconChevronDown, iconChevronRight } from '../../../core/render/icons';
import { PARTICIPANT_PITCH } from '../model';

export type SequenceHandlers = {
  readonly openParticipant: (id: string) => void;
  readonly openMessage: (id: string) => void;
  readonly toggleFragment: (id: string) => void;
};

export const renderRail = (view: SequenceRailView, handlers: SequenceHandlers): TemplateResult => html`
  <div
    class="sequence-rail"
    role="group"
    aria-label=${view.participantsLabel}
    style="--sequence-pitch:${PARTICIPANT_PITCH}px"
  >
    <div class="sequence-rail-world">
      ${view.participants.map((participant) => renderParticipant(participant, handlers))}
    </div>
  </div>
`;

const renderParticipant = (participant: SequenceParticipantView, handlers: SequenceHandlers): TemplateResult => html`
  <button
    type="button"
    class=${participant.className}
    data-participant=${participant.id}
    data-grill-questions=${participant.grillQuestions ?? nothing}
    data-dpk-target=${participant.target}
    style="--sequence-center:${participant.center}px; ${participant.hue}"
    aria-pressed=${participant.selected ? 'true' : 'false'}
    title=${participant.titleText}
    @click=${() => handlers.openParticipant(participant.id)}
  >
    <span class="sequence-symbol" aria-hidden="true">${participant.symbol}</span>
    <span class="sequence-names">
      <span class="sequence-name">${participant.name}</span>
      ${participant.role === null ? nothing : html`<span class="sequence-role">${participant.role}</span>`}
    </span>
  </button>
`;

export const renderCanvas = (view: SequenceCanvasView | null, handlers: SequenceHandlers): TemplateResult =>
  view === null ? html`` : canvas(view, handlers);

const canvas = (view: SequenceCanvasView, handlers: SequenceHandlers): TemplateResult => html`
  ${renderEdges(view, handlers)}
  ${view.frames.map(
    (frame) => html`<div
      class="sequence-frame"
      style="left:${frame.x}px; top:${frame.y}px; width:${frame.width}px; height:${frame.height}px"
    ></div>`,
  )}
  ${view.headers.map((header) => renderFrameHeader(header, handlers))}
  ${view.branches.map(
    (branch) => html`<span
      class="sequence-branch"
      style="left:${branch.x}px; top:${branch.y}px; max-width:${branch.width}px"
      title=${branch.label}
      >[${branch.label}]</span
    >`,
  )}
  ${view.folds.map(
    (fold) => html`<span
      class="sequence-fold"
      style="left:${fold.x}px; top:${fold.y}px; max-width:${fold.width}px"
      title=${fold.labels}
      >${fold.labels}</span
    >`,
  )}
  ${view.labels.map((label) => renderLabel(label, handlers))}
`;

const renderEdges = (view: SequenceCanvasView, handlers: SequenceHandlers): TemplateResult => html`<svg
  class="diagram-edges"
  width=${view.width}
  height=${view.height}
>
  ${view.lifelines.map(
    (lifeline) => svg`<path class="sequence-lifeline" d=${`M${lifeline.x} 0 V${view.height}`}></path>`,
  )}
  ${view.dividers.map(
    (divider) => svg`<path class="sequence-divider" d=${`M${divider.x} ${divider.y} h${divider.width}`}></path>`,
  )}
  ${view.messages.map((message) => renderMessageEdge(message, handlers))}
</svg>`;

const renderMessageEdge = (message: SequenceMessageEdgeView, handlers: SequenceHandlers): TemplateResult => {
  const select = () => handlers.openMessage(message.id);
  return svg`
    <g class=${message.className} data-message=${message.id} style=${message.cssText}>
      <title>${message.title}</title>
      <path class="d-edge-hit" d=${message.d} role="button" tabindex="0"
        aria-label=${message.ariaLabel}
        @click=${select}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          select();
        }}></path>
      <path class="sequence-message is-${message.style}" d=${message.d}></path>
      <path class="d-edge-flow" d=${message.d}></path>
      ${edgeEnds([{ side: 'end', marker: END_MARKERS[message.marker], frame: message.endFrame }])}
    </g>
  `;
};

const renderFrameHeader = (header: SequenceFrameHeaderView, handlers: SequenceHandlers): TemplateResult => html`
  <button
    type="button"
    class="sequence-frame-header"
    data-fragment=${header.id}
    style="left:${header.x}px; top:${header.y}px; width:${header.width}px"
    aria-expanded=${header.collapsed ? 'false' : 'true'}
    aria-label=${header.ariaLabel}
    @click=${() => handlers.toggleFragment(header.id)}
  >
    <span class="sequence-frame-chevron">${header.collapsed ? iconChevronRight() : iconChevronDown()}</span>
    <span class="sequence-operator">${header.operator}</span>
    <span class="sequence-text">${header.title}</span>
    ${header.count === null ? nothing : html`<span class="sequence-frame-count">${header.count}</span>`}
  </button>
`;

const renderLabel = (label: SequenceLabelView, handlers: SequenceHandlers): TemplateResult => html`
  <button
    type="button"
    class=${label.className}
    data-message-label=${label.id}
    data-grill-questions=${label.grillQuestions ?? nothing}
    data-dpk-target=${label.target}
    data-dpk-check="off"
    style="left:${label.left}px; top:${label.top}px; width:${label.width}px; ${label.cssText}"
    title=${label.title}
    @click=${() => handlers.openMessage(label.id)}
  >
    <span class="sequence-number">${label.number}</span>
    <span class="sequence-text">${label.text}</span>
  </button>
`;
