import { html, type TemplateResult } from 'lit';

import type { Locale } from '../../../core/i18n';
import type { SettingsSection, ViewRenderContext } from '../../../core/shell/contracts';
import type { UsmSettingsSectionKind } from '../components/settings-section';
import type { UsmState } from '../model';

export const renderSettingsSection = (
  id: string,
  label: string,
  kind: UsmSettingsSectionKind,
  locale: Locale,
): SettingsSection<UsmState> => ({
  id,
  label,
  render: (context: ViewRenderContext<UsmState>): TemplateResult =>
    html`<dpk-internal-usm-settings-section
      .kind=${kind}
      .locale=${locale}
      .context=${context}
    ></dpk-internal-usm-settings-section>`,
});
