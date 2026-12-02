import { html } from 'lit';

import type { Locale } from '../../../core/i18n';
import type { SettingsSection, ViewRenderContext } from '../../../core/shell/contracts';
import type { UsmSettingsIntents } from '../intents';
import type { UsmState } from '../model';
import type { UsmSettingsSectionKind, UsmSettingsView } from '../present';

export type UsmSettingsSectionSurface = {
  readonly view: UsmSettingsView;
  readonly intents: UsmSettingsIntents;
};

/** The section draws what the host derives for it, so it holds no state about the map. */
export const renderSettingsSection = (
  id: string,
  label: string,
  locale: Locale,
  surfaceOf: (context: ViewRenderContext<UsmState>) => UsmSettingsSectionSurface,
): SettingsSection<UsmState> => ({
  id,
  label,
  render: (context: ViewRenderContext<UsmState>) => {
    const surface = surfaceOf(context);
    return html`<dpk-internal-usm-settings-section
      .view=${surface.view}
      .intents=${surface.intents}
      .locale=${locale}
    ></dpk-internal-usm-settings-section>`;
  },
});

export type { UsmSettingsSectionKind };
