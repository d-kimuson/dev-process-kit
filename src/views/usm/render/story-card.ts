import { html, nothing, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';

import type { ViewRenderContext } from '../../../core/shell/contracts';
import type { DragSourceHandlers } from '../../../lib/dom/drag';

import { grillMark } from '../../../core/grill';
import { targetRef } from '../../../core/target';
import { dependencyOf } from '../dependencies';
import { assigneeOf, findEstimate, hasFeature, labelsOfStory, type UserStory, type UsmState } from '../model';
import { statusViewOf, statusViews } from '../status-view';
import { statusToneStyle } from './tone';

export type StoryCardProps = {
  readonly context: ViewRenderContext<UsmState>;
  readonly story: UserStory;
  /** The story's step, shown where the column does not already say it; `''` hides it. */
  readonly stepName: string;
  /** What the map highlights (the critical path), or `null` while it highlights nothing. */
  readonly highlighted: ReadonlySet<string> | null;
  /** How the story relates to the open one, when its host says so (the map does). */
  readonly relation: string | null;
  readonly dragging: boolean;
  readonly source: DragSourceHandlers;
  readonly select: () => void;
};

/**
 * One story card, as the map and the assignee board both draw it: the same
 * face, the same click, the same keys, and the same drag it takes part in.
 * Every value comes from the state, so a card means the story wherever it is
 * shown and only the column around it differs.
 */
export const renderStoryCard = (props: StoryCardProps): TemplateResult => {
  const { context, story, stepName, highlighted, relation, dragging, source, select } = props;
  const views = statusViews(context.state);
  const dependency = dependencyOf(context.state, story.id);
  const selected = context.navigation['story'] === story.id;
  return html`<dpk-internal-usm-story-card
    data-story=${story.id}
    data-status=${story.statusId ?? ''}
    data-relation=${relation ?? nothing}
    data-highlight=${cardHighlightOf(highlighted, story.id) ?? nothing}
    data-dpk-target=${targetRef({ type: 'story', id: story.id })}
    data-grill-questions=${ifDefined(grillMark(story.questions))}
    draggable="true"
    tabindex="0"
    role="button"
    aria-haspopup="dialog"
    aria-label=${story.name}
    style=${statusToneStyle(statusViewOf(views, story)?.tone)}
    .story=${story}
    .map=${context.state}
    .stepName=${stepName}
    .statuses=${views}
    .labels=${labelsOfStory(context.state, story)}
    .reviewCount=${context.commentCount({ type: 'story', id: story.id })}
    .estimate=${hasFeature(context.state, 'estimates') ? (findEstimate(context.state, story.estimateId) ?? null) : null}
    .assignee=${hasFeature(context.state, 'assignees') ? (assigneeOf(context.state, story) ?? null) : null}
    .blocks=${dependency.dependents.length}
    .waits=${dependency.openBlockers}
    @click=${select}
    @keydown=${(event: KeyboardEvent) => {
      // Only the card's own keys: a link inside it keeps Enter for itself.
      if (event.composedPath()[0] !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      select();
    }}
    ?focused=${selected}
    ?dragging=${dragging}
    @dragstart=${source.dragstart}
    @dragend=${source.dragend}
  ></dpk-internal-usm-story-card>`;
};

/** How a card stands in the map's highlight: on it, dimmed beside it, or (with none) neither. */
export const cardHighlightOf = (
  highlighted: ReadonlySet<string> | null,
  storyId: string,
): 'on' | 'dimmed' | undefined => {
  if (highlighted === null) return undefined;
  return highlighted.has(storyId) ? 'on' : 'dimmed';
};

/** How a card relates to the open story: one it waits on, or one waiting on it. */
export const relationTo = (
  state: UsmState,
  openId: string | undefined,
  story: UserStory,
): 'blocker' | 'dependent' | undefined => {
  if (openId === undefined || openId === story.id) return undefined;
  if (story.blockedBy?.includes(openId)) return 'dependent';
  return state.stories.find((candidate) => candidate.id === openId)?.blockedBy?.includes(story.id)
    ? 'blocker'
    : undefined;
};

/** The card under the pointer; events from inside its shadow root retarget to the host. */
export const hoveredCard = (event: DragEvent): { id: string | null; element: Element } | null => {
  const card = event.target instanceof Element ? event.target.closest('dpk-internal-usm-story-card') : null;
  return card ? { id: card.getAttribute('data-story'), element: card } : null;
};
