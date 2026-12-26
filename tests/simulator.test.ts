import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { actions } from '../server/actions.ts';
import { budgetContext } from '../server/context.ts';
import { db } from '../server/db.ts';
import { importWorkbook } from '../server/import-sheet.ts';
import { evaluateAll, explain, generate, insights, resolve, type Category, type Decision } from '../shared/decisions.ts';
import { breakingPoint, DEFAULTS, earliest, evaluate, loan, project, type Vars } from '../shared/engine.ts';
import { freshDb, sample } from './helpers.ts';

const V = (x: Partial<Vars>): Vars => ({ ...DEFAULTS, ...x });
const laptop = V({ money: 30000, income: 20000, spending: 12000, price: 60000 });   // the example from the project brief
let n = 0; const newId = () => 'scenario' + ++n;
const decision = (x: Partial<Decision> = {}): Decision => ({ id: 'decision1', title: 'Laptop', description: '', category: 'purchase', priority: 'safe', timeline: null, source: 'custom', base: { money: 30000, income: 20000, spending: 12000, price: 60000, rate: 3, down: 10000, term: 12 }, guesses: ['rate'], scenarios: [], ...x });
const made = (x: Partial<Decision> = {}) => { const d = decision(x); d.scenarios = generate(d, newId); return d; };

test('laptop example: buying now is 30,000 short, and month 4 is the first affordable month', () => {
  const r = evaluate(laptop);
  assert.equal(r.after, -30000); assert.equal(r.risk, 'high'); assert.equal(earliest(laptop), 4);
  assert.equal(project({ ...laptop, month: 3 })[3].cash, -6000); assert.equal(project({ ...laptop, month: 4 })[4].cash, 2000);
});
test('loan on the remaining balance matches the standard formula', () => {
  const l = loan(50000, 3, 12, false);
  assert.equal(l.payment, 5023.1); assert.ok(Math.abs(l.total - 60277.25) < 0.2); assert.equal(l.payments.length, 12);
  assert.equal(Math.round(l.payments.reduce((a, b) => a + b) * 100), Math.round(l.total * 100));
});
test('add-on interest, zero interest and uneven centavos', () => {
  assert.deepEqual([loan(12000, 2, 12, true).total, loan(12000, 2, 12, true).payment], [14880, 1240]);
  const z = loan(100, 0, 3, false); assert.deepEqual(z.payments, [33.33, 33.33, 33.34]); assert.equal(z.interest, 0);
});
test('every projection balances: money moves, it never appears or vanishes', () => {
  const v = V({ money: 5000.55, income: 9000.1, spending: 3000.33, bills: 500, debtPay: 700, debtLeft: 1500, price: 8000, finance: true, down: 1000, rate: 2, term: 7, month: 2, upkeep: 100, lump: 300, put: 200, goal: 1000, bonus: 50, emergency: 900, onceMonth: 3 });
  const rows = project(v), s = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + Math.round(f(r) * 100), 0), L = loan(7000, 2, 7, false);
  assert.equal(Math.round(rows[60].total * 100), 500055 + s(r => r.income) - s(r => r.spending) - s(r => r.bills) - s(r => r.debt) - s(r => r.loan) - s(r => r.upkeep) - s(r => r.paid) + s(r => r.once));
  assert.equal(s(r => r.debt), 150000); assert.equal(s(r => r.loan), Math.round(L.total * 100)); assert.equal(rows[60].pot, 1000); assert.equal(rows[60].owed, 0); assert.equal(rows[2].owed, L.total + 100);
});
test('yearly return compounds to exactly one year of growth', () => assert.equal(project(V({ money: 10000, lump: 10000, ret: 6 }))[12].pot, 10600));
test('breaking point is where money really runs out', () => {
  const v = { ...laptop, month: 5 }, x = breakingPoint(v, 'income', 12)!;
  assert.ok(project({ ...v, income: v.income - x }, 12).every(r => r.cash >= 0)); assert.ok(project({ ...v, income: v.income - x - 2 }, 12).some(r => r.cash < 0));
});
test('every category gives three or four complete scenarios', () => {
  for (const category of ['purchase', 'savings', 'investment', 'loan', 'education', 'travel', 'housing', 'emergency', 'other'] as Category[]) {
    const d = made({ category, base: { ...decision().base, goal: category === 'savings' ? 60000 : 0, price: category === 'savings' ? 0 : 60000 } }), items = evaluateAll(d);
    assert.ok(items.length >= 3 && items.length <= 4, category);
    for (const { s, v, r } of items) { const e = explain(d, s, v, r), text = JSON.stringify([e, insights(d, items)]); assert.ok(e.summary && e.pros.length && e.cons.length && e.consider.length, category + ' ' + s.title); assert.doesNotMatch(text, /NaN|undefined|Infinity/); }
  }
});
test('a guess is always named as an assumption', () => {
  const d = made(), it = evaluateAll(d).find(x => x.v.finance)!;
  assert.match(explain(d, it.s, it.v, it.r).assumptions.join(), /placeholder, not a quote/);
});
test('a branch keeps its parent’s numbers and follows its changes', () => {
  const d = made(), wait = d.scenarios[1]; d.scenarios.push({ id: 'branch-one', parent: wait.id, title: 'Less income', note: '', vars: { income: 15000 }, guesses: [], made: 'me' }, { id: 'branch-two', parent: 'branch-one', title: 'And a bonus', note: '', vars: { bonus: 10000 }, guesses: [], made: 'me' });
  const v = resolve(d, d.scenarios.at(-1)!); assert.deepEqual([v.month, v.income, v.bonus, v.price], [3, 15000, 10000, 60000]);
  wait.vars.month = 5; assert.equal(resolve(d, d.scenarios.at(-1)!).month, 5);
});
test('the best match never recommends running out of money', () => {
  const d = made({ priority: 'soon' }), items = evaluateAll(d), m = insights(d, items)[0], it = items.find(x => x.s.id === m.scenario);
  if (it) assert.ok(it.r.lowest >= 0); else assert.match(m.title, /No scenario/);
});

