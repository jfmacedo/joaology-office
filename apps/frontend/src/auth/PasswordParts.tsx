import {
  PASSWORD_LENGTH,
  passwordLength,
  passwordProblem,
} from '@office/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import type { SignInError } from './useSession.ts';

/** One request at a time, and what went wrong with the last one. */
export function useSubmit() {
  const { t, format } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError>();
  /** Returns whether it worked. */
  const submit = async (
    request: () => Promise<SignInError | undefined>,
  ): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(undefined);
    const problem = await request();
    setError(problem);
    setBusy(false);
    return problem === undefined;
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

export interface PasswordField {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Password managers then suggest one. */
  isNew?: boolean;
}

interface PasswordFieldsProps {
  fields: readonly PasswordField[];
  /** Puts the cursor into the first one. */
  focus?: boolean;
}

/** One switch shows all of them. Nothing that was pasted is cut off. */
export function PasswordFields({ fields, focus = false }: PasswordFieldsProps) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) firstRef.current?.focus();
  }, [focus]);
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
      {fields.map(({ label, value, onChange, isNew = false }, index) => (
        <label key={label}>
          {label}
          <input
            ref={index === 0 ? firstRef : undefined}
            type={visible ? 'text' : 'password'}
            name={`password-${index}`}
            value={value}
            autoComplete={isNew ? 'new-password' : 'current-password'}
            autoCapitalize="none"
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

/** A new password, typed twice. The backend checks the same rules again. */
export function useNewPassword() {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const fields: readonly PasswordField[] = [
    {
      label: t.signIn.newPassword,
      value: password,
      onChange: setPassword,
      isNew: true,
    },
    {
      label: t.signIn.repeatPassword,
      value: again,
      onChange: setAgain,
      isNew: true,
    },
  ];
  return {
    password,
    again,
    fields,
    ready: again === password && passwordProblem(password) === undefined,
    clear: () => {
      setPassword('');
      setAgain('');
    },
  };
}

interface PasswordHelpProps {
  password: string;
  again: string;
}

/** The rules, and what is still missing. */
export function PasswordHelp({ password, again }: PasswordHelpProps) {
  const { t, format } = useI18n();
  const { min, good, max } = PASSWORD_LENGTH;
  const problem = passwordProblem(password);
  let state = '';
  if (password !== '') {
    if (problem) state = t.signIn.passwordProblems[problem](format.number(max));
    else if (again !== '' && again !== password) state = t.signIn.different;
    else if (passwordLength(password) < good) {
      state = t.signIn.passwordShort(format.number(good));
    } else state = t.signIn.passwordFine;
  }
  return (
    <div className="password-help secondary">
      <p>{t.signIn.passwordRule(format.number(min), format.number(good))}</p>
      <p role="status">{state}</p>
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="problem">
      {children}
    </p>
  );
}
