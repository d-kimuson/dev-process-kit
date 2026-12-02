import type { ContextMenuGroup } from '../../core/context-menu/types';
import type { UsmMessages } from './messages';
import type { UserStory, UsmState } from './model';

import { copyText } from '../../lib/dom/clipboard';
import { storyIdTitle, storyInfoMarkdown } from './story-copy';
import { storyKey } from './story-key';

/**
 * A story's own right-click items: its key (`STORY-6`), its key and title, or
 * the whole card as Markdown — how people pass a story on to someone else,
 * rather than the page's URL.
 *
 * Shared by the card on the map and by a row of the list tab, so both offer the
 * same three items. The comment item is not here: it comes from whichever
 * element the click landed in, and reads the same in both places.
 */
export const storyMenuGroup = (m: UsmMessages, map: UsmState, story: UserStory): ContextMenuGroup => {
  return {
    id: 'usm-story-card',
    entries: [
      { kind: 'item', id: 'copy-story-id', label: m.copyId, run: () => void copyText(storyKey(story)) },
      { kind: 'item', id: 'copy-story-id-title', label: m.copyIdTitle, run: () => void copyText(storyIdTitle(story)) },
      {
        kind: 'item',
        id: 'copy-story-info',
        label: m.copyStoryInfo,
        run: () => void copyText(storyInfoMarkdown(m, map, story)),
      },
    ],
  };
};
