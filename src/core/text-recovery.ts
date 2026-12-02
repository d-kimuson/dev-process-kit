import * as v from 'valibot';

/** Typed but uncommitted text lives only in the page's memory: a reload, a republished page or a stray Escape would lose it, so each field keeps its unsent text for the tab's session. */

export type UnsentText = {
  readonly base: string;
  readonly value: string;
};

export type UnsentTexts = Readonly<Record<string, UnsentText>>;

/** Enough for every field a reader leaves half written in one page; the oldest go first. */
export const UNSENT_TEXT_LIMIT = 30;

const unsentTextsSchema = v.record(v.string(), v.object({ base: v.string(), value: v.string() }));

export const parseUnsentTexts = (input: unknown): UnsentTexts | null => {
  const parsed = v.safeParse(unsentTextsSchema, input);
  return parsed.success ? parsed.output : null;
};

export type TextFieldIdentity = {
  /** `data-dpk-text-key` of the field or its nearest ancestor: what the field is about (a comment target). */
  readonly key?: string;
  readonly hosts: readonly string[];
  readonly name: string;
  readonly base: string;
};

/** A keyed field is found by that key alone; any other by where it sits and the text it started from, so one entity's text never lands in another's editor. */
export const unsentTextId = (field: TextFieldIdentity): string =>
  field.key === undefined
    ? JSON.stringify(['field', field.hosts, field.name, field.base])
    : JSON.stringify(['key', field.key, field.name]);

/** Records what the reader typed; typing back to where they started forgets it. */
export const recordUnsentText = (texts: UnsentTexts, id: string, text: UnsentText): UnsentTexts => {
  const { [id]: _previous, ...rest } = texts;
  if (text.value === text.base) return rest;
  // Re-inserted last, so the record stays ordered from least to most recently typed.
  const entries = Object.entries({ ...rest, [id]: text });
  return Object.fromEntries(entries.slice(Math.max(0, entries.length - UNSENT_TEXT_LIMIT)));
};

export const forgetUnsentText = (texts: UnsentTexts, id: string): UnsentTexts => {
  if (!(id in texts)) return texts;
  const { [id]: _removed, ...rest } = texts;
  return rest;
};

/** Only a field that still starts where the reader left it gets the text back: one showing something else holds newer text of its own. */
export const textToRestore = (texts: UnsentTexts, id: string, current: string): string | null => {
  const unsent = texts[id];
  if (unsent === undefined || unsent.base !== current || unsent.value === current) return null;
  return unsent.value;
};
