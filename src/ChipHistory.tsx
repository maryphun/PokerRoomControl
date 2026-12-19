import { useMemo, useState } from 'react';
import { CustomerSearch } from './CustomerSearch';
import { customerCode, formatBalance, matchesCustomer } from './customers';
import type { CustomerLedger } from './customers';
import { LedgerPane } from './LedgerPane';
import { saleDateLabel, saleDay, saleTime } from './sales';

export function ChipHistory({ ledger, chipName, loadFailed, retry }: {
  ledger: CustomerLedger | null;
  chipName: string;
  loadFailed: boolean;
  retry: () => void;
}) {
  const [query, setQuery] = useState('');
  const [date, setDate] = useState('');
  const customers = useMemo(() => new Map(ledger?.customers.map(customer => [customer.id, customer])), [ledger]);
  const entries = useMemo(() => (ledger?.balanceChanges ?? [])
    .map((change, index) => ({ ...change, index, day: saleDay(change.recordedAt), time: saleTime(change.recordedAt) }))
    .reverse()
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)), [ledger]);
  const matches = useMemo(() => new Set(ledger?.customers
    .filter(customer => matchesCustomer(customer, query)).map(customer => customer.id)), [ledger, query]);
  const rows = entries.filter(entry => (!date || entry.day === date) && (!query || matches.has(entry.customerId)));

  return (
    <>
      <div className="page-heading">
        <h1 id="page-title">履歴</h1>
        <div className="history-filter">
          <label className="sales-date">
            <span aria-hidden="true">{date ? date.replaceAll('-', '/') : '日付'}</span>
            <span className="sales-calendar" aria-hidden="true" />
            <input type="date" aria-label="取引日" lang="ja" value={date}
              onChange={event => setDate(event.currentTarget.value)}
              onClick={event => {
                try { event.currentTarget.showPicker?.(); } catch { /* Native date control handles the tap. */ }
              }} />
          </label>
          {date && <button className="secondary-button" type="button" aria-label="日付を解除"
            onClick={() => setDate('')}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg></button>}
        </div>
      </div>
      <CustomerSearch query={query} onChange={setQuery} />
      <LedgerPane label="チップ履歴" resetKey={`${date}:${query}`} busy={!ledger && !loadFailed}>
        {loadFailed && (
          <div className="sales-status" role="alert">
            <p>履歴を読み込めませんでした</p>
            <button className="secondary-button" type="button" onClick={retry}>再読み込み</button>
          </div>
        )}
        {!loadFailed && ledger && !rows.length && (query || date) && <p className="sales-status" role="status">該当する履歴はありません</p>}
        {rows.length > 0 && (
          <ul className="record-list record-list--outlined history-list">
            {rows.map(({ index, customerId, previousBalance, balance, recordedAt, day, time }, position) => {
              const customer = customers.get(customerId);
              const delta = balance - previousBalance;
              return (
                <li key={index}>
                  {day !== rows[position - 1]?.day && <h2 className="history-day">{saleDateLabel(day)}</h2>}
                  <div className="record-row">
                    <span className="record-identity">
                      <span className="record-name">{customer?.nickname ?? customerCode(customerId)}
                        {customer && <span className="honorific">さん</span>}
                      </span>
                      <span className="record-meta record-meta-value">
                        {customer && <span>{customerCode(customerId)}</span>}
                        <time dateTime={recordedAt}>{time}</time>
                      </span>
                    </span>
                    <span className="history-amount">
                      <strong className="record-amount" data-withdrawal={delta < 0 || undefined}>
                        {delta < 0 ? '−' : '+'}{formatBalance.format(Math.abs(delta))} <small>{chipName}</small>
                      </strong>
                      <span className="record-meta-value">
                        {formatBalance.format(previousBalance)} → {formatBalance.format(balance)}
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </LedgerPane>
    </>
  );
}
