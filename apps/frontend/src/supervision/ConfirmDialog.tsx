import { useEffect, useId, useRef, type ReactNode } from 'react';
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

/**
 * Asks before something sensitive. The browser keeps the focus inside, and
 * the safe answer has it first.
 */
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
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Closing gives the focus back to where it was.
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Escape must close only this, and keys must not move João.
      onKeyDown={(event) => {
        event.stopPropagation();
      }}
    >
      <h2 id={titleId}>{title}</h2>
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
    </dialog>
  );
}
