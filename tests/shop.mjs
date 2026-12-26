// Run against a disposable local Wrangler D1 database, never the remote shop.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

const port = Number(process.env.TEST_PORT || 8787);
const origin = 'http://127.0.0.1:' + port;
const url = origin + '/api/shop';
const read = async () => (await fetch(url)).json();
const post = (revision, command, id = randomUUID(), source = origin) => fetch(url, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: source },
  body: JSON.stringify({ revision, command, id }),
});

test('shared shop ledger, conflicts, validation, and local-only clock', async () => {
  let shop = await read();
  const save = async command => {
    const response = await post(shop.revision, command);
    assert.equal(response.status, 200);
    const next = await response.json();
    assert.equal(next.revision, shop.revision + 1);
    shop = next;
  };
  assert.equal((await fetch(url + '?since=' + shop.revision)).status, 204);
  const initial = shop.customers.customers.length;
  const register = { kind: 'register', nickname: '動作確認' };
  assert.equal((await post(shop.revision, register, randomUUID(), 'https://example.invalid')).status, 403);
  await save(register);
  const id = shop.customers.customers.at(-1).id;
  assert.equal(id, initial);
  await save({ kind: 'visit', id, visiting: true });
  assert.equal(shop.customers.visits.at(-1).customerId, id);
  const key = randomUUID();
  const rev = shop.revision;
  const deposit = { kind: 'chips', direction: 'add', id, amount: 1000 };
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await post(rev, deposit, key);
    assert.equal(result.status, 200);
    shop = await result.json();
    assert.equal(shop.customers.customers.at(-1).balance, 1000);
    assert.equal(shop.revision, rev + 1);
  }
  const rename = { kind: 'rename', id, original: register.nickname, nickname: '  変更後  ' };
  const before = structuredClone(shop.customers);
  await save(rename);
  before.customers.at(-1).nickname = '変更後';
  assert.deepEqual(shop.customers, before);
  assert.deepEqual((await read()).customers, before);
  for (const bad of [rename, { ...rename, original: '変更後', nickname: '　' },
    { ...rename, original: '変更後', nickname: '名'.repeat(41) }, { ...rename, id: id + 1 }]) {
    assert.equal((await post(shop.revision, bad)).status, 400);
  }
  const remove = amount => ({ ...deposit, direction: 'remove', amount });
  for (const bad of [remove(-1), remove(0), remove(1.5), remove(1001), { ...deposit, direction: 'bad' }]) {
    assert.equal((await post(shop.revision, bad)).status, 400);
  }
  const results = await Promise.all([800, 500].map(amount => post(shop.revision, remove(amount))));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const after = await read();
  assert.equal(after.customers.balanceChanges.length, shop.customers.balanceChanges.length + 1);
  assert.equal(after.customers.customers.at(-1).balance, results[0].ok ? 200 : 500);
  assert.equal(after.customers.balanceChanges.at(-1).previousBalance, 1000);
  shop = after;
  await save({ kind: 'visit', id, visiting: false });
  await save({ kind: 'settings', shopName: '確認店舗', chipName: '枚' });
  await save({ kind: 'preset', preset: { ...shop.presets[0], stack: 12000 } });
  await save({ kind: 'record', categoryId: 1, amount: 1100, taxed: true });
  assert.equal(shop.sales.sales.at(-1).tax, 110);
  await save({ kind: 'void', id: shop.sales.sales.at(-1).id });
  assert.ok(shop.sales.sales.at(-1).voidedAt);
  assert.equal('run' in shop, false);
  assert.deepEqual(await read(), shop);
});
