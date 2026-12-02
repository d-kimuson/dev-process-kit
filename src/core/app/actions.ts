/**
 * Adding or removing a page is a change of the draft like any other, so the
 * agent sees it and the reviewer can take it back.
 */
import * as v from 'valibot';

import type { DraftAction } from '../types';

import { PAGE_NAME_PATTERN, isAppWide, splitPage } from '../page/page-target';
import { defineAction, parseViewAction, type ActionSpecs } from '../schema';

const pageNameSchema = v.pipe(v.string(), v.regex(PAGE_NAME_PATTERN));

export const appActions = {
  ADD_PAGE: defineAction(
    'ADD_PAGE',
    'app',
    v.object({
      page: pageNameSchema,
      kind: v.picklist(['view', 'board']),
      content: v.pipe(v.string(), v.minLength(1)),
      label: v.pipe(v.string(), v.minLength(1)),
    }),
    { mode: 'append' },
  ),
  /** Takes every change and comment on that page with it. */
  REMOVE_PAGE: defineAction('REMOVE_PAGE', 'app', v.object({ page: pageNameSchema }), { mode: 'append' }),
  RENAME_PAGE: defineAction(
    'RENAME_PAGE',
    'app',
    v.object({ page: pageNameSchema, label: v.pipe(v.string(), v.trim(), v.minLength(1)) }),
    {
      mode: 'patch',
      // Every app-wide action shares one target, so the default dedupe key
      // (type + target) would wrongly coalesce renames of different pages;
      // key on the page itself instead.
      dedupeKey: (action) => {
        const parsed = v.safeParse(v.object({ page: pageNameSchema }), action.payload);
        return parsed.success ? `RENAME_PAGE|${parsed.output.page}` : null;
      },
    },
  ),
} satisfies ActionSpecs;

export type AppActionType = keyof typeof appActions;

/**
 * Every app-wide action shares one target, so only the payload says which page
 * it belongs to.
 */
export const pageOfAppAction = (action: DraftAction): string | null => {
  const parsed = parseViewAction(appActions, action);
  return parsed === null ? null : parsed.payload.page;
};

/**
 * The one rule "take the page back" uses, so an app action added later is not
 * silently left behind.
 */
export const belongsToPage = (action: DraftAction, page: string): boolean =>
  isAppWide(action.target) ? pageOfAppAction(action) === page : splitPage(action.target)?.page === page;
