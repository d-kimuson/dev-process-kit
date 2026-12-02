/**
 * The kanban's members, as the page's settings show them, in an element with
 * its own shadow root: the settings are drawn in the side panel's shadow
 * root, where the board's CSS does not reach.
 *
 * Internal to the kanban board: registered by the `boards` entry, not
 * exported from `components.js`.
 */
import { css, LitElement, nothing, type CSSResultGroup, type PropertyDeclarations, type TemplateResult } from 'lit';

import type { MemberRow } from '../../../core/members';

import { controlAtom } from '../../../components/atoms/render/controls';
import {
  memberSettingsStyles,
  renderMemberSettings,
  type MemberSettingsActions,
  type MemberSettingsMessages,
} from '../../../components/members/render/settings';
import { controls, tokens } from '../../../core/theme-styles';

const sectionStyles = css`
  :host {
    display: block;
  }
`;

export class DpkInternalKanbanSettingsSection extends LitElement {
  static override styles: CSSResultGroup = [tokens, controls, controlAtom, memberSettingsStyles, sectionStyles];

  static override properties: PropertyDeclarations = {
    rows: { attribute: false },
    messages: { attribute: false },
    actions: { attribute: false },
  };

  declare rows: readonly MemberRow[];
  declare messages: MemberSettingsMessages | null;
  declare actions: MemberSettingsActions | null;

  constructor() {
    super();
    this.rows = [];
    this.messages = null;
    this.actions = null;
  }

  protected override render(): TemplateResult | typeof nothing {
    const { messages, actions } = this;
    if (messages === null || actions === null) return nothing;
    return renderMemberSettings({ testId: 'kanban-members', rows: this.rows, messages, actions });
  }
}

export const defineKanbanSettingsSection = (): void => {
  if (!customElements.get('dpk-internal-kanban-settings-section'))
    customElements.define('dpk-internal-kanban-settings-section', DpkInternalKanbanSettingsSection);
};
