import { useId, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';

export function Dialog({ title, onClose, children, handoff = false, focusTitle = false, code, variant }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  handoff?: boolean;
  focusTitle?: boolean;
  code?: string;
  variant?: 'record-detail-dialog' | 'success-dialog' | 'chip-dialog'
    | 'settings-dialog' | 'history-calendar' | 'tournament-presets-dialog' | 'tournament-editor' | 'tournament-expanded';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const codeId = code === undefined ? undefined : `${titleId}-code`;

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const initialFocus = dialog.querySelector<HTMLElement>('[data-dialog-focus]');
    initialFocus?.setAttribute('autofocus', '');
    dialog.showModal();
    initialFocus?.removeAttribute('autofocus');
    initialFocus?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={variant ? `dialog ${variant}` : 'dialog'}
      data-handoff={handoff || undefined}
      aria-labelledby={titleId}
      aria-describedby={codeId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="dialog-heading">
        <h2 id={titleId} tabIndex={focusTitle ? -1 : undefined} data-dialog-focus={focusTitle || undefined}>{title}</h2>
        {codeId && (
          <span className="dialog-code" id={codeId}><span className="visually-hidden">顧客コード </span>{code}</span>
        )}
      </header>
      {children}
    </dialog>
  );
}

export function SuccessDialog({ title, code, onClose, children }: {
  title: string;
  code?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const resultId = useId();
  return (
    <Dialog title={title} code={code} onClose={onClose} variant="success-dialog" handoff>
      <svg className="success-mark" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="19" fill="var(--secondary-fill)" />
        <path d="M11.5 20.5 17.5 26.5 29 14" fill="none" stroke="currentColor"
          strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" pathLength="1" />
      </svg>
      <div id={resultId} className="success-result">{children}</div>
      <button className="primary-button" type="button" data-dialog-focus aria-describedby={resultId} onClick={onClose}>
        OK
      </button>
    </Dialog>
  );
}
