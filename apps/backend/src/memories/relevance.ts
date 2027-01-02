import type { Memory } from '@office/shared';

/** What the model gets with one message. It reads about 45 tokens a second. */
export const MOST_RECALLED = 5;
export const LONGEST_RECALLED = 1_200;
/** Of those that fit any message, because they are not about one topic. */
const MOST_GENERAL = 3;

/** Frequent words, which say nothing about the topic. */
const COMMON = new Set(
  `the and for with that this from have has had are was were will would can
  could should you your yours our ours mine they them their there here what when
  where which who why how about into over under than then not but all any some
  more most much many very just also only please make give write create need want
  help let lets get use using like know tell show ceo joao always never prefer
  prefers preference remember
  que com para por uma uns umas dos das nos nas pelo pela como quando onde qual
  quais quem isso isto esse essa este esta meu minha meus minhas seu sua seus
  suas nao sim mais muito tambem ser sao foi era estao estou esta tem tenho
  quero preciso posso pode faca fazer crie criar escreva escrever favor ajude
  ajuda sobre entre ate voce voces gosto prefiro prefere sempre nunca lembre`
    .split(/\s+/)
    .filter(Boolean),
);

/** The words that say what a text is about. Ignores case and accents. */
export function topicsOf(text: string): string[] {
  const words =
    text
      .normalize('NFD')
      .replaceAll(/\p{Mark}/gu, '')
      .toLowerCase()
      .match(/[\p{L}\d]+/gu) ?? [];
  return [...new Set(words)].filter(
    (word) => word.length >= 3 && !COMMON.has(word),
  );
}

/** Also "budget" and "budgets", or "plan" and "plans". */
function isSameTopic(one: string, other: string): boolean {
  if (one === other) return true;
  const shorter = Math.min(one.length, other.length);
  if (shorter < 4) return false;
  return shorter === 4
    ? Math.abs(one.length - other.length) <= 2 &&
        one.slice(0, 4) === other.slice(0, 4)
    : one.slice(0, 5) === other.slice(0, 5);
}

/** How many topics of the first text are also in the second one. */
export const commonTopics = (
  topics: readonly string[],
  others: readonly string[],
): number =>
  topics.filter((one) => others.some((other) => isSameTopic(one, other)))
    .length;

/** Then everything counts, and not only one topic. */
const ASKS_FOR_MEMORY =
  /\b(?:remember|memor(?:y|ies)|know about me)\b|(?<!\p{L})(?:lembra|lembre|mem[óo]rias?|sabe sobre mim)(?!\p{L})/iu;

/**
 * Chooses by words in common, without a model. Preferences and instructions
 * can count for every message, so the latest of them fill what is left.
 */
export function chooseRelevant<
  One extends Pick<Memory, 'kind' | 'text' | 'updatedAt'>,
>(memories: readonly One[], message: string): One[] {
  const topics = topicsOf(message);
  const asked = ASKS_FOR_MEMORY.test(message);
  const ranked = memories
    .map((memory) => ({
      memory,
      score: commonTopics(topicsOf(memory.text), topics),
      isGeneral: memory.kind === 'preference' || memory.kind === 'instruction',
    }))
    .filter(({ score, isGeneral }) => score > 0 || isGeneral || asked)
    .toSorted(
      (one, other) =>
        other.score - one.score ||
        other.memory.updatedAt - one.memory.updatedAt,
    );
  const chosen: One[] = [];
  let length = 0;
  let general = 0;
  for (const { memory, score } of ranked) {
    if (chosen.length === MOST_RECALLED) break;
    if (length + memory.text.length > LONGEST_RECALLED) continue;
    if (score === 0 && !asked && ++general > MOST_GENERAL) continue;
    chosen.push(memory);
    length += memory.text.length;
  }
  return chosen;
}
