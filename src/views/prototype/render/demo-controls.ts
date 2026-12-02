import { html, nothing, type TemplateResult } from 'lit';

import type { PrototypeMessages } from '../messages';

import { iconClose } from '../../../core/render/icons';
import { renderActionsToggle, type ActionsMenuView } from './actions-menu';
import { renderUiCommentToggle, type UiCommentView } from './ui-comment';

export type DemoControls = {
  readonly onExit: () => void;
  readonly uiComment: UiCommentView;
  readonly actions: ActionsMenuView;
};

export const renderDemoControls = (m: PrototypeMessages, controls: DemoControls): TemplateResult => {
  return html`<div class="demo-controls">
    ${controls.actions.groups.length > 0 ? renderActionsToggle(m, controls.actions, 'demo') : nothing}
    ${renderUiCommentToggle(m, controls.uiComment, 'demo')}
    <button class="demo-control demo-exit" type="button" title=${m.exitDemo} @click=${controls.onExit}>
      ${iconClose()} ${m.exitDemo} <kbd>Esc</kbd>
    </button>
  </div>`;
};
