import { css } from 'lit';

const ADOPTED = Symbol.for('dev-process-kit:reading-styles');

/**
 * Heading sizes for the page's own text in a view's `slot="main"`.
 *
 * Those headings are author-owned light DOM that a shadow root cannot reach
 * past the slotted element, so the rules belong to the document. Every
 * selector sits in `:where()`, so any rule the page writes for its headings
 * wins over these.
 */
export const readingStyles = css`
  :where([slot='main']) :where(h1, h2, h3, h4) {
    font-weight: 700;
    line-height: 1.35;
  }

  :where([slot='main']) :where(h1) {
    font-size: var(--dpk-text-3xl, 30px);
  }

  :where([slot='main']) :where(h2) {
    font-size: var(--dpk-text-2xl, 24px);
  }

  :where([slot='main']) :where(h3) {
    font-size: var(--dpk-text-xl, 20px);
  }

  :where([slot='main']) :where(h4) {
    font-size: var(--dpk-text-lg, 18px);
  }
`;

/** Applies `readingStyles` to the document, once. */
export const defineReadingStyles = (): void => {
  if (typeof document === 'undefined' || Reflect.get(document, ADOPTED) === true) return;
  Reflect.set(document, ADOPTED, true);
  if (readingStyles.styleSheet) {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, readingStyles.styleSheet];
    return;
  }
  const element = document.createElement('style');
  element.dataset['dpkReading'] = '';
  element.textContent = readingStyles.cssText;
  document.head.append(element);
};
