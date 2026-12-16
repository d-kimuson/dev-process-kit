import { html, nothing, type TemplateResult } from 'lit';
import { RotateCcw } from 'lucide';

import type { PrototypeMessages } from '../messages';

import { iconClose, lucide } from '../../../core/render/icons';
import { renderActionsToggle, type ActionsMenuView } from './actions-menu';
import { renderChangesToggle, type ChangesView } from './changes';
import { renderUiCommentToggle, type UiCommentView } from './ui-comment';

const iconResetData = lucide(RotateCcw);

export type DemoControls = {
  readonly onExit: () => void;
  readonly onResetData: () => void;
  readonly uiComment: UiCommentView;
  readonly actions: ActionsMenuView;
  readonly changes: ChangesView;
};

export const renderDemoControls = (m: PrototypeMessages, controls: DemoControls): TemplateResult => {
  return html`<div class="demo-controls">
    ${controls.actions.groups.length > 0 ? renderActionsToggle(m, controls.actions, 'demo') : nothing}
    <button class="demo-control demo-reset-data" type="button" title=${m.resetDataHint} @click=${controls.onResetData}>
      ${iconResetData()} ${m.resetData}
    </button>
    ${renderChangesToggle(m, controls.changes, 'demo')} ${renderUiCommentToggle(m, controls.uiComment, 'demo')}
    <button class="demo-control demo-exit" type="button" title=${m.exitDemo} @click=${controls.onExit}>
      ${iconClose()} ${m.exitDemo} <kbd>Esc</kbd>
    </button>
  </div>`;
};
