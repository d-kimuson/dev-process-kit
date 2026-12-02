import type { CoreMessages } from '../messages';
import type { ActionTarget } from '../types';

import { elementWords } from '../../lib/dom/locator';
import { pageLocalTarget } from '../page/page-target';

/**
 * Target type of a comment on one element of the page's content.
 *
 * A page has no ids of its own, so the element is named the way a person and
 * an agent can both find it again: a `>`-chained selector from the nearest
 * stable ancestor (or the nearest kit comment target, which is used as the
 * target itself instead of this one), ` >>> ` where the chain crosses into a
 * shadow root or a same-origin frame, and what the element said. The text is
 * in the id so the brief names the words the agent must find, and survives a
 * rewrite that moves the element.
 */
export const NODE_TARGET_TYPE = 'node';

export type NodeTarget = {
  readonly selector: string;
  /** What the element said when it was picked, shortened. */
  readonly text?: string;
};

/** `<selector> ["<text>"]` — the same shape the prototype view uses for its UI targets. */
export const nodeTargetId = (target: NodeTarget): string => {
  const text = target.text?.replaceAll('"', "'");
  return `${target.selector}${text === undefined || text === '' ? '' : ` "${text}"`}`;
};

export const parseNodeTargetId = (id: string): NodeTarget | undefined => {
  const quoted = / "([^"]*)"$/.exec(id);
  const selector = (quoted ? id.slice(0, quoted.index) : id).trim();
  if (selector === '') return undefined;
  return { selector, ...(quoted?.[1] === undefined ? {} : { text: quoted[1] }) };
};

/** The last step of a selector chain, for naming an element that said nothing. */
const lastStep = (selector: string): string => selector.split(/ > | >>> /).at(-1) ?? selector;

const nameOf = (target: ActionTarget): string => {
  // The page an app stores the target under is not part of the locator it names.
  const parsed = parseNodeTargetId(pageLocalTarget(target).id);
  if (parsed === undefined) return target.id;
  const text = parsed.text ?? '';
  return text === '' ? lastStep(parsed.selector) : `"${text}"`;
};

/** `page › "Save"`: the page, then what the element says (or the selector that finds it). */
export const nodeTargetLabel = (target: ActionTarget, messages: CoreMessages): string =>
  `${messages.elementCommentGroup} › ${nameOf(target)}`;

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
