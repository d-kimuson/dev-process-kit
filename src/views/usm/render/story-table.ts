import { html, type TemplateResult } from 'lit';

import type { ViewRenderContext } from '../../../core/shell/contracts';
import type { UsmMessages } from '../messages';
import type { UsmState } from '../model';

import { presentStoryTable, STORY_TABLE_ID } from '../story-table';

export const renderStoryTable = (
  m: UsmMessages,
  context: ViewRenderContext<UsmState>,
  open: (storyId: string) => void,
): TemplateResult => {
  const data = presentStoryTable(m, context.state);
  return html`
    <section class="story-table" data-testid="usm-table">
      <dpk-table
        id=${STORY_TABLE_ID}
        readonly
        .data=${data}
        @dpk-table-select=${(event: CustomEvent<{ readonly id: string }>) => open(event.detail.id)}
      ></dpk-table>
    </section>
  `;
};
