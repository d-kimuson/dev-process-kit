import { defineAppElement } from '../app/index';
import { defineCommentPanel } from '../components/comment-panel/index';
import { defineElementCommentOverlay } from '../components/element-comment/index';
import { defineInlineEdit } from '../components/inline-edit';
import { startEntry } from '../core/dom/version-loader';
import { definePageElement } from '../page/index';
import { defineSlidesElement } from '../views/slides';

export * from '../core/index';
export { DpkCommentPanel } from '../components/comment-panel/index';
export type { CommentPanelCallbacks } from '../components/comment-panel/index';
export { DpkInlineEdit } from '../components/inline-edit';
export * as slides from '../views/slides';

startEntry({
  entry: 'views/slides.js',
  url: import.meta.url,
  views: ['slides'],
  register: () => {
    defineCommentPanel();
    defineElementCommentOverlay();
    defineInlineEdit();
    defineSlidesElement();
    defineAppElement();
    definePageElement();
  },
});
