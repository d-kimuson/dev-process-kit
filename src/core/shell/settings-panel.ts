/**
 * The section is drawn in the panel's shadow root, where the chrome's styles do
 * not reach, so `<dpk-internal-layout-settings>` carries its own.
 */
import { html, type TemplateResult } from 'lit';

import type { ColorScheme } from '../color-scheme';
import type { Locale } from '../i18n';
import type { CoreMessages } from '../messages';
import type { TextSubmitKey } from '../text-submit';
import type { ActionInput, ViewSettings } from '../types';

import { iconSettings } from '../icons';

/**
 * Present only when the template has switches, and then the one the settings
 * open on.
 */
export const SETTINGS_DISPLAY_SECTION = 'display';
export const SETTINGS_APPEARANCE_SECTION = 'appearance';

export type SettingsSwitches = {
  readonly settings: ViewSettings;
  readonly flip: (input: ActionInput) => void;
};

export type SettingsAppearance = {
  readonly pickLocale: (locale: Locale) => void;
  readonly scheme: ColorScheme;
  readonly pickScheme: (scheme: ColorScheme) => void;
  readonly textSubmit: TextSubmitKey;
  readonly textSubmitKeys: readonly TextSubmitKey[];
  /** The key as the reader's keyboard names it, not as stored. */
  readonly textSubmitLabel: (key: TextSubmitKey) => string;
  readonly pickTextSubmit: (key: TextSubmitKey) => void;
};

export type SettingsTriggerIntents = {
  readonly open: boolean;
  readonly toggle: () => void;
};

/** Its `aria-expanded` follows the panel's settings section, wherever the gear is drawn. */
export const renderSettingsTrigger = (m: CoreMessages, on: SettingsTriggerIntents): TemplateResult =>
  html`<button
    class="dpk-chrome-action dpk-settings-trigger"
    type="button"
    aria-expanded=${on.open ? 'true' : 'false'}
    aria-label=${m.settings}
    data-tooltip=${m.settings}
    @click=${on.toggle}
  >
    ${iconSettings()}
  </button>`;
