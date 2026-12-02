import { defineAppElement } from '../app/index';
import { defineCommentPanel } from '../components/comment-panel/index';
import { defineElementCommentOverlay } from '../components/element-comment/index';
import { defineInlineEdit } from '../components/inline-edit';
import { startEntry } from '../core/dom/version-loader';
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
