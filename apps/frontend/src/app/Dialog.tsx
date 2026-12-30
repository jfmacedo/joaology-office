import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

interface DialogProps {
  title: string;
  /** Adds to the look of a small question. */
  className?: string;
  /** Also for Escape. */
  onClose: () => void;
  children: ReactNode;
}

/** Above everything else. The browser keeps the focus inside. */
export function Dialog({ title, className, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Closing gives the focus back to where it was, but only while the dialog
    // is still in the page. An ordinary effect would be too late for that.
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className ? `confirm-dialog ${className}` : 'confirm-dialog'}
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
    </dialog>
  );
}
