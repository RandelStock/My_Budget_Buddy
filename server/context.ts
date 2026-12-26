import { readBudget } from './budget.ts';
import { localDate } from './util.ts';

export type Fact = { value: number; how: string; guess?: boolean };
export type Context = {
  date: string; months: string[]; facts: { wallets: Fact; saved: Fact; income: Fact; spending: Fact; bills: Fact; debtPay: Fact; debtLeft: Fact };
  extraIncome: number; top: { name: string; perMonth: number }[]; budgets: { name: string; limit: number; perMonth: number }[]; goals: { name: string; target: number; saved: number }[]; notes: string[];
};
const r2 = (n: number) => Math.round(n * 100) / 100;
const sum = <T>(l: T[], f: (x: T) => number) => r2(l.reduce((s, x) => s + f(x), 0));
const name = (ym: string) => new Date(ym + '-01T00:00:00').toLocaleString('en-US', { month: 'long', year: 'numeric' });
const perMonth = (freq: string) => /week/i.test(freq) ? 52 / 12 : /quarter/i.test(freq) ? 1 / 3 : /year|annual/i.test(freq) ? 1 / 12 : 1;

// Reads your real budget and explains where every number came from. It never writes anything.
export function budgetContext(today = localDate()): Context {
  const b = readBudget(), cur = today.slice(0, 7), notes: string[] = [];
  const past = b.tx.filter(t => t.d <= today), first = past.map(t => t.d).sort()[0] ?? '';
  // Full months only, newest three. The first month counts if records start within its first week.
  const start = first && +first.slice(8) > 7 ? first.slice(0, 7) : '';
  let months = [...new Set(past.map(t => t.d.slice(0, 7)))].filter(m => m < cur && m !== start).sort().slice(-3), partial = false;
  if (!months.length && past.length) { months = [past.some(t => t.d.startsWith(cur)) ? cur : start]; partial = true; }
  const n = Math.max(1, months.length), tx = past.filter(t => months.includes(t.d.slice(0, 7))), avg = (f: (t: (typeof tx)[number]) => boolean, v = (t: (typeof tx)[number]) => t.a as number) => r2(sum(tx.filter(f), v) / n);
  const isBill = (t: (typeof tx)[number]) => t.ty === 'Expense' && (/^B\d/.test(t.ref ?? '') || t.cat === 'Bills');
  const span = !months.length ? 'No records yet' : partial ? `Only part of ${name(months[0])} so far` : months.length === 1 ? `From ${name(months[0])}` : `Average of ${months.map(name).join(', ')}`;
  if (partial) notes.push('There is no full month of records yet, so the monthly numbers are incomplete. Please correct them.');
  else if (months.length === 1) notes.push(`You have only one full month of records (${name(months[0])}). If it was unusual, change the numbers.`);

  const cats = new Map<string, number>(); tx.filter(t => t.ty === 'Expense' && !isBill(t)).forEach(t => cats.set(t.cat, (cats.get(t.cat) ?? 0) + t.a));
  const debtLeft = sum(b.debts, d => Math.max(0, d.a - d.paid)), debtPay = avg(t => t.ty === 'DebtPay'), extraIncome = avg(t => t.ty === 'Income' && !!t.un);
  if (extraIncome > 0) notes.push(`Unplanned income (about ₱${extraIncome.toLocaleString('en-PH')} a month) is left out, because it may not come again.`);
  if (debtLeft > 0 && debtPay === 0) notes.push('You owe money but made no debt payments in that time. Enter what you plan to pay each month.');
  return {
    date: today, months, extraIncome, notes,
    facts: {
      wallets: { value: sum(b.accounts, a => a.a), how: 'All your wallets today' },
      saved: { value: sum(b.sav, s => s.a), how: 'What you put in your savings goals' },
      income: { value: avg(t => t.ty === 'Income' && !t.un), how: `${span}, regular income only`, guess: partial || !months.length },
      spending: { value: r2(avg(t => t.ty === 'Expense' && !isBill(t)) + avg(t => t.ty === 'Transfer', t => t.fee ?? 0)), how: `${span}, without bills and debts`, guess: partial || !months.length },
      bills: { value: sum(b.bills, x => x.a * perMonth(x.freq)), how: 'Your bills list, per month' },
      debtPay: { value: debtPay, how: `${span}, debt payments`, guess: partial || !months.length },
      debtLeft: { value: debtLeft, how: 'Your debts list, minus what you paid' },
    },
    top: [...cats].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => ({ name: k, perMonth: r2(v / n) })),
    budgets: Object.entries(b.budget).map(([k, limit]) => ({ name: k, limit: limit as number, perMonth: r2((cats.get(k) ?? 0) / n) })),
    goals: ((b.goals ?? []) as { n: string; t: number }[]).map(g => ({ name: g.n, target: g.t || 0, saved: sum(b.sav.filter(s => s.g === g.n), s => s.a) })),
  };
}
