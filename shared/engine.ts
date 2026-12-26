// BeforeYouDo calculations. Plain arithmetic, no AI, no database. The server and the screens both use this file.
// Amounts come in as pesos and are worked out in centavos.

export type Vars = {
  money: number; income: number; spending: number; bills: number; debtPay: number; debtLeft: number; cushion: number;
  price: number; month: number; finance: boolean; down: number; rate: number; addon: boolean; term: number; upkeep: number;
  lump: number; put: number; putMonths: number; goal: number; ret: number;
  bonus: number; emergency: number; onceMonth: number;
};
export type VarKey = keyof Vars;
export const MAX_MONTHS = 60;

type Def = { label: string; unit: '₱' | '%' | 'months' | 'month' | 'yes'; group: 'money' | 'buy' | 'pay' | 'grow' | 'once'; max: number; min?: number; int?: boolean; help?: string };
export const VARS: Record<VarKey, Def> = {
  money: { label: 'Money you have now', unit: '₱', group: 'money', max: 1e9, min: -1e9 },
  income: { label: 'Monthly income', unit: '₱', group: 'money', max: 1e9 },
  spending: { label: 'Monthly spending', unit: '₱', group: 'money', max: 1e9, help: 'Everyday spending, without bills and debts' },
  bills: { label: 'Monthly bills', unit: '₱', group: 'money', max: 1e9 },
  debtPay: { label: 'Monthly debt payments', unit: '₱', group: 'money', max: 1e9 },
  debtLeft: { label: 'Debt you still owe', unit: '₱', group: 'money', max: 1e9 },
  cushion: { label: 'Emergency fund target', unit: 'months', group: 'money', max: 24, help: 'How many months of expenses you want to keep' },
  price: { label: 'Price', unit: '₱', group: 'buy', max: 1e9 },
  month: { label: 'Pay after', unit: 'month', group: 'buy', max: MAX_MONTHS, int: true, help: '0 means now' },
  upkeep: { label: 'Extra monthly cost afterwards', unit: '₱', group: 'buy', max: 1e9, help: 'For example fuel, rent or a subscription' },
  finance: { label: 'Pay in installments or with a loan', unit: 'yes', group: 'pay', max: 1 },
  down: { label: 'Down payment', unit: '₱', group: 'pay', max: 1e9 },
  rate: { label: 'Interest per month', unit: '%', group: 'pay', max: 20 },
  addon: { label: 'Interest is charged on the full amount every month (add-on)', unit: 'yes', group: 'pay', max: 1 },
  term: { label: 'Number of monthly payments', unit: 'months', group: 'pay', max: 360, min: 1, int: true },
  lump: { label: 'Set aside now', unit: '₱', group: 'grow', max: 1e9 },
  put: { label: 'Set aside every month', unit: '₱', group: 'grow', max: 1e9 },
  putMonths: { label: 'For how many months', unit: 'months', group: 'grow', max: MAX_MONTHS, int: true, help: '0 means until the goal is reached' },
  goal: { label: 'Goal amount', unit: '₱', group: 'grow', max: 1e9 },
  ret: { label: 'Expected return per year', unit: '%', group: 'grow', max: 100, min: -90 },
  bonus: { label: 'Extra money received once', unit: '₱', group: 'once', max: 1e9 },
  emergency: { label: 'Emergency expense once', unit: '₱', group: 'once', max: 1e9 },
  onceMonth: { label: 'It happens in month', unit: 'month', group: 'once', max: MAX_MONTHS, min: 1, int: true },
};
export const VAR_KEYS = Object.keys(VARS) as VarKey[];
export const DEFAULTS: Vars = { money: 0, income: 0, spending: 0, bills: 0, debtPay: 0, debtLeft: 0, cushion: 3, price: 0, month: 0, finance: false, down: 0, rate: 0, addon: false, term: 12, upkeep: 0, lump: 0, put: 0, putMonths: 0, goal: 0, ret: 0, bonus: 0, emergency: 0, onceMonth: 1 };

const c = (pesos: number) => Math.round(pesos * 100), p = (centavos: number) => Math.round(centavos) / 100;

export type Loan = { amount: number; payment: number; interest: number; total: number; payments: number[] };
// addon: interest is charged on the original amount every month. Otherwise it is charged on what is still owed.
export function loan(amount: number, ratePct: number, term: number, addon: boolean): Loan {
  const P = c(amount), r = ratePct / 100, n = Math.max(1, Math.round(term)), pays: number[] = [];
  if (P <= 0) return { amount: 0, payment: 0, interest: 0, total: 0, payments: [] };
  if (addon || r === 0) {
    const total = P + Math.round(P * r * n), each = Math.round(total / n);
    for (let i = 1, left = total; i <= n; i++) { const x = i === n ? left : Math.min(each, left); pays.push(x); left -= x; }
  } else {
    const each = Math.round(P * r / (1 - (1 + r) ** -n));
    for (let i = 1, left = P; i <= n; i++) { const int = Math.round(left * r), x = i === n ? left + int : Math.min(each, left + int); pays.push(x); left += int - x; }
  }
  const total = pays.reduce((a, b) => a + b, 0);
  return { amount: p(P), payment: p(pays[0]), interest: p(total - P), total: p(total), payments: pays.map(p) };
}

