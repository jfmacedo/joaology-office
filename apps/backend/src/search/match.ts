/** Characters shown before and after what was found. */
const BEFORE = 30;
const AFTER = 90;

/** Without accents and capitals, because nobody types them in a search. */
const fold = (text: string) =>
  text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase();

export interface Matcher {
  /** Whether every word is in one of the texts. */
  matches: (...texts: readonly string[]) => boolean;
  /** The part of the text around the first word that is in it. */
  excerpt: (text: string) => string;
}

/** Looks for every word, also as a part of a longer one. */
export function createMatcher(query: string): Matcher | undefined {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return undefined;
  return {
    matches: (...texts) => {
      const all = fold(texts.join('\n'));
      return words.every((word) => all.includes(word));
    },
    excerpt(text) {
      const line = text.replaceAll(/\s+/g, ' ').trim();
      // Letter by letter, so that each place in the original is known.
      const letters = Array.from(line);
      let folded = '';
      const places: number[] = [];
      letters.forEach((letter, index) => {
        const plain = fold(letter);
        folded += plain;
        for (let count = 0; count < plain.length; count++) places.push(index);
      });
      const found = words
        .map((word) => folded.indexOf(word))
        .filter((at) => at >= 0);
      const at = places[Math.min(...found)] ?? 0;
      const start = at <= BEFORE ? 0 : at - BEFORE;
      const end = at + AFTER;
      return [
        start > 0 ? '…' : '',
        letters.slice(start, end).join('').trim(),
        end < letters.length ? '…' : '',
      ].join('');
    },
  };
}
