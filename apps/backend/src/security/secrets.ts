/** Formats that only keys and tokens have. */
const KEYS: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY/,
  /\b(?:sk|pk|rk)[-_](?:[a-z]+[-_])*[\w-]{12,}/i,
  /\bgh[a-z]_\w{16,}|\bgithub_pat_\w{16,}|\bglpat-[\w-]{12,}/,
  /\b(?:AKIA|ASIA)[A-Z\d]{12,}/,
  /\bAIza[\w-]{20,}/,
  /\bxox[a-z]-[\w-]{10,}/,
  // A signed token.
  /\beyJ[\w-]{8,}\.[\w-]{8,}/,
  /\bbearer\s+[\w.~+/-]{12,}/i,
  // A name and a password inside an address.
  /\b[a-z][a-z\d+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i,
  // Such as the recovery key of the office: groups of capitals and digits.
  /\b(?=[A-Z-]*\d)[A-Z\d]{4,8}(?:-[A-Z\d]{4,8}){3,}\b/,
];

/** A word for a secret, and then what it is. Without accents. */
const NAMED =
  /(?<![a-z])(?:pass ?(?:word|phrase|code)s?|pwd|pin(?: ?code)?|senhas?|palavras?[- ]passe|frase secreta|(?:api|access|secret|private|recovery|security|encryption)[ _-]?(?:keys?|codes?|tokens?)|chaves? (?:de|da) (?:api|acesso|recuperacao|seguranca)|chaves? (?:privada|secreta)s?|codigos? de (?:seguranca|acesso|recuperacao)|(?:access |auth )?tokens?|client[ _-]secret|cvv|cvc)(?! (?:manager|policy|rules?))(?: (?:for|of|to|on|do|da|de|para|no|na)(?: [\p{L}\d.-]+){1,4}?)?\s*(?::|=|(?<![a-z])(?:is|are|e|eh|sao)(?![a-z]))\s*\S/u;

/** The usual check digit of card numbers, so that other numbers are allowed. */
function isCardNumber(text: string): boolean {
  const digits = text.replaceAll(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  const sum = Array.from(digits)
    .toReversed()
    .reduce((total, one, index) => {
      const value = Number(one) * (index % 2 === 1 ? 2 : 1);
      return total + (value > 9 ? value - 9 : value);
    }, 0);
  return sum % 10 === 0;
}

/** Long, and as mixed as only generated text is. */
const isRandom = (word: string) =>
  word.length >= 24 &&
  !/^https?:/i.test(word) &&
  /\d/.test(word) &&
  /\p{L}/u.test(word) &&
  new Set(word).size >= 8 &&
  // Words and dates joined by hyphens have short parts.
  word.split(/[-_/.]/).some((part) => part.length >= 16 && /\d/.test(part));

/**
 * Whether a text looks like it holds a password, a key or a card number. It
 * can't find everything, and rather refuses too much than too little.
 */
export function looksLikeSecret(text: string): boolean {
  // Invisible characters must not hide anything.
  const visible = text.normalize('NFKC').replaceAll(/\p{Cf}/gu, '');
  const plain = visible
    .normalize('NFD')
    .replaceAll(/\p{Mark}/gu, '')
    .toLowerCase()
    .replaceAll(/\s+/g, ' ');
  return (
    KEYS.some((key) => key.test(visible)) ||
    NAMED.test(plain) ||
    (visible.match(/\d(?:[ -]?\d){12,18}/g) ?? []).some(isCardNumber) ||
    visible.split(/[\s"'`,;()<>=]+/).some(isRandom)
  );
}
