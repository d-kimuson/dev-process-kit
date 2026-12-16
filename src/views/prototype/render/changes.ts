import { html, nothing, type TemplateResult } from 'lit';
import { Diff } from 'lucide';

import type { PrototypeMessages } from '../messages';

import { lucide } from '../../../core/render/icons';

const iconChanges = lucide(Diff);

/** `null` while no screen says what this revision changed. */
export type ChangesView = {
  readonly on: boolean;
  readonly toggle: () => void;
} | null;

export const renderChangesToggle = (
  m: PrototypeMessages,
  view: ChangesView,
  variant: 'bar' | 'demo' = 'bar',
): TemplateResult | typeof nothing => {
  if (view === null) return nothing;
  const look = variant === 'demo' ? 'demo-control' : view.on ? 'dpk-btn dpk-btn--accent' : 'dpk-btn';
  return html`<button
    class=${`${look} changes-toggle`}
    type="button"
    aria-pressed=${view.on ? 'true' : 'false'}
    title=${m.showChangesHint}
    @click=${view.toggle}
  >
    ${iconChanges()} ${m.showChanges}
  </button>`;
};
