import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { usePreference } from '../config/usePreference.ts';
import { useI18n } from '../i18n/I18n.ts';
import { LOCALE_NAMES, LOCALES } from '../i18n/locales.ts';
import {
  PasswordFields,
  PasswordHelp,
  Problem,
  useNewPassword,
  useSubmit,
} from './PasswordParts.tsx';
import type { SessionView, SignInError } from './useSession.ts';

interface SignInPageProps {
  status: Exclude<SessionView['status'], 'signed_in'>;
  onSignIn: (password: string) => Promise<SignInError | undefined>;
  onSetUp: (code: string, password: string) => Promise<SignInError | undefined>;
}

/** Everything that is visible without a session. */
export function SignInPage({ status, onSignIn, onSetUp }: SignInPageProps) {
  const { t } = useI18n();
  const [brand] = usePreference('brand');
  const [language, setLanguage] = usePreference('language');
  return (
    <main className="sign-in" aria-busy={status === 'checking'}>
      <div className="sign-in-card card">
        <p className="brand">
          {brand.logo ? (
            <img src={brand.logo} alt="" className="brand-logo" />
          ) : (
            <Icon name="office" />
          )}
          <span>
            {brand.name}
            {brand.slogan && <span className="slogan">{brand.slogan}</span>}
          </span>
        </p>
        {status === 'signed_out' && <SignInForm onSignIn={onSignIn} />}
        {status === 'setup_required' && <SetupForm onSetUp={onSetUp} />}
        <div role="status">
          {status === 'checking' && (
            <p className="secondary">{t.backend.checking}</p>
          )}
          {status === 'unreachable' && (
            <>
              <h1>{t.backend.unavailable}</h1>
              <p className="secondary">{t.signIn.unreachableHelp}</p>
            </>
          )}
        </div>
        <div className="filters" role="group" aria-label={t.settings.language}>
          {LOCALES.map((option) => (
            <button
              key={option}
              type="button"
              lang={option}
              aria-pressed={option === language}
              onClick={() => {
                setLanguage(option);
              }}
            >
              {LOCALE_NAMES[option].split(' ')[0]}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}

function SignInForm({ onSignIn }: Pick<SignInPageProps, 'onSignIn'>) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const { busy, message, submit } = useSubmit();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit(async () => {
          const problem = await onSignIn(password);
          // Never kept longer than needed.
          setPassword('');
          return problem;
        });
      }}
    >
      <h1>{t.signIn.title}</h1>
      <PasswordFields
        focus
        fields={[
          {
            label: t.signIn.password,
            value: password,
            onChange: setPassword,
          },
        ]}
      />
      <Problem>{message}</Problem>
      <button type="submit" className="primary" disabled={busy || !password}>
        {busy ? t.signIn.busy : t.signIn.submit}
      </button>
      <p className="secondary">
        {t.signIn.forgotten} <code>npm run reset-password</code>
      </p>
    </form>
  );
}

function SetupForm({ onSetUp }: Pick<SignInPageProps, 'onSetUp'>) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const { password, again, fields, ready } = useNewPassword();
  const { busy, message, submit } = useSubmit();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!code || !ready) return;
        void submit(() => onSetUp(code, password));
      }}
    >
      <h1>{t.signIn.setupTitle}</h1>
      <p className="secondary">{t.signIn.setupHelp}</p>
      <label>
        {t.signIn.setupCode}
        <input
          type="text"
          name="setup-code"
          value={code}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          onChange={({ target }) => {
            setCode(target.value);
          }}
        />
      </label>
      <PasswordFields fields={fields} />
      <PasswordHelp password={password} again={again} />
      <Problem>{message}</Problem>
      <button
        type="submit"
        className="primary"
        disabled={busy || !code || !ready}
      >
        {busy ? t.signIn.busy : t.signIn.setupSubmit}
      </button>
    </form>
  );
}
