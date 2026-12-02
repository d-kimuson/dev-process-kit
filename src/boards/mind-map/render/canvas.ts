import { html, nothing, svg, type TemplateResult } from 'lit';

import type { MindMapActionsView, MindMapCanvasView, MindMapToggleView, MindMapTopicView } from '../present';

export type MindMapHandlers = {
  readonly edges: (content: unknown) => TemplateResult;
  readonly openTopic: (id: string) => void;
  readonly nodeDragStart: (event: PointerEvent, id: string) => void;
  readonly consumeDragClick: () => boolean;
  readonly toggleTopic: (id: string) => void;
  readonly startAdding: (parent: string) => void;
  readonly changeAdding: (parent: string, value: string) => void;
  readonly addKey: (event: KeyboardEvent, parent: string) => void;
};

export const renderCanvas = (view: MindMapCanvasView, handlers: MindMapHandlers): TemplateResult => html`
  ${handlers.edges(view.branches.map((branch) => renderBranch(branch)))}
  ${view.topics.map((topic) => renderTopic(topic, handlers))}
  ${view.actions === null ? nothing : renderActions(view.actions, handlers)}
`;

const renderBranch = (branch: {
  readonly id: string;
  readonly className: string;
  readonly d: string;
}): TemplateResult =>
  svg`
    <path class=${branch.className} data-branch=${branch.id} d=${branch.d}></path>
  `;

const renderTopic = (topic: MindMapTopicView, handlers: MindMapHandlers): TemplateResult => html`
  <button
    type="button"
    class=${topic.className}
    data-topic=${topic.id}
    data-grill-questions=${topic.grillQuestions ?? nothing}
    data-dpk-target=${topic.target}
    style="left:${topic.x}px; top:${topic.y}px; width:${topic.width}px; height:${topic.height}px"
    aria-pressed=${topic.selected ? 'true' : 'false'}
    title=${topic.titleText}
    @pointerdown=${(event: PointerEvent) => handlers.nodeDragStart(event, topic.id)}
    @click=${() => {
      if (!handlers.consumeDragClick()) handlers.openTopic(topic.id);
    }}
  >
    <span class="mind-label">${topic.label}</span>
  </button>
  ${topic.toggle === null ? nothing : renderToggle(topic.toggle, handlers)}
`;

const renderToggle = (toggle: MindMapToggleView, handlers: MindMapHandlers): TemplateResult => html`
  <button
    type="button"
    class=${toggle.className}
    data-toggle=${toggle.id}
    style="left:${toggle.x}px; top:${toggle.y}px"
    aria-expanded=${toggle.folded ? 'false' : 'true'}
    aria-label=${toggle.label}
    title=${toggle.label}
    @click=${(event: Event) => {
      event.stopPropagation();
      handlers.toggleTopic(toggle.id);
    }}
  >
    ${toggle.folded ? toggle.count : '−'}
  </button>
`;

const renderActions = (actions: MindMapActionsView, handlers: MindMapHandlers): TemplateResult => html`
  <div
    class="mind-actions"
    data-for=${actions.id}
    style="left:${actions.left}px; top:${actions.top}px"
    @click=${(event: Event) => event.stopPropagation()}
  >
    ${
      actions.add.kind === 'button'
        ? html`
            <button type="button" class="dpk-btn" data-action="add" @click=${() => handlers.startAdding(actions.id)}>
              ${actions.add.label}
            </button>
          `
        : html`
            <input
              class="dpk-input"
              aria-label="${actions.add.ariaLabel}"
              placeholder="${actions.add.placeholder}"
              .value=${actions.add.value}
              @input=${(event: Event) => {
                const input = event.currentTarget;
                if (input instanceof HTMLInputElement) handlers.changeAdding(actions.id, input.value);
              }}
              @keydown=${(event: KeyboardEvent) => handlers.addKey(event, actions.id)}
            />
            ${
              actions.add.failed
                ? html`<span class="mind-actions-error" role="alert">${actions.add.error}</span>`
                : nothing
            }
          `
    }
  </div>
`;
