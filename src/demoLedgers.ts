import { createBrowserLedger } from './browserLedger';
import { applyCustomerCommand, createCustomerLedger } from './customers';
import type { CustomerLedger } from './customers';
import { customerRepository, customerStorageName } from './customerRepository';
import { shiftMonth } from './reports';
import { applySalesCommand, initialLedger, saleDay } from './sales';
import { salesRepository, salesStorageName } from './salesRepository';

const dayLength = 24 * 60 * 60 * 1000;
const surnames = ['青木', '石井', '上田', '遠藤', '大野', '加藤', '木村', '小林', '斎藤', '佐々木', '佐藤', '鈴木', '田中', '中村', '松本', '山本'];
const nicknames = ['あおい', 'あき', 'かおり', 'けん', 'さくら', 'しおり', 'たろう', 'なお', 'はる', 'ひかる', 'まこと', 'みどり', 'ゆう', 'りん'];

function randomInteger(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function demoDays(now: string) {
  const today = saleDay(now);
  const firstMonth = shiftMonth(today.slice(0, 7), -2);
  const first = Date.parse(`${firstMonth}-01T00:00:00+09:00`);
  const last = Date.parse(now);
  const days = [];
  for (let start = first; start <= last; start += dayLength) {
    const end = Math.min(last, start + dayLength - 1);
    const day = saleDay(new Date(start));
    days.push({
      day,
      isToday: day === today,
      at: (fraction: number) => new Date(start + Math.floor((end - start) * fraction)).toISOString(),
    });
  }
  return days;
}

function demoCustomers(now: string) {
  const days = demoDays(now);
  let ledger: CustomerLedger = createCustomerLedger(days[0].at(0));
  const names = new Set<string>();

  for (const [index, { day, at, isToday }] of days.entries()) {
    const firstOfMonth = day.endsWith('-01');
    const count = index === 0 ? randomInteger(12, 18) : firstOfMonth ? randomInteger(2, 4) : index % 4 === 0 ? randomInteger(1, 3) : 0;
    for (let entry = 0; entry < count; entry++) {
      const firstName = nicknames[randomInteger(0, nicknames.length - 1)];
      const base = surnames[randomInteger(0, surnames.length - 1)] + ' ' + firstName;
      let nickname = base;
      for (let suffix = 2; names.has(nickname); suffix++) nickname = `${base} ${suffix}`;
      names.add(nickname);
      ledger = applyCustomerCommand(ledger, { kind: 'register', nickname }, at(.05));
    }

    const available = [...ledger.customers];
    const visitCount = Math.min(available.length, randomInteger(4, 9));
    const visitors = Array.from({ length: visitCount }, () => available.splice(randomInteger(0, available.length - 1), 1)[0]);
    for (const [visitIndex, { id }] of visitors.entries()) {
      const arrival = .10 + .07 * visitIndex;
      ledger = applyCustomerCommand(ledger, { kind: 'visit', id, visiting: true }, at(arrival));
      if (!isToday || visitIndex < visitCount - 2) {
        ledger = applyCustomerCommand(ledger, { kind: 'visit', id, visiting: false }, at(arrival + .04));
      }
    }
    if (firstOfMonth || index % 3 === 0) {
      const { id } = visitors[0];
      ledger = applyCustomerCommand(ledger, { kind: 'visit', id, visiting: true }, at(.78));
      ledger = applyCustomerCommand(ledger, { kind: 'visit', id, visiting: false }, at(.84));
    }
    for (const { id, balance } of visitors.slice(0, randomInteger(2, 4))) {
      const removing = balance >= 500 && randomInteger(1, 4) === 1;
      const amount = removing
        ? randomInteger(1, Math.min(15, Math.floor(balance / 100))) * 100
        : randomInteger(3, 35) * 100;
      ledger = applyCustomerCommand(ledger, { kind: 'chips', id, direction: removing ? 'remove' : 'add', amount }, at(.9));
    }
  }
  return ledger;
}

function demoSales(now: string) {
  const prices = [[1000, 1500, 2000], [1000, 2000, 3000, 5000], [2000, 2500, 3000], [350, 450, 550, 700, 900, 1200]];
  let ledger = initialLedger;
  for (const [index, { at }] of demoDays(now).entries()) {
    const count = randomInteger(4, 12);
    for (let sale = 0; sale < count; sale++) {
      const type = randomInteger(0, prices.length - 1);
      const options = prices[type];
      ledger = applySalesCommand(ledger, {
        kind: 'record', categoryId: initialLedger.categories[type].id,
        amount: options[randomInteger(0, options.length - 1)], taxed: randomInteger(1, 5) !== 1,
      }, at((sale + 1) / (count + 2)));
    }
    if (index % 5 === 0) {
      ledger = applySalesCommand(ledger, { kind: 'void', id: ledger.sales.at(-1)!.id }, at(.96));
    }
  }
  return ledger;
}

export const demoMode = import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === 'reports';
export const activeCustomerStorageName = demoMode ? `${customerStorageName}.demo` : customerStorageName;
export const activeSalesStorageName = demoMode ? `${salesStorageName}.demo` : salesStorageName;
export const activeCustomerRepository = demoMode
  ? createBrowserLedger(activeCustomerStorageName, demoCustomers, applyCustomerCommand, { persistInitial: true })
  : customerRepository;
export const activeSalesRepository = demoMode
  ? createBrowserLedger(activeSalesStorageName, demoSales, applySalesCommand, { persistInitial: true })
  : salesRepository;
