/** Characters, not bytes. `good` is a recommendation, and never required. */
export const PASSWORD_LENGTH = { min: 8, good: 12, max: 256 } as const;

export type PasswordProblem = 'too_short' | 'too_long' | 'guessable';

/** So that a password is not one repeated character. */
const LEAST_DIFFERENT = 5;
/** What has to be left without everything that is tried first. */
const LEAST_OWN = 4;
/** Shorter numbers are dates, telephone numbers and the like. */
const LEAST_DIGITS = 16;

/**
 * What the most used passwords are made of, in English and Portuguese, without
 * accents. Longer sequences such as 12345 and qwerty are found by `ROWS`.
 */
const COMMON = `
  password passwort passwd passcode pass word senha senhas secret secreto
  segredo admin administrator administrador root user usuario guest login
  welcome bemvindo letmein iloveyou ilove loveyou love lovely teamo euteamo
  amor changeme mudar default test teste testing temp trustno access acesso
  private security seguranca hello whatever nothing freedom
  office escritorio joaology company empresa
  dragon monkey tiger eagle panther falcon phoenix football baseball basketball
  soccer futebol hockey master superman batman spiderman pokemon naruto
  starwars minecraft matrix mustang ferrari corvette mercedes porsche killer
  sunshine princess princesa shadow chocolate cookie cheese banana flower
  purple orange yellow silver golden diamond computer computador internet
  google facebook apple macbook samsung
  michael jordan jessica jennifer ashley nicole daniel andrew charlie thomas
  joshua matthew anthony robert william samantha hunter harley ranger buster
  tigger ginger pepper gabriel lucas pedro maria joao jose
  brasil brazil flamengo corinthians palmeiras santos vasco gremio cruzeiro
  saopaulo portugal benfica deus jesus christ cristo familia family mother
  father
  summer winter spring autumn verao inverno outono primavera
  january february march april june july august september october november
  december janeiro fevereiro marco abril maio junho julho agosto setembro
  outubro novembro dezembro
  monday tuesday wednesday thursday friday saturday sunday segunda terca quarta
  quinta sexta sabado domingo
  fuckyou fuck
`
  .trim()
  .split(/\s+/);

/** Signs that are often typed instead of a letter. */
const INSTEAD: Readonly<Record<string, string>> = {
  a: '[a@4]',
  b: '[b8]',
  e: '[e3]',
  g: '[g9]',
  i: '[i1!|]',
  l: '[l1|]',
  o: '[o0]',
  s: '[s$5]',
  t: '[t7+]',
};

/** The longest first, so that nothing of a longer word is left over. */
const WORDS = new RegExp(
  COMMON.toSorted((one, other) => other.length - one.length)
    .map((word) => Array.from(word, (one) => INSTEAD[one] ?? one).join(''))
    .join('|'),
  'g',
);

const reversed = (text: string) => Array.from(text).toReversed().join('');

/** Neighbours in the alphabet or on the keyboard, in both directions. */
const ROWS = [
  '01234567890',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
  '1q2w3e4r5t6y7u8i9o0p',
  '1qaz2wsx3edc4rfv5tgb6yhn7ujm',
  'qazwsxedcrfvtgbyhnujm',
  '!@#$%^&*()',
].flatMap((row) => [row, reversed(row)]);

/** Marks where something was taken out, so that the rest doesn't join. */
const GAP = ' ';

function withoutRows(text: string): string {
  let rest = '';
  for (let start = 0; start < text.length;) {
    let end = start + 3;
    const isRow = () =>
      end <= text.length &&
      ROWS.some((row) => row.includes(text.slice(start, end)));
    if (!isRow()) {
      rest += text[start];
      start += 1;
      continue;
    }
    while (isRow()) end += 1;
    rest += GAP;
    start = end - 1;
  }
  return rest;
}

/**
 * Whether it is one of the passwords that are tried first: common words, names
 * of this office, years, dates, sequences and repetitions, alone or together.
 * It knows patterns and not every leaked password.
 */
function isGuessable(password: string): boolean {
  const plain = password
    .normalize('NFD')
    .replaceAll(/[\p{Mark}\p{Cf}]/gu, '')
    .toLowerCase();
  if (new Set(plain).size < LEAST_DIFFERENT) return true;
  const unit = /^(.+?)\1+$/su.exec(plain)?.[1];
  if (unit !== undefined && unit.length < PASSWORD_LENGTH.min) return true;
  const signs = plain.replaceAll(/[^\p{L}\p{N}]/gu, '');
  if (/^\d+$/.test(signs) && signs.length < LEAST_DIGITS) return true;
  const own = withoutRows(
    plain.replaceAll(WORDS, GAP).replaceAll(/(?:19|20)\d\d/g, GAP),
  ).replaceAll(/(.)\1{2,}/gsu, GAP);
  const letters = own.match(/[\p{L}\p{N}]/gu) ?? [];
  // The same sign several times adds nothing.
  const others = new Set(own.match(/[^\p{L}\p{N}\s]/gu));
  return letters.length + others.size < LEAST_OWN;
}

/** As it is counted and hashed: the same text can be typed in several ways. */
export const passwordLength = (password: string) =>
  Array.from(password.normalize('NFKC')).length;

/**
 * Why this can't be a new password. Used by the interface to explain, and by
 * the backend to decide. Never for signing in, so an earlier password works.
 */
export function passwordProblem(password: string): PasswordProblem | undefined {
  const length = passwordLength(password);
  if (length < PASSWORD_LENGTH.min) return 'too_short';
  // Before anything else is done with it.
  if (length > PASSWORD_LENGTH.max) return 'too_long';
  return isGuessable(password.normalize('NFKC')) ? 'guessable' : undefined;
}
