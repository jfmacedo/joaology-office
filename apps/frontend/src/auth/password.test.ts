import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18N, I18nContext } from '../i18n/I18n.ts';
import type { Locale } from '../i18n/locales.ts';
import { PasswordHelp } from './PasswordParts.tsx';
import { SecuritySettings } from './SecuritySettings.tsx';
import { SignInPage } from './SignInPage.tsx';

const render = (locale: Locale, element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(
    createElement(I18nContext, { value: I18N[locale] }, element),
  );

const help = (password: string, again = password) =>
  render('en-GB', createElement(PasswordHelp, { password, again }));

describe('help for a new password', () => {
  it('says what is missing, and recommends without requiring', () => {
    expect(help('')).toContain('At least 8 characters, better 12 or more.');
    expect(help('')).toContain('<p role="status"></p>');
    expect(help('kvrmzut')).toContain('Still too short.');
    expect(help('Password2027')).toContain('Too easy to guess');
    expect(help('kvrmzuty')).toContain('Allowed. 12 characters or more');
    expect(help('synthetic phrase')).toContain('The length is good.');
    expect(help('synthetic phrase', 'other')).toContain('not the same');
  });
});

describe.each([
  ['en-GB', 'Security', 'Current password', 'Show password'],
  ['pt-BR', 'Segurança', 'Senha atual', 'Mostrar senha'],
] as const)('password forms in %s', (locale, title, present, show) => {
  it('change it in the settings', () => {
    const html = render(locale, createElement(SecuritySettings));
    for (const text of [title, present, show, 'npm run reset-password']) {
      expect(html).toContain(text);
    }
    expect(html.match(/type="password"/g)).toHaveLength(3);
    expect(html.match(/autoComplete="new-password"/gi)).toHaveLength(2);
    expect(html).toMatch(/<button type="submit" disabled=""/);
  });

  it('choose the first one with a code, typed twice', () => {
    const nothing = () => Promise.resolve(undefined);
    const html = render(
      locale,
      createElement(SignInPage, {
        status: 'setup_required',
        onSignIn: nothing,
        onSetUp: nothing,
      }),
    );
    expect(html).toContain(show);
    expect(html.match(/type="password"/g)).toHaveLength(2);
  });
});
