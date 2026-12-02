import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';

import type { DragSourceHandlers } from '../../../lib/dom/drag';
import type { UsmCardView } from '../present';

import { grillMark } from '../../../core/grill';
import { targetRef } from '../../../core/target';
import { statusViewOf } from '../status-view';
import { statusToneStyle } from './tone';

export type StoryCardProps = {
  readonly card: UsmCardView;
  readonly dragging: boolean;
  readonly source: DragSourceHandlers;
  readonly select: () => void;
  readonly copyStory: () => void;
};

/**
 * One story card, as the map and the assignee board both draw it: the same
 * face, the same click, the same keys, and the same drag it takes part in.
 * Every value comes from the card's view model, so a card means the story
 * wherever it is shown and only the column around it differs.
 */
export const renderStoryCard = (props: StoryCardProps): TemplateResult => {
  const { card, dragging, source, select, copyStory } = props;
  const story = card.story;
  return html`<dpk-internal-usm-story-card
    data-story=${story.id}
    data-status=${story.statusId ?? ''}
    data-relation=${card.relation ?? nothing}
    data-highlight=${card.highlight ?? nothing}
    data-dpk-target=${targetRef({ type: 'story', id: story.id })}
    data-grill-questions=${ifDefined(grillMark(story.questions))}
    draggable="true"
    tabindex="0"
    role="button"
    aria-haspopup="dialog"
    aria-label=${story.name}
    style=${statusToneStyle(statusViewOf(card.statuses, story)?.tone)}
    .story=${story}
    .stepName=${card.stepName}
    .statuses=${card.statuses}
    .labels=${card.labels}
    .reviewCount=${card.reviewCount}
    .estimate=${card.estimate}
    .assignee=${card.assignee}
    .blocks=${card.blocks}
    .waits=${card.waits}
    .copyStory=${copyStory}
    @click=${select}
    @keydown=${(event: KeyboardEvent) => {
      // Only the card's own keys: a link inside it keeps Enter for itself.
      if (event.composedPath()[0] !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      select();
    }}
    ?focused=${card.focused}
    ?dragging=${dragging}
    @dragstart=${source.dragstart}
    @dragend=${source.dragend}
  ></dpk-internal-usm-story-card>`;
};

/** The card under the pointer; events from inside its shadow root retarget to the host. */
export const hoveredCard = (event: DragEvent): { id: string | null; element: Element } | null => {
  const card = event.target instanceof Element ? event.target.closest('dpk-internal-usm-story-card') : null;
  return card ? { id: card.getAttribute('data-story'), element: card } : null;
};
