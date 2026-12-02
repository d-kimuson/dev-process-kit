import { defineAppElement } from '../app/index';
import { defineCommentPanel } from '../components/comment-panel/index';
import { defineElementCommentOverlay } from '../components/element-comment/index';
import { defineInlineEdit } from '../components/inline-edit';
import { startEntry } from '../core/dom/version-loader';
import { definePageElement } from '../page/index';
import { defineDelegationPokerElement } from '../views/delegation-poker';

export * from '../core/index';
export { DpkCommentPanel } from '../components/comment-panel/index';
export type { CommentPanelCallbacks } from '../components/comment-panel/index';
export { DpkInlineEdit } from '../components/inline-edit';
export * as delegationPoker from '../views/delegation-poker';

startEntry({
  entry: 'views/delegation-poker.js',
  url: import.meta.url,
  views: ['delegation-poker'],
  register: () => {
    defineCommentPanel();
    defineElementCommentOverlay();
    defineInlineEdit();
    defineDelegationPokerElement();
    defineAppElement();
    definePageElement();
  },
});