// One month. `cash` is what is in your wallets, `pot` is what you set aside for the goal or investment.
export type Row = { m: number; income: number; spending: number; bills: number; debt: number; loan: number; upkeep: number; paid: number; put: number; once: number; left: number; cash: number; pot: number; total: number; owed: number };

export function project(v: Vars, months = MAX_MONTHS): Row[] {
  const L = v.finance ? loan(Math.max(0, v.price - v.down), v.rate, v.term, v.addon) : null;
  const upfront = v.finance ? Math.min(v.down, v.price) : v.price, growth = (1 + v.ret / 100) ** (1 / 12) - 1;
  let cash = c(v.money), pot = 0, debt = c(v.debtLeft), putIn = 0, reached = false;
  const pays = (L?.payments ?? []).map(c); let owedLoan = 0;
  const rows: Row[] = [];
  for (let m = 0; m <= months; m++) {
    const first = m === 0;
    pot += first ? 0 : Math.round(pot * growth);
    const income = first ? 0 : c(v.income), spending = first ? 0 : c(v.spending), bills = first ? 0 : c(v.bills), debtNow = first ? 0 : Math.min(debt, c(v.debtPay));
    debt -= debtNow;
    const i = m - v.month - 1, loanNow = i >= 0 ? pays[i] ?? 0 : 0;
    owedLoan -= loanNow;
    const paid = m === v.month ? c(upfront) : 0; if (m === v.month) owedLoan = pays.reduce((a, b) => a + b, 0);
    const upkeep = m > v.month ? c(v.upkeep) : 0, once = !first && m === v.onceMonth ? c(v.bonus) - c(v.emergency) : 0;
    let put = 0;
    if (first) put = c(v.lump); else if (!reached && (v.putMonths === 0 || m <= v.putMonths)) put = c(v.put);
    if (v.goal > 0) { put = Math.min(put, Math.max(0, c(v.goal) - pot)); if (pot + put >= c(v.goal)) reached = true; }
    pot += put; putIn += put;
    const left = income - spending - bills - debtNow - loanNow - upkeep;
    cash += left + once - paid - put;
    rows.push({ m, income: p(income), spending: p(spending), bills: p(bills), debt: p(debtNow), loan: p(loanNow), upkeep: p(upkeep), paid: p(paid), put: p(put), once: p(once), left: p(left), cash: p(cash), pot: p(pot), total: p(cash + pot), owed: p(debt + owedLoan) });
  }
  return rows;
}

export type Level = 'low' | 'medium' | 'high';
export type Flag = { level: Level; text: string };
export type Result = {
  horizon: number;
  upfront: number;            // paid on the day of the decision
  payment: number;            // monthly installment
  totalCost: number;          // price plus interest, over the whole term
  interest: number;
  monthlyImpact: number;      // extra taken from each month: installment, upkeep and money set aside
  monthlyLeft: number;        // what remains in the tightest month
  shareLeft: number;          // that, as a part of income
  after: number;              // cash right after paying
  lowest: number; lowestMonth: number;
  safest: number;             // lowest cash after subtracting everything still owed
  shortBy: number;            // how far below zero it goes
  cushionMonths: number;      // months of expenses the lowest cash would cover
  end: Row;                   // position at the end of the comparison period
  doneMonth: number;          // month the item is yours, or the goal is reached. -1 if it never happens within 5 years
  paidOffMonth: number;       // month the last installment is paid
  flexibility: 'Good' | 'Tight' | 'Very tight' | 'None';
  risk: Level; riskScore: number; flags: Flag[];
};

const peso = (n: number) => (n < 0 ? '−\u2060₱' : '₱') + Math.abs(n).toLocaleString('en-PH', { minimumFractionDigits: Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 });
export const money = peso;
export const whole = (n: number) => peso(Math.round(n));
export const months = (n: number) => n === 1 ? '1 month' : `${n} months`;

// Long enough to include every payment, at least a year, at most five years. All scenarios of a decision share it.
export const horizonOf = (list: Vars[]) => Math.min(MAX_MONTHS, Math.max(12, ...list.map(v => (v.price > 0 || v.upkeep > 0 ? v.month + (v.finance ? v.term : 0) : 0)), ...list.map(v => v.putMonths || (v.goal > 0 && v.put > 0 ? Math.ceil(v.goal / v.put) : 0))));

