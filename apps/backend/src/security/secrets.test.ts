import { describe, expect, it } from 'vitest';
import { looksLikeSecret } from './secrets.ts';
import { processorTime } from '../testTime.ts';

// All of them are invented.
describe('a text that looks like a secret', () => {
  it.each([
    'My password is banana',
    'password: hunter2',
    'The password for the bank is Sunny-Day',
    'Passwort? No: the PASSWORD = x1',
    'My passwords are apple and pear',
    'A senha é girassol',
    'Minha senha do banco é 1234',
    'senha: abc',
    'PIN: 4821',
    'my pin code is 4821',
    'API key: abc123',
    'The api_key = abc',
    'A chave de API é abc123',
    'código de segurança: 991',
    'token=abcdef',
    `The recovery key is on this line: ${['AB12', 'CD34', 'EF56', 'GH78'].join('-')}`,
    `sk-ant-${'a1B2'.repeat(6)}`,
    `sk-proj-${'x9Y8'.repeat(6)}`,
    `Use ghp_${'a1B2'.repeat(9)} for GitHub`,
    `AKIA${'A1B2'.repeat(4)}`,
    `AIza${'Sy1-'.repeat(8)}`,
    `eyJ${'a1B2'.repeat(5)}.eyJ${'c3D4'.repeat(6)}.abc`,
    `-----BEGIN ${'OPENSSH'} PRIVATE KEY-----`,
    'postgres://admin:geheim@localhost/db',
    'Card 4111 1111 1111 1111',
    '5500-0000-0000-0004',
    `The value ${'q7W2e9R4'.repeat(4)}`,
    'pass\u200bword: hidden',
    'ｐａｓｓｗｏｒｄ： wide',
  ])('is found: %s', (text) => {
    expect(looksLikeSecret(text)).toBe(true);
  });

  it.each([
    'I prefer short answers in Portuguese',
    'Prefiro respostas curtas, em português',
    'Project Aurora starts on 12 March 2031 and has 3 phases',
    'My password manager is Bitwarden',
    'Remind me to change my passwords every year',
    'Never ask me for a password',
    'O projeto Aurora tem 4 fases e custa R$ 12.500,00',
    'The meeting room has 4111 seats',
    'Call the office on +351 912 345 678',
    'The project page is https://example.com/projects/2031/aurora-website-redesign',
    'The spinning class is on Monday',
    'Order 1234567890123 is late',
    'The secretary is Anna',
    'A chave do sucesso é praticar',
  ])('is not suspected: %s', (text) => {
    expect(looksLikeSecret(text)).toBe(false);
  });

  it('is found quickly in any text', () => {
    const needed = processorTime(() => {
      for (const part of [
        'password for a ',
        '1 ',
        'a-',
        'senha de ',
        'A1B2-',
      ]) {
        looksLikeSecret(part.repeat(4_000 / part.length));
      }
    });
    expect(needed).toBeLessThan(500);
  });
});
