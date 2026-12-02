import { html, type TemplateResult } from 'lit';

import type { ErDetailActions, ErDetailView } from '../components/detail';
import type { ErDiagramMessages } from '../messages';

export const renderDetail = (
  view: ErDetailView,
  m: ErDiagramMessages,
  actions: ErDetailActions,
): TemplateResult => html`<dpk-internal-er-diagram-detail
  .view=${view}
  .messages=${m}
  .actions=${actions}
></dpk-internal-er-diagram-detail>`;
