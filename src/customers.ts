export interface Customer {
  id: number;
  nickname: string;
  balance: number;
  visiting: boolean;
  registeredAt?: string;
  visitRevision?: number;
}

export type ChipDirection = 'add' | 'remove';
type VisitEvent = { id: number; customerId: number; visiting: boolean; recordedAt: string; undoneAt: string | null };
type BalanceEvent = { customerId: number; previousBalance: number; balance: number; recordedAt: string };
export type CustomerLedger = {
  startedAt: string;
  customers: Customer[];
  visits: VisitEvent[];
  balanceChanges: BalanceEvent[];
};
export type CustomerCommand =
  | { kind: 'register'; nickname: string }
  | { kind: 'rename'; id: number; original: string; nickname: string }
  | { kind: 'visit'; id: number; visiting: boolean }
  | { kind: 'undo-visit'; id: number; eventId: number }
  | { kind: 'chips'; id: number; direction: ChipDirection; amount: number };

export const formatBalance = new Intl.NumberFormat('ja-JP');

export function balanceAfterChipChange(balance: number, direction: ChipDirection, amount: number) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;

  const next = direction === 'add' ? balance + amount : balance - amount;
  return Number.isSafeInteger(next) && next >= 0 ? next : null;
}

export function createCustomerLedger(now: string): CustomerLedger {
  return { startedAt: now, customers: [], visits: [], balanceChanges: [] };
}

const legacySampleNames = ['たろう', 'みどり', 'ケン', 'あき', 'さくら'];

export function removeLegacySampleCustomers(ledger: CustomerLedger): CustomerLedger {
  const sampleIds = new Set(ledger.customers
    .filter(({ id, nickname, registeredAt }) => registeredAt === undefined && nickname === legacySampleNames[id])
    .map(({ id }) => id));
  if (sampleIds.size === 0) return ledger;

  return {
    ...ledger,
    customers: ledger.customers.filter(({ id }) => !sampleIds.has(id)),
    visits: ledger.visits.filter(({ customerId }) => !sampleIds.has(customerId)),
    balanceChanges: ledger.balanceChanges.filter(({ customerId }) => !sampleIds.has(customerId)),
  };
}

export class CustomerRuleError extends Error {}

function checkedNickname(input: string) {
  const nickname = input.trim();
  if (!nickname || nickname.length > 40) throw new CustomerRuleError('ニックネームを確認してください');
  return nickname;
}

export function applyCustomerCommand(ledger: CustomerLedger, command: CustomerCommand, now: string): CustomerLedger {
  const { customers, visits, balanceChanges } = ledger;
  if (command.kind === 'register') {
    const nickname = checkedNickname(command.nickname);
    const customer: Customer = {
      id: (customers.at(-1)?.id ?? -1) + 1, nickname, balance: 0, visiting: false, registeredAt: now,
    };
    return { ...ledger, customers: [...customers, customer] };
  }

  const customer = customers.find(({ id }) => id === command.id);
  if (!customer) throw new CustomerRuleError('お客様が見つかりません');
  const updateCustomer = (changes: Partial<Customer>) => customers.map((item) => (
    item.id === customer.id ? { ...item, ...changes } : item
  ));

  if (command.kind === 'rename') {
    if (customer.nickname !== command.original) {
      throw new CustomerRuleError('ニックネームが変更されています。編集を開き直してください。');
    }
    return { ...ledger, customers: updateCustomer({ nickname: checkedNickname(command.nickname) }) };
  }

  if (command.kind === 'visit') {
    if (customer.visiting === command.visiting) throw new CustomerRuleError('来店状況はすでに更新されています');
    const id = (visits.at(-1)?.id ?? 0) + 1;
    return {
      ...ledger,
      customers: updateCustomer({ visiting: command.visiting, visitRevision: id }),
      visits: [...visits, { id, customerId: customer.id, visiting: command.visiting, recordedAt: now, undoneAt: null }],
    };
  }
  if (command.kind === 'undo-visit') {
    const event = visits.find(({ id }) => id === command.eventId);
    if (!event || event.undoneAt || event.customerId !== customer.id || customer.visitRevision !== event.id) {
      throw new CustomerRuleError('来店状況が更新されたため取り消せません');
    }
    return {
      ...ledger,
      customers: updateCustomer({ visiting: !event.visiting }),
      visits: visits.map((item) => item.id === event.id ? { ...item, undoneAt: now } : item),
    };
  }

  const balance = balanceAfterChipChange(customer.balance, command.direction, command.amount);
  if (balance === null) throw new CustomerRuleError('残高が更新されました。金額を確認してください');
  return {
    ...ledger,
    customers: updateCustomer({ balance }),
    balanceChanges: [...balanceChanges, { customerId: customer.id, balance, previousBalance: customer.balance, recordedAt: now }],
  };
}

export function customerCode(id: number) {
  return String(id).padStart(4, '0');
}

function normalizeSearch(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('ja').trim();
}

export function sameNickname(left: string, right: string) {
  return normalizeSearch(left) === normalizeSearch(right);
}

export function matchesCustomer(customer: Customer, input: string) {
  const query = normalizeSearch(input);
  if (normalizeSearch(customer.nickname).includes(query)) return true;

  return /^\d+$/.test(query) && customerCode(customer.id) === query.padStart(4, '0');
}