export function evaluate(v: Vars, horizon = horizonOf([v])): Result {
  const all = project(v), rows = all.slice(0, horizon + 1), buys = v.price > 0, L = v.finance ? loan(Math.max(0, v.price - v.down), v.rate, v.term, v.addon) : null;
  const low = rows.reduce((a, b) => b.cash < a.cash ? b : a), need = v.spending + v.bills + v.debtPay;
  const kept = (r: Row) => r.left - r.put, tight = rows.slice(1).reduce((a, b) => kept(b) < kept(a) ? b : a);
  const monthlyLeft = p(c(kept(tight))), shareLeft = v.income > 0 ? monthlyLeft / v.income : monthlyLeft > 0 ? 1 : 0;
  const payment = L?.payment ?? 0, cushionMonths = need > 0 ? Math.max(0, low.cash) / need : low.cash > 0 ? 99 : 0;
  const paidOff = L && L.payments.length ? v.month + L.payments.length : 0;
  const doneMonth = v.goal > 0 ? all.findIndex(r => r.pot >= v.goal) : buys || v.upkeep > 0 ? v.month : v.lump > 0 ? 0 : v.put > 0 ? v.putMonths : 0;

  const flags: Flag[] = [], debtShare = v.income > 0 ? (payment + v.debtPay) / v.income : payment > 0 ? 1 : 0;
  if (low.cash < 0) flags.push({ level: 'high', text: `Your money runs out ${low.m === 0 ? 'right away' : `by month ${rows.find(r => r.cash < 0)!.m}`}. At the lowest point you are ${peso(-low.cash)} short.` });
  if (monthlyLeft < 0) flags.push({ level: 'high', text: `In the tightest month you spend ${peso(-monthlyLeft)} more than you earn.` });
  else if (shareLeft < .1) flags.push({ level: 'medium', text: `Only ${peso(monthlyLeft)} is left in the tightest month, so small surprises would hurt.` });
  if (low.cash >= 0 && cushionMonths < v.cushion) flags.push({ level: 'medium', text: `Your money drops to ${peso(low.cash)}, about ${cushionMonths.toFixed(1)} months of expenses. Your target is ${v.cushion}.` });
  if (payment > 0 && debtShare > .4) flags.push({ level: 'high', text: `Debt and installments would take ${Math.round(debtShare * 100)}% of your income.` });
  else if (payment > 0 && debtShare > .3) flags.push({ level: 'medium', text: `Debt and installments would take ${Math.round(debtShare * 100)}% of your income.` });
  if (paidOff > 24) flags.push({ level: 'medium', text: `You are committed to payments for ${months(paidOff - v.month)}.` });
  if (v.ret !== 0 && (v.lump > 0 || v.put > 0)) flags.push({ level: 'medium', text: 'Investment returns are not guaranteed. You could also lose money.' });
  if (v.goal > 0 && doneMonth < 0) flags.push({ level: 'medium', text: 'The goal is not reached within 5 years.' });
  // One serious warning always outweighs any number of smaller ones
  const W = { low: 0, medium: 1, high: 100 };
  flags.sort((a, b) => W[b.level] - W[a.level]);
  const riskScore = flags.reduce((s, f) => s + W[f.level], 0);

  return {
    horizon, upfront: buys ? (v.finance ? Math.min(v.down, v.price) : v.price) : v.lump, payment,
    totalCost: buys ? p(c(v.price) + c(L?.interest ?? 0)) : 0, interest: L?.interest ?? 0,
    monthlyImpact: p(c(payment) + c(v.upkeep) + c(v.put)), monthlyLeft, shareLeft,
    after: all[Math.min(v.month, MAX_MONTHS)].cash, lowest: low.cash, lowestMonth: low.m, safest: p(Math.min(...rows.map(r => c(r.cash) - c(r.owed)))), shortBy: Math.max(0, -low.cash), cushionMonths,
    end: rows[rows.length - 1], doneMonth, paidOffMonth: paidOff,
    flexibility: monthlyLeft < 0 ? 'None' : shareLeft < .1 ? 'Very tight' : shareLeft < .2 ? 'Tight' : 'Good',
    risk: flags.some(f => f.level === 'high') ? 'high' : flags.some(f => f.level === 'medium') ? 'medium' : 'low', riskScore, flags,
  };
}

// First month the price can be paid in full while cash stays at or above `floor` for the next year. -1 if not within 5 years.
export function earliest(v: Vars, floor = 0): number {
  for (let m = 0; m <= MAX_MONTHS; m++) {
    const rows = project({ ...v, finance: false, month: m }, Math.min(MAX_MONTHS, m + 12));
    if (rows.slice(m).every(r => r.cash >= floor)) return m;
  }
  return -1;
}

// How far one number can move before money runs out within the period. null: it already runs out, or it takes more than the limit.
export function breakingPoint(v: Vars, key: 'income' | 'spending' | 'price', horizon: number): number | null {
  const sign = key === 'income' ? -1 : 1, ok = (d: number) => project({ ...v, [key]: Math.max(0, v[key] + sign * d) }, horizon).every(r => r.cash >= 0);
  const top = key === 'income' ? v.income : Math.max(v[key], 1) * 3;
  if (!ok(0) || ok(top)) return null;
  let a = 0, b = top;
  while (b - a > 1) { const mid = (a + b) / 2; if (ok(mid)) a = mid; else b = mid; }
  return Math.floor(a);
}
