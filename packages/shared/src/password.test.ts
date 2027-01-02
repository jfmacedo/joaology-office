import { describe, expect, it } from 'vitest';
import { PASSWORD_LENGTH, passwordProblem } from './password.ts';

describe('passwordProblem', () => {
  it.each([
    'synthetic phrase',
    'twelve-chars',
    // Exactly as short as allowed, without rules about kinds of characters.
    'kvrmzuty',
    'vT9#kw2m',
    'correct horse battery staple',
    'uma frase sintética só minha',
    'summer rain over the quiet harbour',
    'パスワードではない文',
    'a long phrase '.repeat(15) + 'end',
  ])('accepts %j', (password) => {
    expect(passwordProblem(password)).toBeUndefined();
  });

  it.each([
    ['', 'too_short'],
    ['kvrmzut', 'too_short'],
    // Seven characters, although they need more units of text.
    ['😀😁😂🤣😃😄😅', 'too_short'],
    ['kvrm zuty'.repeat(30), 'too_long'],
  ])('knows the length of %j', (password, problem) => {
    expect(passwordProblem(password)).toBe(problem);
  });

  it('allows every length up to the limit', () => {
    const long = (length: number) =>
      'synthetic words and more '.repeat(20).slice(0, length);
    expect(passwordProblem(long(PASSWORD_LENGTH.max))).toBeUndefined();
    expect(passwordProblem(long(PASSWORD_LENGTH.max + 1))).toBe('too_long');
  });

  it.each([
    'password',
    'Password123!',
    'P@ssw0rd2027',
    'pa$$word!!!!',
    'pass-word-99',
    'senha12345',
    'S3nh4@2026',
    'Joaology2027',
    'João12345',
    'joao.office',
    'escritório1',
    'Brasil2027!',
    'flamengo10',
    'iloveyou2',
    'eu te amo'.replaceAll(' ', '') + '123',
    'verão2026',
    'Summer2026!',
    'letmein1',
    '12345678',
    '87654321',
    'abcd1234',
    'qwertyuiop',
    'qwer1234',
    '1q2w3e4r',
    '1qaz2wsx',
    '!@#$%^&*',
    'asdfghjkl',
    'aaaaaaaaaaaaaaaa',
    'abababababab',
    'xk7pxk7pxk7p',
    '25/12/1990',
    '1990-12-25',
    '11987654321',
    // Invisible characters hide nothing.
    'pass\u200Bword123',
    'ｐａｓｓｗｏｒｄ１',
  ])('refuses %j, which is tried first', (password) => {
    expect(passwordProblem(password)).toBe('guessable');
  });

  it('decides quickly, also about the longest', () => {
    const start = Date.now();
    for (const one of ['a', 'ab', 'pass', '1q2w', '!1|l']) {
      passwordProblem(one.repeat(400).slice(0, PASSWORD_LENGTH.max));
    }
    expect(Date.now() - start).toBeLessThan(500);
  });
});
