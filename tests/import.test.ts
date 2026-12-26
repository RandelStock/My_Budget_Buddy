import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { readBudget } from '../server/budget.ts';
import { importWorkbook } from '../server/import-sheet.ts';
import { freshDb, sample, serial } from './helpers.ts';

beforeEach(freshDb);

test('imports my tabs only, with matching balances', () => {
  const r = importWorkbook(sample()), b = readBudget();
  assert.equal(b.accounts.length, 1);
  assert.equal(b.accounts[0].a, 1329.85);
  assert.equal(b.debts[0].paid, 50.1);
  assert.equal(b.tx[0].nt, 'Pay & bonus');
  assert.equal(b.budget.Food, 2000);
  assert.ok(r.checks.every(c => c.sheet === c.app));
});
test('fixes dates that the sheet showed a day early, before and after the US clock change', () => {
  importWorkbook(sample());
  assert.deepEqual(readBudget().tx.map(t => t.d), ['2026-11-02', '2026-10-25', '2026-11-05']);
  assert.equal(readBudget().bills[0].dd, '2027-01-05');
});
test('stops when dates fit no known time zone', () => {
  assert.throws(() => importWorkbook(sample({ Transactions: [['ID'], ['T001', serial('2026-11-01T03:00:00'), 'Income', 'Job', 'Cash', null, 1]] })), /day off/);
});
test('imports nothing if a balance differs from the sheet', () => {
  assert.throws(() => importWorkbook(sample({ Accounts: [['ID'], ['A001', 'Cash', 'Cash', 'Cash', 100, 1329.85]] })), /don’t match/);
  assert.equal(readBudget().accounts.length, 0);
});
test('never overwrites by accident, and backs up when asked to replace', () => {
  importWorkbook(sample());
  assert.throws(() => importWorkbook(sample()), /already has records/);
  assert.ok(existsSync(importWorkbook(sample(), { replace: true }).backup));
});
test('a check-only run saves nothing', () => { importWorkbook(sample(), { dryRun: true }); assert.equal(readBudget().tx.length, 0); });
