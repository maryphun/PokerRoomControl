import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatBalance } from './customers';
import type { CustomerLedger } from './customers';
import { LedgerPane } from './LedgerPane';
import { aggregateReport, firstReportDay, previousMonthComparison, reportPeriod, reportRange, shiftMonth } from './reports';
import type { ReportMetric } from './reports';
import { saleDay, yen } from './sales';
import type { SalesLedger } from './sales';
import { useValueMotion } from './useValueMotion';

const metrics: { id: ReportMetric; label: string; unit?: 'people' | 'chips' }[] = [
  { id: 'visitors', label: '来店客数', unit: 'people' },
  { id: 'newCustomers', label: '新規登録', unit: 'people' },
  { id: 'repeatCustomers', label: 'リピーター', unit: 'people' },
  { id: 'sales', label: '月間売上' },
  { id: 'balance', label: '預かり残高', unit: 'chips' },
  { id: 'average', label: '平均残高', unit: 'chips' },
];

function metricValue(id: ReportMetric, value: bigint | null) {
  if (value === null) return '—';
  return id === 'sales' ? yen(value) : formatBalance.format(value);
}

function comparisonValue(comparison: ReturnType<typeof previousMonthComparison>) {
  if (!comparison) return '—';
  const { trend, percent } = comparison;
  if (trend && percent === 0n) return trend === 'up' ? '1%未満の増加' : '1%未満の減少';
  const sign = trend === 'up' ? '+' : trend === 'down' ? '-' : '';
  return `${sign}${formatBalance.format(percent)}%`;
}

export function ReportsView({ customers, sales, chipName, loadFailed, retry }: {
  customers: CustomerLedger | null;
  sales: SalesLedger | null;
  chipName: string;
  loadFailed: boolean;
  retry: () => void;
}) {
  const [today, setToday] = useState(() => saleDay());
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const previousButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const focusAfterMove = useRef<HTMLButtonElement | null>(null);
  const currentMonth = today.slice(0, 7);
  const month = selectedMonth ?? currentMonth;
  const monthLabel = useValueMotion<HTMLSpanElement>(month, 'x');
  const firstDay = useMemo(() => firstReportDay(customers, sales), [customers, sales]);
  const earliestMonth = firstDay?.slice(0, 7) ?? currentMonth;
  const previousMonth = shiftMonth(month, -1);
  const selectedPeriod = reportPeriod(month, today);
  const previousPeriod = reportPeriod(previousMonth, today);
  const selected = aggregateReport(selectedPeriod, customers, sales, firstDay);
  const previous = aggregateReport(previousPeriod, customers, sales, firstDay);
  const [year, monthNumber] = month.split('-').map(Number);
  const started = customers ? saleDay(customers.startedAt) : null;
  const partialPeriod = started && [selectedPeriod, previousPeriod].some(({ start, end }) => start < started && started <= end);
  const loading = !loadFailed && (!customers || !sales);

  useEffect(() => {
    const updateDay = () => setToday(saleDay());
    const timer = window.setInterval(updateDay, 30_000);
    window.addEventListener('focus', updateDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', updateDay);
    };
  }, []);

  useLayoutEffect(() => {
    focusAfterMove.current?.focus();
    focusAfterMove.current = null;
  }, [month]);

  function move(offset: number) {
    const nextMonth = shiftMonth(month, offset);
    if (nextMonth < earliestMonth || nextMonth > currentMonth) return;
    if (offset < 0 && nextMonth === earliestMonth) focusAfterMove.current = nextButton.current;
    if (offset > 0 && nextMonth === currentMonth) focusAfterMove.current = previousButton.current;
    setSelectedMonth(nextMonth === currentMonth ? null : nextMonth);
  }

  return (
    <>
      <div className="report-month" role="group" aria-label="表示する月">
        <button ref={previousButton} className="secondary-button report-month-button" type="button" aria-label="前の月" disabled={month <= earliestMonth} onClick={() => move(-1)} />
        <span ref={monthLabel} role="status">{year}年{monthNumber}月</span>
        <button ref={nextButton} className="secondary-button report-month-button" type="button" aria-label="次の月" disabled={month >= currentMonth} onClick={() => move(1)} />
      </div>
      <LedgerPane label="月別集計" resetKey={month} busy={loading}>
        {loadFailed && (
          <div className="sales-status" role="alert">
            <p>集計データを読み込めませんでした</p>
            <button className="secondary-button" type="button" onClick={retry}>再読み込み</button>
          </div>
        )}
        <div className="report-sheet">
          <div className="report-periods">
            <span>{reportRange(selectedPeriod)}</span>
            <span>前月 {reportRange(previousPeriod)}</span>
          </div>
          <table className="report-table" aria-label="月別比較">
            <tbody>
              {metrics.map(({ id, label, unit }) => {
                const current = selected[id];
                const prior = previous[id];
                const comparison = previousMonthComparison(current, prior);
                const trend = comparison?.trend;
                return (
                  <tr key={id}>
                    <th scope="row">{label}</th>
                    <td>
                      <div className="report-value">
                        {metricValue(id, current)}
                        {current !== null && unit && <> <span className="report-unit">{unit === 'people' ? '名' : chipName}</span></>}
                      </div>
                      <small className="report-comparison">
                        <span>前月 {metricValue(id, prior)}</span>
                        <span className="report-trend" data-trend={trend}>
                          前月比 <b>{comparisonValue(comparison)}</b>
                        </span>
                      </small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {partialPeriod && <p className="report-note">顧客集計は {Number(started.slice(5, 7))}/{Number(started.slice(8, 10))} から</p>}
      </LedgerPane>
    </>
  );
}
