import { isAcceptablePassword, PASSWORD_LENGTH } from '@office/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../app/Icon.tsx';
import { usePreference } from '../config/usePreference.ts';
import { useI18n } from '../i18n/I18n.ts';
import { LOCALE_NAMES, LOCALES } from '../i18n/locales.ts';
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

/** One request at a time, and what went wrong with the last one. */
function useSubmit() {
  const { t, format } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError>();
  const submit = async (request: () => Promise<SignInError | undefined>) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const problem = await request();
    setError(problem);
    setBusy(false);
  };
  let message: string | undefined;
  if (error?.error === 'too_many_attempts') {
    message = t.signIn.wait(
      format.number(Math.max(1, Math.ceil((error.retryAfter ?? 60) / 60))),
      (error.retryAfter ?? 60) <= 60,
    );
  } else if (error) {
    const { errors } = t.signIn;
    message = Object.hasOwn(errors, error.error)
      ? errors[error.error as keyof typeof errors]
      : errors.other;
  }
  return { busy, message, submit };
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
      <PasswordFields shown={[[t.signIn.password, password, setPassword]]} />
      <Problem>{message}</Problem>
      <button type="submit" className="primary" disabled={busy || !password}>
        {busy ? t.signIn.busy : t.signIn.submit}
      </button>
    </form>
  );
}

function SetupForm({ onSetUp }: Pick<SignInPageProps, 'onSetUp'>) {
  const { t, format } = useI18n();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const { busy, message, submit } = useSubmit();
  const weak = password !== '' && !isAcceptablePassword(password);
  const different = again !== '' && again !== password;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (weak || different) return;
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
      <PasswordFields
        isNew
        shown={[
          [t.signIn.newPassword, password, setPassword],
          [t.signIn.repeatPassword, again, setAgain],
        ]}
      />
      <p className="secondary">
        {t.signIn.passwordRule(format.number(PASSWORD_LENGTH.min))}
      </p>
      <Problem>
        {message ??
          (different && password.length <= again.length
            ? t.signIn.different
            : undefined)}
      </Problem>
      <button
        type="submit"
        className="primary"
        disabled={busy || !code || !password || weak || !again || different}
      >
        {busy ? t.signIn.busy : t.signIn.setupSubmit}
      </button>
    </form>
  );
}

interface PasswordFieldsProps {
  isNew?: boolean;
  /** Label, value and how to change it. */
  shown: readonly (readonly [string, string, (value: string) => void])[];
}

function PasswordFields({ isNew = false, shown }: PasswordFieldsProps) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // In the setup form, the code comes first.
    if (!isNew) firstRef.current?.focus();
  }, [isNew]);
  return (
    <>
      {/* Password managers save the password under this name. */}
      <input
        type="text"
        name="username"
        value="CEO"
        autoComplete="username"
        readOnly
        hidden
      />
      {shown.map(([label, value, onChange], index) => (
        <label key={label}>
          {label}
          <input
            ref={index === 0 ? firstRef : undefined}
            type={visible ? 'text' : 'password'}
            name={`password-${index}`}
            value={value}
            autoComplete={isNew ? 'new-password' : 'current-password'}
            maxLength={PASSWORD_LENGTH.max}
            spellCheck={false}
            onChange={({ target }) => {
              onChange(target.value);
            }}
          />
        </label>
      ))}
      <label className="show-password">
        <input
          type="checkbox"
          checked={visible}
          onChange={({ target }) => {
            setVisible(target.checked);
          }}
        />
        {t.signIn.show}
      </label>
    </>
  );
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="problem">
      {children}
    </p>
  );
}
