import { defineAppElement } from '../app/index';
/**
 * `views/task-board.js` — the task board template on its own.
 *
 * The board is data only and needs no diagram elements. The entry carries the
 * core API, the components the template renders (the review rail and inline
 * editing) and nothing else; `index.js` carries every template.
 *
 * `ENTRIES` in `vite.config.ts` is what publishes this file as
 * `views/task-board.js`.
 */
import { defineCommentPanel } from '../components/comment-panel/index';
import { defineElementCommentOverlay } from '../components/element-comment/index';
import { defineInlineEdit } from '../components/inline-edit';
import { startEntry } from '../core/version-loader';
import { definePageElement } from '../page/index';
import { defineTaskBoardElement } from '../views/task-board';

export * from '../core/index';
export { DpkCommentPanel } from '../components/comment-panel/index';
export type { CommentPanelCallbacks } from '../components/comment-panel/index';
export { DpkInlineEdit } from '../components/inline-edit';
export * as taskBoard from '../views/task-board';

startEntry({
  entry: 'views/task-board.js',
  url: import.meta.url,
  views: ['task-board'],
  register: () => {
    defineCommentPanel();
    defineElementCommentOverlay();
    defineInlineEdit();
    defineTaskBoardElement();
    defineAppElement();
    definePageElement();
  },
});
