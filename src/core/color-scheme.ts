/**
 * Which palette a template renders with.
 *
 * Three sources decide it, strongest first: the reader's own choice from the
 * menu toggle (persisted per browser), the author's `theme` attribute, and the
 * environment (the page's `<html data-theme>`, then the OS preference).
 */
export type ColorScheme = 'light' | 'dark';

export type ColorSchemeSources = {
  /** The reader's toggle, or `null` when they have not overridden the default. */
  readonly preference: ColorScheme | null;
  readonly authored: ColorScheme | null;
  readonly environment: ColorScheme;
};

export const parseColorScheme = (value: unknown): ColorScheme | null =>
  value === 'light' || value === 'dark' ? value : null;

const defaultScheme = (sources: ColorSchemeSources): ColorScheme => sources.authored ?? sources.environment;

export const resolveColorScheme = (sources: ColorSchemeSources): ColorScheme =>
  sources.preference ?? defaultScheme(sources);

/** Landing on the default stores nothing, so a reader who toggles twice follows the environment again. */
export const toggledPreference = (sources: ColorSchemeSources): ColorScheme | null => {
  const next: ColorScheme = resolveColorScheme(sources) === 'dark' ? 'light' : 'dark';
  return pickedPreference(sources, next);
};

/** Picking the default stores nothing. */
export const pickedPreference = (sources: ColorSchemeSources, scheme: ColorScheme): ColorScheme | null =>
  scheme === defaultScheme(sources) ? null : scheme;
