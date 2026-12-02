const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export const initialOf = (name: string): string => {
  const [first] = graphemes.segment(name.trim());
  return first ? first.segment.toUpperCase() : '?';
};
