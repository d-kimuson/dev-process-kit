import { defineAppElement } from '../app/index';
import { registerComponentElements } from '../components/index';
import { startEntry } from '../core/dom/version-loader';
import { definePageElement } from '../page/index';

export * from '../core/index';
export * from '../components/index';

startEntry({
  entry: 'components.js',
  url: import.meta.url,
  views: [],
  register: () => {
    registerComponentElements();
    defineAppElement();
    definePageElement();
  },
});
