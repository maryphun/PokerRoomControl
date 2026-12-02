import { formatBalance } from './customers';

export type SalesCategory = { id: number; name: string; retired: boolean };
export type Sale = {
  id: number;
  categoryId: number;
  categoryName: string;
  amount: number;
  tax: number;
  taxRate: 0 | 10;
  recordedAt: string;
  voidedAt: string | null;
};
export type SalesLedger = { categories: SalesCategory[]; sales: Sale[] };
export type SalesCommand =
  | { kind: 'record'; categoryId: number; amount: number; taxed: boolean }
  | { kind: 'void'; id: number }
  | { kind: 'add-category'; name: string }
  | { kind: 'retire-category'; id: number };

export const initialLedger: SalesLedger = {
  categories: ['入場料', 'チップ購入', 'トナメ参加費', '飲食'].map((name, index) => ({
    id: index + 1, name, retired: false,
  })),
  sales: [],
};
const japanDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
});
const japanTime = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function saleDay(date: Date | string = new Date()) {
  return japanDay.format(typeof date === 'string' ? new Date(date) : date);
}

export function saleTime(date: string) {
  return japanTime.format(new Date(date));
}

export function saleDateLabel(day: string) {
  const [year, month, date] = day.split('-').map(Number);
  return `${year}年${month}月${date}日`;
}

export function yen(amount: number | bigint) {
  return `¥${formatBalance.format(amount)}`;
}

export function saleAmounts(amount: number, taxed: boolean) {
  if (!Number.isSafeInteger(amount) || amount < 1) return null;
  const tax = taxed ? Math.floor(amount / 10) : 0;
  const total = amount + tax;
  return Number.isSafeInteger(total) ? { amount, tax, total } : null;
}

export class SalesRuleError extends Error {}

export function applySalesCommand(ledger: SalesLedger, command: SalesCommand, now: string): SalesLedger {
  const { categories, sales } = ledger;
  switch (command.kind) {
    case 'record': {
      const category = categories.find((item) => item.id === command.categoryId && !item.retired);
      const amounts = saleAmounts(command.amount, command.taxed);
      if (!category) throw new SalesRuleError('売上区分を選び直してください');
      if (!amounts) throw new SalesRuleError('金額を確認してください');
      const sale: Sale = {
        id: (sales.at(-1)?.id ?? 0) + 1,
        categoryId: category.id,
        categoryName: category.name,
        amount: amounts.amount,
        tax: amounts.tax,
        taxRate: command.taxed ? 10 : 0,
        recordedAt: now,
        voidedAt: null,
      };
      return { categories, sales: [...sales, sale] };
    }
    case 'void':
      return { categories, sales: sales.map((sale) => (
        sale.id === command.id && !sale.voidedAt ? { ...sale, voidedAt: now } : sale
      )) };
    case 'retire-category':
      return { sales, categories: categories.map((item) => (
        item.id === command.id ? { ...item, retired: true } : item
      )) };
    case 'add-category': {
      const name = command.name.trim();
      if (!name || name.length > 24) throw new SalesRuleError('区分名は24文字以内で入力してください');
      if (categories.some((item) => !item.retired && item.name.normalize('NFKC') === name.normalize('NFKC'))) {
        throw new SalesRuleError('同じ区分名があります');
      }
      return { sales, categories: [...categories, { id: (categories.at(-1)?.id ?? 0) + 1, name, retired: false }] };
    }
  }
}
