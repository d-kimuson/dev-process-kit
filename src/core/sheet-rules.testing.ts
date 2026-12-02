/**
 * Reads a sheet as the rules it is written with. A simulated DOM lays no shadow
 * sheet out, so a style the kit draws is asserted where it is written: the
 * selector, and the declarations the rule gives it.
 */

export type SheetRule = {
  readonly selector: string;
  readonly declarations: string;
};

/** A written sheet, a browser-built one, or either within a list (Lit's `static styles`). */
export type Sheets =
  | { readonly cssText?: string }
  | { readonly cssRules: ArrayLike<{ readonly cssText: string }> }
  | readonly Sheets[];

const comments = /\/\*[\s\S]*?\*\//g;
const rule = /([^{}]+)\{([^{}]*)\}/g;

const isList = (styles: Sheets): styles is readonly Sheets[] => Array.isArray(styles);

const isWritten = (sheet: Sheets): sheet is { readonly cssText?: string } => 'cssText' in sheet;

const textOf = (sheet: Sheets): string => {
  if (isWritten(sheet)) return sheet.cssText ?? '';
  if (isList(sheet)) return sheet.map(textOf).join('\n');
  return Array.from(sheet.cssRules)
    .map((one) => one.cssText)
    .join('\n');
};

const textsOf = (styles: Sheets): readonly string[] => (isList(styles) ? styles.flatMap(textsOf) : [textOf(styles)]);

/** Every rule in `text`, a media query's own rules included (its selector stays behind). */
export const rulesOf = (text: string): readonly SheetRule[] =>
  [...text.replaceAll(comments, '').matchAll(rule)].map((match) => ({
    selector: match[1]?.trim() ?? '',
    declarations: match[2]?.trim() ?? '',
  }));

/** The declarations of the rules drawn for exactly `selector`, not for a descendant of it. */
export const declarationsFor = (text: string, selector: string): readonly string[] =>
  rulesOf(text).flatMap((found) => (found.selector === selector ? [found.declarations] : []));

/** A `static styles` list as one text. */
export const sheetText = (styles: Sheets): string => textsOf(styles).join('\n');
