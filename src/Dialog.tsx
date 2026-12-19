import { useId, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';

export function Dialog({ title, onClose, children, handoff = false, focusTitle = false, code, variant }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  handoff?: boolean;
  focusTitle?: boolean;
  code?: string;
  variant?: 'record-detail-dialog' | 'visit-confirmation' | 'chip-dialog' | 'chip-confirmation'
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
