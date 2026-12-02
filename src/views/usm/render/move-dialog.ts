import { html, nothing, type TemplateResult } from 'lit';

import type { SelectController } from '../../../core/select/controller';
import type { UsmMessages } from '../messages';
import type { UsmMoveDialogView } from '../present';

export type MoveDialogHandlers = {
  readonly pick: (stepId: string) => void;
  readonly confirm: (stepId: string) => void;
  readonly cancel: () => void;
};

export const renderMoveDialog = (
  m: UsmMessages,
  vm: UsmMoveDialogView | null,
  select: SelectController,
  /** The step picked so far, or `null` before the reader has touched the list (then the first step shows). */
  pickedStepId: string | null,
  handlers: MoveDialogHandlers,
): TemplateResult | typeof nothing => {
  if (vm === null) return nothing;
  const firstStepId = vm.steps[0]?.id ?? null;
  const value = pickedStepId ?? firstStepId;
  return html`<div class="comment-pop move-dialog" id="move-dialog" popover="manual">
    <span class="dpk-label">${m.moveDialogLabel}</span>
    ${select.render({
      options: vm.steps.map((step) => ({ value: step.id, label: step.name })),
      value: value ?? '',
      onChange: handlers.pick,
      ariaLabel: m.moveDialogSelectLabel,
    })}
    <div class="pop-actions">
      <button
        class="dpk-btn dpk-btn--accent"
        type="button"
        @click=${() => {
          if (value) handlers.confirm(value);
          else handlers.cancel();
        }}
      >
        ${m.moveConfirm}
      </button>
      <button class="dpk-btn" type="button" @click=${handlers.cancel}>${m.moveCancel}</button>
    </div>
  </div>`;
};
