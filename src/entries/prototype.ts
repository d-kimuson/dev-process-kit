import { defineAppElement } from '../app/index';
import { defineCommentPanel } from '../components/comment-panel/index';
import { defineElementCommentOverlay } from '../components/element-comment/index';
import { defineInlineEdit } from '../components/inline-edit';
import { startEntry } from '../core/dom/version-loader';
import { definePageElement } from '../page/index';
import { definePrototypeElement } from '../views/prototype';

export * from '../core/index';
export { DpkCommentPanel } from '../components/comment-panel/index';
export type { CommentPanelCallbacks } from '../components/comment-panel/index';
export { DpkInlineEdit } from '../components/inline-edit';
export * as prototype from '../views/prototype';

startEntry({
  entry: 'views/prototype.js',
  url: import.meta.url,
  views: ['prototype'],
  register: () => {
    defineCommentPanel();
    defineElementCommentOverlay();
    defineInlineEdit();
    definePrototypeElement();
    defineAppElement();
    definePageElement();
  },
});
