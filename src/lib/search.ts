/** Katakana (ァ–ヶ) sits 0x60 above the hiragana with the same reading. */
const KATAKANA = /[ァ-ヶ]/g;

const fold = (text: string): string =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(KATAKANA, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60));

export const matchesQuery = (text: string, query: string): boolean => {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const folded = fold(text);
  return words.every((word) => folded.includes(word));
};
