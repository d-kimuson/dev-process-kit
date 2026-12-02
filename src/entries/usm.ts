import { defineAppElement } from '../app/index';
import { defineCommentPanel } from '../components/comment-panel/index';
import { defineCommentThread } from '../components/comment-thread/index';
import { defineElementCommentOverlay } from '../components/element-comment/index';
import { defineInlineEdit } from '../components/inline-edit';
import { defineMatrix } from '../components/matrix/index';
import { defineTable } from '../components/table/index';
import { startEntry } from '../core/dom/version-loader';
import { definePageElement } from '../page/index';
import { defineUsmElement } from '../views/usm';

export * from '../core/index';
export { DpkCommentPanel } from '../components/comment-panel/index';
export type { CommentPanelCallbacks } from '../components/comment-panel/index';
export { DpkCommentThread } from '../components/comment-thread/index';
export type { CommentThreadItem } from '../components/comment-thread/index';
export { DpkInlineEdit } from '../components/inline-edit';
export { DpkMatrix } from '../components/matrix/index';
export { DpkTable } from '../components/table/index';
export * as usm from '../views/usm';

startEntry({
  entry: 'views/usm.js',
  url: import.meta.url,
  views: ['usm'],
  register: () => {
    defineCommentPanel();
    defineElementCommentOverlay();
    defineCommentThread();
    defineInlineEdit();
    defineMatrix();
    defineTable();
    defineUsmElement();
    defineAppElement();
    definePageElement();
  },
});
