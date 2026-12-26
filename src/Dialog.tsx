import { createContext, useContext, useId, useLayoutEffect, useRef } from 'react';
import type { InvalidEvent, ReactNode } from 'react';

const ErrorContext = createContext<(message: string) => void>(() => {});
const Suspended = createContext(false);
export const useShowError = () => useContext(ErrorContext);
export const loadErrorMessage = 'データを読み込めませんでした。接続を確認してください。';

export function RetryButton({ retry }: { retry: () => Promise<boolean | undefined> }) {
  const showError = useShowError();
  async function reload() {
    if (await retry() === false) showError(loadErrorMessage);
  }
  return (
    <div className="sales-status">
      <button className="secondary-button" type="button" onClick={reload}>再読み込み</button>
    </div>
  );
}

export function ErrorDialogs({ message, showError, children }: {
  message: string;
  showError: (message: string) => void;
  children: ReactNode;
}) {
  return (
    <ErrorContext.Provider value={showError}>
      <Suspended.Provider value={!!message}>{children}</Suspended.Provider>
      {message && (
        <ResultDialog error title="エラー" onClose={() => showError('')}>{message}</ResultDialog>
      )}
    </ErrorContext.Provider>
  );
}

export function Dialog({ title, titleAction, onClose, children, handoff = false, focusTitle = false, code, variant }: {
  title: string;
  titleAction?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  handoff?: boolean;
  focusTitle?: boolean;
  code?: string;
  variant?: 'record-detail-dialog' | 'success-dialog' | 'error-dialog' | 'chip-dialog'
    | 'settings-dialog' | 'history-calendar' | 'tournament-presets-dialog' | 'tournament-editor' | 'tournament-expanded';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const suspended = useContext(Suspended);
  const showError = useShowError();
  const returnTo = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const codeId = code === undefined ? undefined : `${titleId}-code`;

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || suspended) return;
    const initialFocus = returnTo.current ?? dialog.querySelector<HTMLElement>('[data-dialog-focus]');
    returnTo.current = null;
    initialFocus?.setAttribute('autofocus', '');
    dialog.showModal();
    initialFocus?.removeAttribute('autofocus');
    initialFocus?.focus();
    return () => {
      const focused = document.activeElement;
      if (!returnTo.current && focused instanceof HTMLElement && dialog.contains(focused)) returnTo.current = focused;
      dialog.close();
    };
  }, [suspended]);

  function invalid(event: InvalidEvent<HTMLDialogElement>) {
    event.preventDefault();
    const field: EventTarget = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
    // A single submit can fire an invalid event for every failing field.
    if (field.form?.querySelector(':invalid:not(fieldset)') !== field) return;
    returnTo.current = field;
    const label = field.labels?.[0]?.textContent?.trim() || '入力内容';
    const issue = field.validity.valueMissing ? 'を入力してください' : 'を確認してください';
    showError(label + issue);
  }

  return (
    <dialog
      ref={ref}
      className={variant ? `dialog ${variant}` : 'dialog'}
      data-handoff={handoff || undefined}
      onInvalidCapture={invalid}
      aria-labelledby={titleId}
      aria-describedby={codeId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="dialog-heading">
        <h2 id={titleId} tabIndex={focusTitle ? -1 : undefined} data-dialog-focus={focusTitle || undefined}>{title}</h2>
        {titleAction}
        {codeId && (
          <span className="dialog-code" id={codeId}><span className="visually-hidden">顧客コード </span>{code}</span>
        )}
      </header>
      {children}
    </dialog>
  );
}

type ResultProps = {
  title: string;
  code?: string;
  onClose: () => void;
  children: ReactNode;
};

export function SuccessDialog(props: ResultProps) {
  return <ResultDialog {...props} />;
}

export function ResultDialog({ title, code, onClose, children, error = false }: ResultProps & { error?: boolean }) {
  const resultId = useId();
  return (
    <Dialog title={title} code={code} onClose={onClose} variant={error ? 'error-dialog' : 'success-dialog'} handoff>
      <svg className="result-mark" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="19" fill="var(--mark-fill, var(--secondary-fill))" />
        <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3">
          {error ? <>
            <path d="M13.5 13.5 26.5 26.5" pathLength="1" />
            <path d="M26.5 13.5 13.5 26.5" pathLength="1" />
          </> : <path d="M11.5 20.5 17.5 26.5 29 14" pathLength="1" />}
        </g>
      </svg>
      <div id={resultId} className="result-message">
        {error && typeof children === 'string' ? children.replace(/。(?=.)/g, '。\n') : children}
      </div>
      <button className="primary-button" type="button" data-dialog-focus aria-describedby={resultId} onClick={onClose}>
        OK
      </button>
    </Dialog>
  );
}
