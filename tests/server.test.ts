import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { actions } from '../server/actions.ts';
import { buildPrices } from '../server/buyers.ts';
import { freshDb } from './helpers.ts';

let token = '', code = '';
beforeEach(() => { freshDb(); ({ token, code } = actions.signUp('me.1', 'secret12', 'Me')); });
const acc = (id: number, n: string, open = 0) => ({ id, t: 'Cash', n, open });
const tx = (id: number, ty: string, a: number, x = {}) => ({ id, d: '2026-12-01', ty, cat: 'Food', ac: 'A', a, ...x });

test('wallet balances follow the sheet formula to the centavo', () => {
  actions.saveAll(token, { accounts: [acc(1, 'A', 0.1), acc(2, 'B')], tx: [tx(1, 'Income', 0.2), tx(2, 'Expense', 0.05), tx(3, 'Transfer', 0.1, { to: 'B', fee: 0.01 }), tx(4, 'DebtIn', 5), tx(5, 'DebtPay', 1.11)], sav: [{ id: 1, d: '2026-12-01', a: 2, g: '', ac: 'A' }] }, null);
  assert.deepEqual(actions.getData(token).accounts.map(a => a.a), [2.03, 0.1]);
});
test('debt payments are linked by debt', () => {
  actions.saveAll(token, { debts: [{ id: 7, w: 'Tita', a: 100.5 }], tx: [tx(1, 'DebtPay', 40.25, { cat: 'Tita' })] }, null);
  assert.equal(actions.getData(token).debts[0].paid, 40.25);
});
test('sending one section leaves the others alone', () => {
  actions.saveAll(token, { accounts: [acc(1, 'A')], budget: { Food: 10 } }, null);
  actions.saveAll(token, { tx: [tx(1, 'Income', 5)] }, null);
  const d = actions.getData(token); assert.equal(d.accounts.length, 1); assert.equal(d.budget.Food, 10);
});
test('an old screen cannot overwrite newer data', () => {
  const v = actions.getVer(token); actions.saveAll(token, { tx: [tx(1, 'Income', 5)] }, v);
  assert.throws(() => actions.saveAll(token, { tx: [] }, v), /CONFLICT/); assert.equal(actions.getData(token).tx.length, 1);
});
test('a bad record cancels the whole save', () => {
  assert.throws(() => actions.saveAll(token, { accounts: [acc(1, 'A')], tx: [tx(1, 'Income', 5, { d: 'soon' })] }, null), /date/);
  assert.equal(actions.getData(token).accounts.length, 0);
});
test('data needs a login, and there is only one owner', () => {
  assert.throws(() => actions.getData('nope'), /AUTH/); assert.throws(() => actions.savePhoto('', 'p', ''), /AUTH/);
  assert.throws(() => actions.signUp('other', 'secret12', ''), /already has its owner/);
});
test('passwords, recovery codes and the wrong-try limit', () => {
  const r = actions.resetWithCode('me.1', code.toLowerCase(), 'another1');
  assert.throws(() => actions.getData(token), /AUTH/); assert.throws(() => actions.resetWithCode('me.1', code, 'x23456'), /don’t match/);
  actions.changePassword(r.token, 'another1', 'third123'); assert.ok(actions.logIn('ME.1', 'third123').token);
  for (let i = 0; i < 5; i++) assert.throws(() => actions.logIn('me.1', 'bad'), /Wrong/);
  assert.throws(() => actions.logIn('me.1', 'third123'), /Too many/);
  delete (globalThis as { __bbFails?: unknown }).__bbFails;
});
test('buyer prices use the median, and skip cancelled offers', () => {
  const L = [['Tracker'], ['Date Collected', 'Pet Name', 'Variant', 'Unit Price (PHP)', 'Transaction Status'], ['2026-12-01', 'Cat', 'FR', 100, 'Completed'], ['2026-12-02', 'Cat', 'FR', '₱120', 'Open'], ['2026-12-03', 'Cat', 'FR', 900, 'Cancelled'], ['2026-12-03', 'Cat', 'FR', 140, 'Open']];
  const r = buildPrices(L, [['Pet Name', 'Variant', 'EB', 'Pots'], ['Cat', 'FR', 5, 10]], 20);
  assert.deepEqual([r.items[0].med, r.items[0].obs, r.items[0].bench, r.items[0].done, r.typ], [120, 3, 200, 1, 0.6]);
});
