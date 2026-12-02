import { defineAppElement } from '../app/index';
import { defineCommentPanel } from '../components/comment-panel/index';
import { defineElementCommentOverlay } from '../components/element-comment/index';
import { defineInlineEdit } from '../components/inline-edit';
import { startEntry } from '../core/dom/version-loader';
import { definePageElement } from '../page/index';
import { definePlainRootElement } from '../plain/index';
import { definePlainElement } from '../views/plain';

export * from '../core/index';
export { DpkCommentPanel } from '../components/comment-panel/index';
export type { CommentPanelCallbacks } from '../components/comment-panel/index';
export { DpkInlineEdit } from '../components/inline-edit';
export * as plain from '../views/plain';

startEntry({
  entry: 'views/plain.js',
  url: import.meta.url,
  views: ['plain'],
  register: () => {
    defineCommentPanel();
    defineElementCommentOverlay();
    defineInlineEdit();
    definePlainElement();
    definePlainRootElement();
    defineAppElement();
    definePageElement();
  },
});
