import { useState } from 'react';
import type { FormEvent } from 'react';
import { Dialog, SuccessDialog } from './Dialog';
import { SalesRuleError } from './sales';
import type { SalesCommand } from './sales';
import type { SalesStore } from './useSalesLedger';

type CategoryView = { kind: 'add' } | { kind: 'retire'; id: number } | { kind: 'saved'; message: string };

export function SalesCategories({ store, back }: { store: SalesStore; back: () => void }) {
  const { ledger, loadFailed, refresh, write } = store;
  const [view, setView] = useState<CategoryView | null>(null);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [returnFocus, setReturnFocus] = useState<number | 'add' | null>(null);
  const categories = ledger?.categories.filter((category) => !category.retired) ?? [];
  const selected = view?.kind === 'retire' ? categories.find(({ id }) => id === view.id) : undefined;
  const focusAdd = returnFocus !== null && !categories.some(({ id }) => id === returnFocus);

  function setPage(next: CategoryView | null) {
    setError('');
    setName('');
    setView(next);
  }

  function close() {
    if (pending) return;
    if (view) setPage(null);
    else back();
  }

  async function save(command: SalesCommand) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await write(command);
      setPage({ kind: 'saved', message: command.kind === 'add-category' ? '区分を追加しました' : '区分の使用を終了しました' });
    } catch (failure) {
      setError(failure instanceof SalesRuleError ? failure.message : '売上区分を保存できませんでした');
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    void save({ kind: 'add-category', name });
  }

  if (view?.kind === 'saved') {
    return <SuccessDialog title="売上区分" onClose={close}>{view.message}</SuccessDialog>;
  }

  if (!view) {
    return (
      <Dialog title="売上区分" onClose={close}>
        {loadFailed && (
          <div className="sales-status" role="alert">
            <p>売上区分を読み込めませんでした</p>
            <button className="secondary-button" type="button" onClick={() => void refresh()}>再読み込み</button>
          </div>
        )}
        {ledger && categories.length === 0 && <p className="sales-status">使用中の区分はありません</p>}
        <ul className="record-list">
          {categories.map(({ id, name: categoryName }) => (
            <li className="category-row" key={id}>
              <span>{categoryName}</span>
              <button
                className="secondary-button category-remove"
                type="button"
                aria-label={`${categoryName}の使用を終了`}
                data-dialog-focus={returnFocus === id && !loadFailed || undefined}
                disabled={loadFailed}
                onClick={() => {
                  setReturnFocus(id);
                  setPage({ kind: 'retire', id });
                }}
              />
            </li>
          ))}
        </ul>
        <div className="dialog-actions">
          <button className="secondary-button" type="button" data-dialog-focus={returnFocus === null || loadFailed || undefined} onClick={back}>戻る</button>
          <button className="primary-button" type="button" data-dialog-focus={focusAdd && !loadFailed || undefined} disabled={!ledger || loadFailed} onClick={() => {
            setReturnFocus('add');
            setPage({ kind: 'add' });
          }}>追加</button>
        </div>
      </Dialog>
    );
  }

  if (view.kind === 'retire' && !selected) {
    return (
      <Dialog key="unavailable" title="売上区分" onClose={close}>
        <p>この区分は使用終了しています</p>
        <div className="dialog-actions">
          <button className="secondary-button" type="button" onClick={close}>戻る</button>
        </div>
      </Dialog>
    );
  }

  if (selected) {
    return (
      <Dialog key="retire" title="区分の使用を終了しますか？" onClose={close} handoff>
        <p>{selected.name}</p>
        {error && <p className="form-note form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="secondary-button" type="button" data-dialog-focus disabled={pending} onClick={close}>戻る</button>
          <button className="primary-button sales-danger" type="button" disabled={pending} onClick={() => void save({ kind: 'retire-category', id: selected.id })}>使用終了</button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog key="add" title="区分を追加" onClose={close}>
      <form onSubmit={submit}>
        <label className="form-field">
          区分名
          <input data-dialog-focus value={name} maxLength={24} disabled={pending} required onChange={(event) => setName(event.target.value)} />
        </label>
        {error && <p className="form-note form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="secondary-button" type="button" disabled={pending} onClick={close}>戻る</button>
          <button className="primary-button" type="submit" disabled={pending || !name.trim()}>保存</button>
        </div>
      </form>
    </Dialog>
  );
}
