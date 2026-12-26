import { applyCustomerCommand, CustomerRuleError } from '../src/customers';
import type { Customer, CustomerLedger } from '../src/customers';
import { applySalesCommand } from '../src/sales';
import type { Sale, SalesCategory } from '../src/sales';
import type { Shop, ShopCommand, ShopSettings } from '../src/shop';
import { staleMessage } from '../src/shop';
import type { TournamentPreset } from '../src/tournaments';

const version = 'SELECT COALESCE(MAX(revision),0) AS revision FROM shop_changes';

export async function changed(db: D1Database, since: string | null) {
  return since === null || String(await db.prepare(version).first('revision')) !== since;
}

// Read every part at the same commit so reports and balances agree.
export async function snapshot(db: D1Database): Promise<Shop> {
  const sql = [
    version,
    'SELECT shop_name AS shopName, chip_name AS chipName, started_at AS startedAt FROM shop_settings WHERE id=1',
    'SELECT id,nickname,registered_at AS registeredAt,balance,visiting,visit_revision AS visitRevision FROM customers ORDER BY id',
    'SELECT id,customer_id AS customerId,visiting,recorded_at AS recordedAt,undone_at AS undoneAt FROM visits ORDER BY id',
    'SELECT customer_id AS customerId,previous_balance AS previousBalance,balance,recorded_at AS recordedAt FROM chip_transactions ORDER BY id',
    'SELECT id,name,retired FROM sales_categories ORDER BY id',
    'SELECT id,category_id AS categoryId,category_name AS categoryName,amount,tax,tax_rate AS taxRate,recorded_at AS recordedAt,voided_at AS voidedAt FROM sales ORDER BY id',
    'SELECT id,name,stack,levels FROM tournament_presets ORDER BY id',
  ];
  const results = await db.batch(sql.map(query => db.prepare(query)));
  const rows = <T>(index: number) => results[index].results as T[];
  const { startedAt, ...settings } = rows<ShopSettings & { startedAt: string }>(1)[0];
  return {
    revision: rows<{ revision: number }>(0)[0].revision,
    settings,
    customers: {
      startedAt,
      customers: rows<Customer>(2).map(c => ({ ...c, visiting: Boolean(c.visiting), visitRevision: c.visitRevision ?? undefined })),
      visits: rows<CustomerLedger['visits'][number]>(3).map(v => ({ ...v, visiting: Boolean(v.visiting) })),
      balanceChanges: rows<CustomerLedger['balanceChanges'][number]>(4),
    },
    sales: {
      categories: rows<SalesCategory>(5).map(c => ({ ...c, retired: Boolean(c.retired) })),
      sales: rows<Sale>(6),
    },
    presets: rows<Omit<TournamentPreset, 'levels'> & { levels: string }>(7).map(p => ({ ...p, levels: JSON.parse(p.levels) })),
  };
}

export class Conflict extends Error {
  constructor() { super(staleMessage); }
}

export async function commit(db: D1Database, revision: number, id: string, command: ShopCommand) {
  const shop = await snapshot(db);
  if (shop.revision !== revision) {
    if (shop.revision === revision + 1 && await db.prepare(
      'SELECT 1 FROM shop_changes WHERE revision=? AND request_id=?'
    ).bind(shop.revision, id).first()) return shop;
    throw new Conflict();
  }
  const now = new Date().toISOString();
  // The unique next revision acts as a compare-and-swap. Two requests that
  // read the same state cannot both commit, even on separate Workers.
  const writes = [db.prepare('INSERT INTO shop_changes VALUES (?,?,?,?)')
    .bind(++shop.revision, id, command.kind, now)];
  const add = (sql: string, ...args: (string | number)[]) => writes.push(db.prepare(sql).bind(...args));
  switch (command.kind) {
    case 'register':
    case 'rename':
    case 'visit':
    case 'chips': {
      shop.customers = applyCustomerCommand(shop.customers, command, now);
      if (command.kind === 'register') {
        const c = shop.customers.customers.at(-1)!;
        add('INSERT INTO customers(id,nickname,registered_at) VALUES(?,?,?)', c.id, c.nickname, now);
      } else if (command.kind === 'rename') {
        add('UPDATE customers SET nickname=? WHERE id=?', command.nickname.trim(), command.id);
      } else if (command.kind === 'visit') {
        const v = shop.customers.visits.at(-1)!;
        add('INSERT INTO visits(id,customer_id,visiting,recorded_at) VALUES(?,?,?,?)', v.id, v.customerId, +v.visiting, now);
        add('UPDATE customers SET visiting=?,visit_revision=? WHERE id=?', +v.visiting, v.id, v.customerId);
      } else {
        const c = shop.customers.balanceChanges.at(-1)!;
        add('INSERT INTO chip_transactions(customer_id,previous_balance,balance,recorded_at) VALUES(?,?,?,?)',
          c.customerId, c.previousBalance, c.balance, now);
        add('UPDATE customers SET balance=? WHERE id=?', c.balance, c.customerId);
      }
      break;
    }
    case 'undo-visit':
      throw new CustomerRuleError('無効な操作です');
    case 'settings':
      shop.settings = { shopName: command.shopName.trim(), chipName: command.chipName.trim() };
      add('UPDATE shop_settings SET shop_name=?,chip_name=? WHERE id=1', shop.settings.shopName, shop.settings.chipName);
      break;
    case 'preset': {
      const preset = command.preset;
      const index = shop.presets.findIndex(p => p.id === preset.id);
      if (index < 0 && preset.id !== (shop.presets.at(-1)?.id ?? 0) + 1) throw new Conflict();
      if (shop.presets.some(p => p.id !== preset.id && p.name.normalize('NFKC') === preset.name.normalize('NFKC'))) {
        throw new CustomerRuleError('同じプリセット名があります');
      }
      if (index < 0) shop.presets.push(preset);
      else shop.presets[index] = preset;
      add(`INSERT INTO tournament_presets(id,name,stack,levels) VALUES(?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET name=excluded.name,stack=excluded.stack,levels=excluded.levels`,
        preset.id, preset.name, preset.stack, JSON.stringify(preset.levels));
      break;
    }
    default: {
      shop.sales = applySalesCommand(shop.sales, command, now);
      if (command.kind === 'record') {
        const s = shop.sales.sales.at(-1)!;
        add('INSERT INTO sales(id,category_id,category_name,amount,tax,tax_rate,recorded_at) VALUES(?,?,?,?,?,?,?)',
          s.id, s.categoryId, s.categoryName, s.amount, s.tax, s.taxRate, now);
      } else if (command.kind === 'add-category') {
        const c = shop.sales.categories.at(-1)!;
        add('INSERT INTO sales_categories(id,name) VALUES(?,?)', c.id, c.name);
      } else if (command.kind === 'retire-category') {
        add('UPDATE sales_categories SET retired=1 WHERE id=?', command.id);
      } else {
        add('UPDATE sales SET voided_at=? WHERE id=? AND voided_at IS NULL', now, command.id);
      }
    }
  }
  try {
    await db.batch(writes);
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed: shop_changes.')) throw new Conflict();
    throw error;
  }
  return shop;
}
