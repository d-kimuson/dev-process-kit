import { html, type TemplateResult } from 'lit';

import type { MatrixDetailActions } from '../components/detail';
import type { MatrixMessages } from '../messages';
import type { MatrixDetailView } from '../present';

export const renderMatrixDetail = (props: {
  readonly detail: MatrixDetailView;
  readonly messages: MatrixMessages;
  readonly actions: MatrixDetailActions;
}): TemplateResult =>
  html`<dpk-internal-matrix-detail
    .detail=${props.detail}
    .messages=${props.messages}
    .actions=${props.actions}
  ></dpk-internal-matrix-detail>`;
