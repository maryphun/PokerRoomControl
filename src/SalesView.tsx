import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';
import { Dialog, SuccessDialog } from './Dialog';
import { LedgerPane } from './LedgerPane';
import { saleAmounts, saleDateLabel, saleDay, SalesRuleError, saleTime, yen } from './sales';
import type { Sale, SalesCategory } from './sales';
import type { SalesStore } from './useSalesLedger';

function SaleEntry({ categories, close, save }: {
  categories: SalesCategory[];
  close: () => void;
  save: (categoryId: number, amount: number, taxed: boolean) => Promise<void>;
}) {
  const [category, setCategory] = useState('');
  const [input, setInput] = useState('');
  const [taxed, setTaxed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const categoryField = useId();
  const digits = input.normalize('NFKC').trim();
  const amounts = /^\d+$/.test(digits) ? saleAmounts(Number(digits), taxed) : null;
  const categoryId = categories.find(({ id }) => String(id) === category)?.id;
  const cancel = () => { if (!pending) close(); };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !amounts || categoryId === undefined) return;
    setPending(true);
    setError('');
    try {
      await save(categoryId, amounts.amount, taxed);
    } catch (failure) {
      setError(failure instanceof SalesRuleError ? failure.message : '売上を保存できませんでした');
      setPending(false);
    }
  }

  return (
    <Dialog title="売上を追加" onClose={cancel}>
      <form onSubmit={submit}>
        <div className="form-field">
          <label htmlFor={categoryField}>区分</label>
          <select id={categoryField} value={categoryId === undefined ? '' : category} onChange={(event) => setCategory(event.target.value)} data-dialog-focus disabled={pending} required>
            <option value="" disabled>選択</option>
            {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <label className="form-field">
          金額（円）
          <input inputMode="numeric" value={input} onChange={(event) => setInput(event.target.value)} disabled={pending} required />
        </label>
        <label className="sales-tax">
          <input type="checkbox" checked={taxed} onChange={(event) => setTaxed(event.target.checked)} disabled={pending} />
          課税 10%
        </label>
        <div className="sales-entry-total" aria-live="polite">
          <span>合計{taxed && amounts && <small>税 {yen(amounts.tax)}</small>}</span>
          <strong>{yen(amounts?.total ?? 0)}</strong>
        </div>
        {error && <p className="form-note form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="secondary-button" type="button" disabled={pending} onClick={cancel}>閉じる</button>
          <button className="primary-button" type="submit" disabled={pending || !amounts || categoryId === undefined}>保存</button>
        </div>
      </form>
    </Dialog>
  );
}

export function SalesView({ store }: { store: SalesStore }) {
  const { ledger, loadFailed, refresh, write } = store;
  const [today, setToday] = useState(() => saleDay());
  const [date, setDate] = useState<string | null>(null);
  const [lastRecordedId, setLastRecordedId] = useState<number | undefined>();
  const [adding, setAdding] = useState(false);
  const [saleId, setSaleId] = useState<number | null>(null);
  const [confirmingVoid, setConfirmingVoid] = useState(false);
  const [voidError, setVoidError] = useState(false);
  const [voidPending, setVoidPending] = useState(false);
  const [result, setResult] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const updateDay = () => setToday(saleDay());
    const timer = window.setInterval(updateDay, 30_000);
    window.addEventListener('focus', updateDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', updateDay);
    };
  }, []);

  const selectedDay = date ?? today;
  const daySales = ledger?.sales.filter((sale) => saleDay(sale.recordedAt) === selectedDay).reverse() ?? [];
  const total = daySales.reduce((sum, sale) => sale.voidedAt ? sum : sum + BigInt(sale.amount) + BigInt(sale.tax), 0n);
  const categories = ledger?.categories.filter((category) => !category.retired) ?? [];
  const selectedSale = ledger?.sales.find((item) => item.id === saleId);
  const dialogOpen = adding || Boolean(selectedSale || result);

  useLayoutEffect(() => {
    if (dialogOpen || !trigger.current) return;
    const button = trigger.current;
    trigger.current = null;
    (button.isConnected && !button.disabled ? button : addButton.current?.disabled ? dateInput.current : addButton.current)?.focus();
  }, [dialogOpen]);

  function openSale(sale: Sale, event: MouseEvent<HTMLButtonElement>) {
    trigger.current = event.currentTarget;
    setSaleId(sale.id);
  }

  function closeDetails() {
    if (voidPending) return;
    setVoidError(false);
    if (confirmingVoid) setConfirmingVoid(false);
    else setSaleId(null);
  }

  async function recordSale(categoryId: number, amount: number, taxed: boolean) {
    const saved = await write({ kind: 'record', categoryId, amount, taxed });
    const recordedSale = saved.sales.at(-1);
    const recordedDay = saleDay(recordedSale?.recordedAt);
    const currentDay = saleDay();
    setToday(currentDay);
    setDate(recordedDay === currentDay ? null : recordedDay);
    setLastRecordedId(recordedSale?.id);
    setAdding(false);
    setResult('売上を保存しました');
  }

  async function voidSale() {
    if (!selectedSale || voidPending) return;
    setVoidPending(true);
    setVoidError(false);
    try {
      await write({ kind: 'void', id: selectedSale.id });
      setSaleId(null);
      setConfirmingVoid(false);
      setResult('売上を取り消しました');
    } catch {
      setVoidError(true);
    } finally {
      setVoidPending(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1 id="page-title">売上</h1>
        <button ref={addButton} className="primary-button" type="button" disabled={!categories.length || loadFailed} onClick={(event) => {
          trigger.current = event.currentTarget;
          setAdding(true);
        }}>＋売上</button>
      </div>
      <div className="sales-summary">
        <label className="sales-date">
          <span aria-hidden="true">{saleDateLabel(selectedDay)}</span>
          <span className="sales-calendar" aria-hidden="true" />
          <input ref={dateInput} type="date" lang="ja" aria-label="売上日" value={selectedDay} max={today} required onClick={(event) => {
            try { event.currentTarget.showPicker?.(); } catch { /* Use the browser's native picker. */ }
          }} onChange={(event) => {
            const nextDay = event.currentTarget.value;
            if (nextDay && nextDay <= today) setDate(nextDay === today ? null : nextDay);
          }} />
        </label>
        <div className="sales-total"><span>売上合計</span><strong>{ledger ? yen(total) : '—'}</strong></div>
      </div>
      <LedgerPane label="売上履歴" resetKey={`${selectedDay}:${lastRecordedId ?? ''}`} busy={!ledger && !loadFailed}>
        {ledger && !loadFailed && !categories.length && <p className="sales-status">設定で売上区分を追加してください</p>}
        {loadFailed && (
          <div className="sales-status" role="alert">
            <p>売上を読み込めませんでした</p>
            <button className="secondary-button" type="button" onClick={() => void refresh()}>再読み込み</button>
          </div>
        )}
        {ledger && daySales.length === 0 && <p className="sales-status">売上はありません</p>}
        {daySales.length > 0 && (
          <>
            <div className="ledger-amount-heading" aria-hidden="true">金額</div>
            <ul className="record-list record-list--outlined">
              {daySales.map((sale) => (
                <li key={sale.id}>
                  <button className="record-row sales-row" data-voided={sale.voidedAt ? true : undefined} type="button" onClick={(event) => openSale(sale, event)}>
                    <span className="record-identity">
                      <span className="record-name">{sale.categoryName}</span>
                      <time className="record-meta-value" dateTime={sale.recordedAt}>{saleTime(sale.recordedAt)}</time>
                      {sale.voidedAt && <span className="visually-hidden">取消済み</span>}
                    </span>
                    <strong className="record-amount">{yen(sale.amount + sale.tax)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </LedgerPane>
      {result && <SuccessDialog title="売上" onClose={() => setResult('')}>{result}</SuccessDialog>}
      {adding && <SaleEntry categories={categories} close={() => setAdding(false)} save={recordSale} />}
      {selectedSale && (
        <Dialog
          key={confirmingVoid ? 'void' : 'details'}
          title={confirmingVoid ? '売上を取り消しますか？' : selectedSale.categoryName}
          onClose={closeDetails}
          handoff={confirmingVoid}
          variant={confirmingVoid ? undefined : 'record-detail-dialog'}
        >
          <dl className="customer-details sales-detail">
            {confirmingVoid && <div><dt>区分</dt><dd>{selectedSale.categoryName}</dd></div>}
            <div><dt>日時</dt><dd><time dateTime={selectedSale.recordedAt}>{saleDay(selectedSale.recordedAt)} {saleTime(selectedSale.recordedAt)}</time></dd></div>
            <div><dt>金額</dt><dd>{yen(selectedSale.amount)}</dd></div>
            <div><dt>{selectedSale.taxRate ? '税（10%）' : '税'}</dt><dd>{yen(selectedSale.tax)}</dd></div>
            <div><dt>合計</dt><dd><strong>{yen(selectedSale.amount + selectedSale.tax)}</strong></dd></div>
            {selectedSale.voidedAt && <div><dt>取消日時</dt><dd><time dateTime={selectedSale.voidedAt}>{saleDay(selectedSale.voidedAt)} {saleTime(selectedSale.voidedAt)}</time></dd></div>}
          </dl>
          {voidError && <p className="form-note form-error" role="alert">売上を取り消せませんでした</p>}
          <div className="dialog-actions">
            <button className="secondary-button" type="button" data-dialog-focus disabled={voidPending} onClick={closeDetails}>{confirmingVoid ? '戻る' : '閉じる'}</button>
            {!selectedSale.voidedAt && (
              <button className="primary-button sales-danger" type="button" disabled={voidPending} onClick={() => {
                if (confirmingVoid) void voidSale();
                else setConfirmingVoid(true);
              }}>{confirmingVoid ? '取り消す' : '取消'}</button>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
