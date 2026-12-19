import { useRef, useState } from 'react';
import { Dialog } from './Dialog';
import { shiftMonth } from './reports';
import { saleDateLabel, saleDay } from './sales';
import { useValueMotion } from './useValueMotion';

export function HistoryDateFilter({ date, onChange }: { date: string; onChange: (day: string) => void }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [month, setMonth] = useState<string | null>(null);
  const today = saleDay();
  const monthLabel = useValueMotion<HTMLSpanElement>(month, 'x');

  function open() {
    trigger.current?.focus({ preventScroll: true });
    setMonth((date || saleDay()).slice(0, 7));
  }

  const close = () => setMonth(null);

  function choose(day: string) {
    onChange(day);
    if (!month) trigger.current?.focus({ preventScroll: true });
    close();
  }

  const clear = () => choose('');
  const [year, monthNumber] = (month ?? today).split('-').map(Number);
  const startColumn = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 1;
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  return (
    <>
      <div className="history-filter">
        <button type="button" className="sales-date" aria-haspopup="dialog" ref={trigger}
          aria-label={date ? `取引日 ${saleDateLabel(date)}` : '取引日'}
          onClick={open}>
          <span>{date ? date.replaceAll('-', '/') : '日付'}</span>
          <span className="sales-calendar" aria-hidden="true" />
        </button>
        {date && (
          <button className="secondary-button" type="button" aria-label="日付を解除" onClick={clear}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      {month && (
        <Dialog title="取引日" variant="history-calendar" onClose={close} focusTitle>
          <div className="report-month">
            <button type="button" className="secondary-button report-month-button" aria-label="前の月"
              onClick={() => setMonth(shiftMonth(month, -1))} />
            <span ref={monthLabel} role="status">{year}年{monthNumber}月</span>
            <button type="button" className="secondary-button report-month-button" aria-label="次の月"
              onClick={() => setMonth(shiftMonth(month, 1))} />
          </div>
          <div className="history-days">
            {Array.from('日月火水木金土', label => <span key={label} aria-hidden="true">{label}</span>)}
            {Array.from({ length: days }, (_, index) => {
              const day = `${month}-${String(index + 1).padStart(2, '0')}`;
              return (
                <button type="button" key={day} aria-label={saleDateLabel(day)}
                  aria-current={day === today ? 'date' : undefined} aria-pressed={day === date}
                  style={index === 0 ? { gridColumnStart: startColumn } : undefined}
                  onClick={() => choose(day)}>
                  {index + 1}
                </button>
              );
            })}
          </div>
          <div className="dialog-actions">
            <button type="button" className="secondary-button" onClick={clear}>リセット</button>
            <button type="button" className="secondary-button" onClick={close}>閉じる</button>
            <button type="button" className="primary-button" onClick={() => choose(saleDay())}>今日</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
