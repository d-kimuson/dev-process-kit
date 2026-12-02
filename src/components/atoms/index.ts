import { documentTokens } from '../../core/theme';
import { ensurePaperFont } from './mock';
import { atomStyles } from './styles';

export { atomStyles } from './styles';
export { cardAtom } from './card';
export { chartAtom } from './chart';
export { controlAtom } from './controls';
export { ensurePaperFont, mockAtom } from './mock';

const ADOPTED = Symbol.for('dev-process-kit:atom-styles');

/** Atoms style author-owned light DOM, so they go on the document, not a shadow root. */
export const defineAtomStyles = (): void => {
  if (typeof document === 'undefined' || Reflect.get(document, ADOPTED) === true) return;
  Reflect.set(document, ADOPTED, true);
  ensurePaperFont();
  const sheets = [documentTokens, atomStyles].flatMap((style) => (style.styleSheet ? [style.styleSheet] : []));
  if (sheets.length === 2) {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, ...sheets];
    return;
  }
  const element = document.createElement('style');
  element.dataset['dpkAtoms'] = '';
  element.textContent = `${documentTokens.cssText}\n${atomStyles.cssText}`;
  document.head.append(element);
};
