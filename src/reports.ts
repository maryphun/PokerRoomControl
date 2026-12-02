import type { CustomerLedger } from './customers';
import { saleDay } from './sales';
import type { SalesLedger } from './sales';

export type ReportMetric = 'visitors' | 'newCustomers' | 'repeatCustomers' | 'sales' | 'balance' | 'average';
export type ReportPeriod = { start: string; end: string };
export type ReportValues = Record<ReportMetric, bigint | null>;

export function shiftMonth(month: string, offset: number) {
  const [year, index] = month.split('-').map(Number);
  return new Date(Date.UTC(year, index - 1 + offset, 1)).toISOString().slice(0, 7);
}

export function reportPeriod(month: string, today: string): ReportPeriod {
  const [year, index] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, index, 0)).getUTCDate();
  const monthEnd = `${month}-${lastDay}`;
  return { start: `${month}-01`, end: today < monthEnd ? today : monthEnd };
}

export function reportRange({ start, end }: ReportPeriod) {
  const shortDay = (value: string) => {
    const [, month, day] = value.split('-').map(Number);
    return `${month}/${day}`;
  };
  return start === end ? shortDay(start) : `${shortDay(start)}〜${shortDay(end)}`;
}

export function firstReportDay(customers: CustomerLedger | null, sales: SalesLedger | null) {
  let first = customers ? saleDay(customers.startedAt) : null;
  for (const sale of sales?.sales ?? []) {
    const day = saleDay(sale.recordedAt);
    if (first === null || day < first) first = day;
  }
  return first;
}

function roundDivision(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / 2n) / denominator;
}

export function previousMonthComparison(current: bigint | null, previous: bigint | null) {
  if (current === null || previous === null || previous === 0n) return null;
  const difference = current - previous;
  const magnitude = difference < 0n ? -difference : difference;
  return {
    trend: difference === 0n ? undefined : difference > 0n ? 'up' : 'down',
    percent: roundDivision(magnitude * 100n, previous),
  } as const;
}

export function aggregateReport(
  period: ReportPeriod,
  customers: CustomerLedger | null,
  sales: SalesLedger | null,
  firstDay: string | null,
): ReportValues {
  const { start, end } = period;
  const values: ReportValues = { visitors: null, newCustomers: null, repeatCustomers: null, sales: null, balance: null, average: null };
  if (sales && firstDay && firstDay <= end) {
    values.sales = sales.sales.reduce((total, sale) => {
      if (sale.voidedAt) return total;
      const day = saleDay(sale.recordedAt);
      return day >= start && day <= end ? total + BigInt(sale.amount) + BigInt(sale.tax) : total;
    }, 0n);
  }

  if (!customers || saleDay(customers.startedAt) > end) return values;

  // The built-in sample customers have no registration timestamp.
  const registered = new Set<number>();
  let newCustomers = 0;
  for (const customer of customers.customers) {
    if (!customer.registeredAt) continue;
    const day = saleDay(customer.registeredAt);
    if (day > end) continue;
    registered.add(customer.id);
    if (day >= start) newCustomers++;
  }
  values.newCustomers = BigInt(newCustomers);

  const visits = new Map<number, number>();
  for (const visit of customers.visits) {
    if (!visit.visiting || visit.undoneAt || !registered.has(visit.customerId)) continue;
    const day = saleDay(visit.recordedAt);
    if (day >= start && day <= end) visits.set(visit.customerId, (visits.get(visit.customerId) ?? 0) + 1);
  }
  values.visitors = BigInt(visits.size);
  values.repeatCustomers = BigInt([...visits.values()].filter((count) => count >= 2).length);

  const latest = new Map<number, CustomerLedger['balanceChanges'][number]>();
  for (const change of customers.balanceChanges) {
    if (!registered.has(change.customerId) || saleDay(change.recordedAt) > end) continue;
    const previous = latest.get(change.customerId);
    if (!previous || change.recordedAt >= previous.recordedAt) latest.set(change.customerId, change);
  }
  let total = 0n;
  let positive = 0n;
  for (const { balance } of latest.values()) {
    if (balance <= 0) continue;
    total += BigInt(balance);
    positive += 1n;
  }
  values.balance = total;
  if (positive > 0n) values.average = roundDivision(total, positive);
  return values;
}
