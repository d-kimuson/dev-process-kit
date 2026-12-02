import { elementWords } from '../../../lib/dom/locator';

/**
 * What a comment keeps about the element its reader picked, so the review card
 * and the brief name it: the words it reads as, and its tag for what the words
 * cannot say (an image whose words are its alt, a cell that repeats a value, a
 * heading over the paragraph under it).
 */
export type PickedElement = {
  /** What the element said, shortened the same way the composer's label is; absent when it said nothing. */
  readonly quote?: string;
  /** Its tag: `p`, `button`, `img`, `td` … */
  readonly tag: string;
};

export const pickedElement = (element: Element): PickedElement => {
  const quote = elementWords(element);
  return { tag: element.tagName.toLowerCase(), ...(quote === undefined ? {} : { quote }) };
};
