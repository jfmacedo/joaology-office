import { use, useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import {
  PasswordFields,
  PasswordHelp,
  Problem,
  useNewPassword,
  useSubmit,
} from './PasswordParts.tsx';
import { SessionContext } from './useSession.ts';

/** Changes the password. Nothing that was typed stays in the page. */
export function SecuritySettings() {
  const { t } = useI18n();
  const { changePassword } = use(SessionContext);
  const [present, setPresent] = useState('');
  const { password, again, fields, ready, clear } = useNewPassword();
  const { busy, message, submit } = useSubmit();
  const [changed, setChanged] = useState(false);
  const texts = t.settings.security;
  return (
    <section className="card restore" aria-label={texts.title}>
      <h2>{texts.title}</h2>
      <form
        className="password-form"
        aria-label={texts.change}
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready || !present) return;
          setChanged(false);
          void submit(() => changePassword(present, password)).then((done) => {
            setChanged(done);
            setPresent('');
            if (done) clear();
          });
        }}
      >
        <h3>{texts.change}</h3>
        <p className="secondary">{texts.changeHelp}</p>
        <PasswordFields
          fields={[
            {
              label: texts.present,
              value: present,
              onChange: setPresent,
            },
            ...fields,
          ]}
        />
        <PasswordHelp password={password} again={again} />
        <Problem>{message}</Problem>
        <button type="submit" disabled={busy || !present || !ready}>
          {busy ? t.signIn.busy : texts.submit}
        </button>
        <p role="status">{changed && texts.changed}</p>
      </form>
      <h3>{texts.forgotten}</h3>
      <p className="secondary">
        {texts.forgottenHelp} <code>npm run reset-password</code>
      </p>
    </section>
  );
}
