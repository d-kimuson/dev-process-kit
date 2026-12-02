/**
 * A page can load several entries, so a later call merges into the earlier ones rather than
 * replacing them: `views` accumulate, and `entryUrl` keeps naming an entry that has views.
 */
export type Announcement = {
  readonly version: string;
  readonly views: readonly string[];
  readonly versionParam: string;
  readonly entryUrl: string;
};

export const announce = (version: string, views: readonly string[], versionParam: string, entryUrl: string): void => {
  if (typeof window === 'undefined') return;
  const previous: unknown = Reflect.get(window, 'devProcessKit');
  const merged: Announcement =
    isAnnouncement(previous) && previous.views.length > 0 && views.length === 0
      ? { version, views: previous.views, versionParam, entryUrl: previous.entryUrl }
      : {
          version,
          views: isAnnouncement(previous) ? [...new Set([...previous.views, ...views])] : views,
          versionParam,
          entryUrl,
        };
  Object.assign(window, { devProcessKit: merged });
};

const isAnnouncement = (value: unknown): value is Announcement =>
  typeof value === 'object' &&
  value !== null &&
  typeof Reflect.get(value, 'entryUrl') === 'string' &&
  Array.isArray(Reflect.get(value, 'views'));

/** The URL of the entry that is running the page, for importing one of its siblings; `null` before `announce` ran. */
export const announcedEntryUrl = (): string | null => {
  if (typeof window === 'undefined') return null;
  const value: unknown = Reflect.get(window, 'devProcessKit');
  return isAnnouncement(value) ? value.entryUrl : null;
};
