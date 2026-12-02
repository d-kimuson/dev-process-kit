import { defineAppElement } from '../app/index';
import { registerBoardElements } from '../boards/index';
import { registerComponentElements } from '../components/index';
import { startEntry } from '../core/version-loader';
import { definePageElement } from '../page/index';

export * from '../core/index';
export * from '../boards/index';

startEntry({
  entry: 'boards.js',
  url: import.meta.url,
  views: [],
  register: () => {
    registerComponentElements();
    registerBoardElements();
    defineAppElement();
    definePageElement();
  },
});
