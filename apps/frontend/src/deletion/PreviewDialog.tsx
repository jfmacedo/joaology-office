import { use, useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { useI18n } from '../i18n/I18n.ts';
import type { DeletionFailure } from '../services/deletion.ts';

interface PreviewDialogProps<Preview extends object> {
  title: string;
  intro: string;
  confirm: string;
  load: (csrfToken: string) => Promise<Preview | DeletionFailure>;
  /** Exactly what was shown, with the password. */
  submit: (
    preview: Preview,
    password: string,
    csrfToken: string,
  ) => Promise<DeletionFailure | undefined>;
  children: (preview: Preview) => ReactNode;
  /** Otherwise it can only be looked at. */
  canConfirm: (preview: Preview) => boolean;
  onClose: () => void;
  onDone: (preview: Preview) => void;
}

/** Shows exactly what would go, and asks for the password before it does. */
export function PreviewDialog<Preview extends object>({
  title,
  intro,
  confirm,
  load,
  submit,
  children,
  canConfirm,
  onClose,
  onDone,
}: PreviewDialogProps<Preview>) {
  const { t } = useI18n();
  const words = t.deletion;
  const { csrfToken, refresh } = use(SessionContext);
  const [preview, setPreview] = useState<Preview>();
  const [round, setRound] = useState(0);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<DeletionFailure>();

  const fail = (reason: DeletionFailure) => {
    setFailure(reason);
    if (reason === 'signed_out') void refresh();
  };

  useEffect(() => {
    let left = false;
    void load(csrfToken).then((answer) => {
      if (left) return;
      if (typeof answer === 'string') {
        setPreview(undefined);
        fail(answer);
      } else setPreview(answer);
    });
    return () => {
      left = true;
    };
    // Only when asked for, so that nothing changes while it is being read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const again = () => {
    setPreview(undefined);
    setRound((before) => before + 1);
  };

  const remove = async (shown: Preview) => {
    setBusy(true);
    setFailure(undefined);
    const refused = await submit(shown, password, csrfToken);
    setBusy(false);
    setPassword('');
    if (refused) {
      fail(refused);
      // What is shown has to be true when the CEO decides again.
      if (refused === 'outdated' || refused === 'running') again();
      return;
    }
    onDone(shown);
  };

  const open = preview && canConfirm(preview);
  const ready = open && password !== '' && !busy;
  return (
    <Dialog title={title} className="task-dialog" onClose={onClose}>
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) void remove(preview);
        }}
      >
        <p>{intro}</p>
        {preview && children(preview)}
        {!preview && !failure && <p role="status">{t.security.loading}</p>}
        {open && (
          <label>
            {t.backups.password}
            <input
              type="password"
              name="deletion-password"
              autoComplete="current-password"
              value={password}
              onChange={({ target: field }) => {
                setPassword(field.value);
              }}
            />
          </label>
        )}
        <div role="alert" className="problem">
          {failure && words.failures[failure]}
        </div>
        <div className="confirm-actions">
          <button type="button" autoFocus onClick={onClose}>
            {t.settings.cancel}
          </button>
          {((preview && !open) || (!preview && failure)) && (
            <button
              type="button"
              onClick={() => {
                setFailure(undefined);
                again();
              }}
            >
              {words.again}
            </button>
          )}
          {open && (
            <button type="submit" className="primary" disabled={!ready}>
              {confirm}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