test('“keep my money safe” counts what you would still owe, so a loan does not look like free cash', () => {
  const d = made(); d.scenarios.push({ id: 'second-hand', parent: null, title: 'Second-hand', note: '', vars: { price: 25000 }, guesses: [], made: 'me' });
  assert.equal(insights(d, evaluateAll(d))[0].scenario, 'second-hand');
});

test('running out of money is always the highest risk', () => {
  const d = made({ base: { ...decision().base, down: 0 } }), i = insights(d, evaluateAll(d)).find(x => x.key === 'risk')!;
  assert.equal(i.scenario, d.scenarios[0].id); assert.match(i.text, /30,000 short/);
});

let token = '';
beforeEach(() => { freshDb(); token = actions.signUp('me.1', 'secret12', 'Me').token; importWorkbook(sample(), {}); });
const budgetTables = ['accounts', 'transactions', 'savings', 'debts', 'bills', 'budgets', 'holdings', 'settings', 'meta'];
const dump = () => JSON.stringify(budgetTables.map(t => db().prepare(`SELECT * FROM ${t}`).all()));

test('context uses full months, bills list and debts', () => {
  const c = budgetContext('2026-12-20');
  assert.deepEqual(c.months, ['2026-11']); assert.deepEqual([c.facts.income.value, c.facts.wallets.value, c.facts.bills.value, c.facts.debtPay.value, c.facts.debtLeft.value], [1500.25, 1329.85, 900, 50.1, 449.9]);
  assert.match(c.notes[0], /only one full month/);
});
test('simulating never changes the real budget', () => {
  const before = dump(), d = made(), { updated } = actions.simSave(token, d, null);
  actions.simContext(token); actions.simList(token); actions.simGet(token, d.id); actions.simSave(token, { ...d, title: 'New' }, updated); actions.simDelete(token, d.id);
  assert.equal(dump(), before); assert.equal((db().prepare('SELECT COUNT(*) n FROM scenarios').get() as { n: number }).n, 0);
});
test('saved simulations come back the same, with results from the server', () => {
  const d = made(); actions.simSave(token, d, null); const g = actions.simGet(token, d.id);
  assert.deepEqual(g.scenarios.map(({ updated, ...s }) => s), d.scenarios); assert.deepEqual(g.base, d.base);
  assert.equal(JSON.parse((db().prepare('SELECT result FROM scenarios ORDER BY position').get() as { result: string }).result).after, -30000);
});
test('bad input, old tabs and missing logins are refused', () => {
  const d = made(); actions.simSave(token, d, null);
  assert.throws(() => actions.simSave(token, d, 'old'), /CONFLICT/); assert.throws(() => actions.simSave(token, { ...d, id: 'another1', base: { ...d.base, income: -5 } }, null), /between/);
  assert.throws(() => actions.simSave(token, { ...d, id: 'another1', scenarios: [{ ...d.scenarios[0], parent: 'missing1' }] }, null), /fit together/);
  for (const f of [actions.simContext, actions.simList, actions.simGet, actions.simSave, actions.simDelete, actions.simApplyOptions, actions.simApply]) assert.throws(() => (f as (t: string) => unknown)('nope'), /AUTH/);
});
test('adding to the real budget needs matching data, happens once, and adds one expense', () => {
  const d = made(); actions.simSave(token, d, null); const o = actions.simApplyOptions(token), w = { type: 'expense', amount: 100.5, account: 'Cash', category: 'Purchases', date: o.today, name: 'Laptop' }, s = d.scenarios[0].id;
  assert.throws(() => actions.simApply(token, d.id, s, w, 'old'), /changed a moment ago/); assert.throws(() => actions.simApply(token, d.id, s, { ...w, amount: 9999 }, o.ver), /enough money/);
  actions.simApply(token, d.id, s, w, o.ver); const b = actions.getData(token);
  assert.equal(b.tx.length, 4); assert.equal(b.accounts[0].a, 1229.35); assert.equal(b.tx[0].nt, 'Pay & bonus');
  assert.throws(() => actions.simApply(token, d.id, s, w, b.ver), /already added/);
});
test('adding a savings goal keeps the other settings', () => {
  const d = made(); actions.simSave(token, d, null); const o = actions.simApplyOptions(token);
  actions.simApply(token, d.id, d.scenarios[1].id, { type: 'goal', amount: 60000, name: 'Laptop', by: '2027-03-01' }, o.ver); const b = actions.getData(token);
  assert.equal(b.goals.at(-1).n, 'Laptop'); assert.equal(b.pay.daily, 645); assert.equal(b.prefs.setup, 1);
});
