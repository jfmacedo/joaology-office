import type { ReactNode } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { useI18n } from '../i18n/I18n.ts';

interface ConfirmDialogProps {
  title: string;
  confirm: string;
  busy: boolean;
  /** Why the last attempt did not work. */
  problem?: string | undefined;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** Asks before something sensitive. The safe answer has the focus first. */
export function ConfirmDialog({
  title,
  confirm,
  busy,
  problem,
  onConfirm,
  onClose,
  children,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  return (
    <Dialog title={title} onClose={onClose}>
      {children}
      <div role="alert" className="problem">
        {problem}
      </div>
      <div className="confirm-actions">
        <button type="button" autoFocus onClick={onClose}>
          {t.settings.cancel}
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={onConfirm}
        >
          {confirm}
        </button>
      </div>
    </Dialog>
  );
}
