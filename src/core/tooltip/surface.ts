/**
 * Where the kit's own labels explain themselves.
 *
 * The mechanism that finds a shortened label lives in core, which may not
 * import the component tier; the card it draws is the public `<dpk-tooltip>`
 * component, which may import core. The component therefore hands core a way to
 * make one (`provideLabelTooltip`) when it is defined, and the mechanism asks
 * for it per document here — one card per page, whichever board or diagram
 * needs it first.
 */

/** What a shortened label has to say: its full text, and the drawing's own explanation when it has one. */
export type LabelTooltipContent = {
  readonly text: string;
  readonly detail: string | null;
};

/** A card the mechanism can point at any label. */
export type LabelTooltipSurface = {
  readonly show: (anchor: Element, content: LabelTooltipContent) => void;
  readonly hide: () => void;
};

/** Makes the surface for one document, mounted and ready to be pointed at a label. */
export type LabelTooltipProvider = (document: Document) => LabelTooltipSurface;

const surfaces = new WeakMap<Document, LabelTooltipSurface>();
let provider: LabelTooltipProvider | null = null;

/**
 * Hands core the card to draw shortened labels in. The component calls this
 * when it is defined; a page that never defines it shows no label tooltips,
 * which is what a page without the component tier asks for.
 */
export const provideLabelTooltip = (make: LabelTooltipProvider): void => {
  provider = make;
  cached = new WeakMap();
};

/** Surfaces already made, per document, for the provider registered now. */
let cached = surfaces;

/**
 * Resolved lazily, at the moment a label needs explaining: the board that owns
 * the label may connect before the component that draws it is defined.
 */
export const labelTooltipOf = (element: Element): LabelTooltipSurface | null => {
  const document = element.ownerDocument;
  const existing = cached.get(document);
  if (existing !== undefined) return existing;
  if (provider === null) return null;
  const surface = provider(document);
  cached.set(document, surface);
  return surface;
};
