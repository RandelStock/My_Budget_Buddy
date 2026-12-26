// Turns a decision into scenarios, and results into plain words. Rules only, no AI: every number comes from engine.ts.
import { breakingPoint, DEFAULTS, earliest, evaluate, horizonOf, money, months, project, VARS, whole, type Result, type VarKey, type Vars } from './engine.ts';

export const CATEGORIES = { purchase: 'Purchase', savings: 'Savings', investment: 'Investment', loan: 'Loan or installment', education: 'Education', travel: 'Travel', housing: 'Housing', emergency: 'Emergency expense', other: 'Something else' } as const;
export type Category = keyof typeof CATEGORIES;
export const PRIORITIES = { safe: 'Keep my money safe', cheap: 'Lowest total cost', soon: 'Get it as soon as possible', light: 'Keep monthly payments small' } as const;
export type Priority = keyof typeof PRIORITIES;

export type Scenario = { id: string; parent: string | null; title: string; note: string; vars: Partial<Vars>; guesses: VarKey[]; made: 'auto' | 'me'; updated?: string };
export type Decision = {
  id: string; title: string; description: string; category: Category; priority: Priority; timeline: number | null;
  source: 'budget' | 'custom'; base: Partial<Vars>; guesses: VarKey[]; scenarios: Scenario[];
  created?: string; updated?: string; chosen?: string | null; applied?: string | null;
};

export const kindOf = (cat: Category) => cat === 'savings' ? 'save' : cat === 'investment' ? 'invest' : 'buy';

// A scenario only stores what makes it different. The rest comes from its parents, then from the decision.
export function resolve(d: Decision, s: Scenario | null): Vars {
  const chain: Partial<Vars>[] = [], seen = new Set<string>();
  for (let x = s; x && !seen.has(x.id); x = d.scenarios.find(y => y.id === x!.parent) ?? null) { seen.add(x.id); chain.unshift(x.vars); }
  return Object.assign({}, DEFAULTS, d.base, ...chain);
}
export function guessesOf(d: Decision, s: Scenario): Set<VarKey> {
  const own: Scenario[] = [], seen = new Set<string>(), g = new Set<VarKey>(d.guesses);
  for (let x: Scenario | null = s; x && !seen.has(x.id); x = d.scenarios.find(y => y.id === x!.parent) ?? null) { seen.add(x.id); own.unshift(x); }
  own.forEach(x => { (Object.keys(x.vars) as VarKey[]).forEach(k => g.delete(k)); x.guesses.forEach(k => g.add(k)); });
  return g;
}
export const descendants = (d: Decision, id: string): string[] => d.scenarios.filter(s => s.parent === id).flatMap(s => [s.id, ...descendants(d, s.id)]);
export const isBuy = (v: Vars) => v.price > 0 || v.upkeep > 0;
// Leaves the purchase, the savings plan and any surprise out: life as it is now
export const nothing = (v: Vars): Vars => ({ ...v, price: 0, upkeep: 0, month: 0, finance: false, lump: 0, put: 0, putMonths: 0, goal: 0, bonus: 0, emergency: 0 });

export function generate(d: Decision, newId: () => string): Scenario[] {
  const v = resolve(d, null), T = d.timeline ?? 0, r2 = (x: number) => Math.round(x * 100) / 100, r100 = (x: number) => Math.round(x / 100) * 100;
  const S = (title: string, note: string, vars: Partial<Vars>, guesses: VarKey[] = []): Scenario => ({ id: newId(), parent: null, title, note, vars, guesses, made: 'auto' });
  const kind = kindOf(d.category);
  if (kind === 'save') {
    const n = T || 6, by: VarKey[] = T ? [] : ['put'], G = v.goal, out = [
      S(`Reach it in ${months(n)}`, 'Set aside the same amount every month until the goal is complete.', { put: Math.ceil(G / n * 100) / 100 }, by),
      S('Take twice as long', 'Set aside half as much each month, so it is easier to keep up.', { put: Math.ceil(G / n / 2 * 100) / 100 }, by),
      S('Spend a little less', 'Cut everyday spending by 10% and add that to your savings.', { spending: r2(v.spending * .9), put: r2(G / n + v.spending * .1) }, ['spending', 'put']),
    ];
    const spare = Math.min(G, Math.max(0, r100(v.money - v.cushion * (v.spending + v.bills + v.debtPay))));
    if (spare > 0) out.push(S('Start with money you have', 'Move what is above your emergency fund target today, then save the rest monthly.', { lump: spare, put: Math.ceil((G - spare) / n * 100) / 100 }, by));
    return out;
  }
  if (kind === 'invest') {
    const X = v.price;                              // for investments, the decision amount is what goes in
    return [
      S('Invest it all now', 'Put the full amount in today.', { price: 0, lump: X }),
      S('Invest half, keep half', 'Put half in today and keep the rest as cash.', { price: 0, lump: r2(X / 2) }, ['lump']),
      S('Invest little by little', 'Spread the amount over 6 equal months.', { price: 0, put: r2(X / 6), putMonths: 6 }, ['put', 'putMonths']),
      S('Keep it as cash', 'Don’t invest. Use this one to see what you gain or risk.', { price: 0 }),
    ];
  }
  const wait = T || 3, wg: VarKey[] = T ? [] : ['month'];
  if (d.category === 'loan') return [
    S(`Pay over ${months(v.term)}`, 'Take the installment as offered.', { finance: true }),
    S('Pay it off faster', 'Half as many payments: bigger ones, but less interest.', { finance: true, term: Math.max(1, Math.round(v.term / 2)) }, ['term']),
    S('Bigger down payment', 'Pay at least half first, so you borrow less.', { finance: true, down: r2(Math.max(v.price / 2, v.down)) }, v.down >= v.price / 2 ? [] : ['down']),
    S(`Save for ${months(wait)} first`, 'Skip the loan, save, then pay in full.', { month: wait }, wg),
  ];
  if (d.category === 'emergency') return [
    S('Pay it now', 'Use the money you have.', {}),
    S('Lower the cost', 'Ask for a discount, assistance or a cheaper option.', { price: r2(v.price * .8) }, ['price']),
    S('Half now, half later', 'Ask to pay the rest over 3 months with no interest.', { finance: true, down: r2(v.price / 2), rate: 0, term: 3 }, ['down', 'rate', 'term']),
    S('Borrow or pay in installments', 'Spread the cost and keep some cash.', { finance: true }),
  ];
  return [
    S(d.category === 'purchase' ? 'Buy it now' : 'Pay for it now', 'Pay the full price today.', {}),
    S(`Save for ${months(wait)} first`, 'Keep your current budget, then pay in full.', { month: wait }, wg),
    S('Choose a cheaper option', 'Pay now, but for something that costs less.', { price: r2(v.price * .7) }, ['price']),
    S('Pay in installments', 'Pay part now and the rest every month.', { finance: true }),
  ];
}

export const GUESS_TEXT: Partial<Record<VarKey, (v: Vars) => string>> = {
  price: v => `The lower price of ${money(v.price)} is an example. Enter a real price when you find one.`,
  month: v => `Waiting ${months(v.month)} is an example, because you didn’t set a timeline.`,
  rate: v => `${v.rate}% interest per month is a placeholder, not a quote. Ask the store or bank for the real rate.`,
  term: v => `${months(v.term)} of payments is an example.`,
  down: v => `A down payment of ${money(v.down)} is an example.`,
  income: v => `Your income of ${money(v.income)} comes from an incomplete month.`,
  debtPay: v => `Your debt payments of ${money(v.debtPay)} come from an incomplete month.`,
  ret: v => `A ${v.ret}% yearly return is only a guess. Nobody can promise it.`,
  spending: v => `This assumes you can bring spending down to ${money(v.spending)} a month.`,
  put: v => `Setting aside ${money(v.put)} a month is a suggested amount.`,
  putMonths: v => `Spreading it over ${months(v.putMonths)} is an example.`,
  lump: v => `Starting with ${money(v.lump)} is a suggested amount.`,
};

export type Story = { summary: string; pros: string[]; cons: string[]; risks: string[]; assumptions: string[]; consider: string[] };
export function explain(d: Decision, s: Scenario, v: Vars, r: Result): Story {
  const base = project(nothing(v), r.horizon)[r.horizon], pros: string[] = [], cons: string[] = [], consider: string[] = [];
  const pot = v.lump > 0 || v.put > 0, when = v.month ? `in month ${v.month}` : 'now';
  if (isBuy(v)) {
    const soon = earliest(v, 0), safe = earliest(v, v.cushion * (v.spending + v.bills + v.debtPay));
    if (!v.finance && r.interest === 0 && v.price > 0) pros.push('No interest and no monthly installment.');
    if (v.month === 0) pros.push('You get it right away.'); else { cons.push(`You wait ${months(v.month)}.`); pros.push(`You have ${months(v.month)} to change your mind or find a better price.`); }
    if (v.finance) {
      if (r.upfront < v.price) pros.push(r.upfront > 0 ? `You pay only ${money(r.upfront)} on day one.` : 'You pay nothing on day one.');
      cons.push(r.interest > 0 ? `Interest adds ${money(r.interest)}, so it costs ${money(r.totalCost)} in total.` : 'You owe money until the last payment.', `${money(r.payment)} is taken from each month for ${months(v.term)}.`);
      consider.push('Ask for the total you will pay in writing, including processing and late fees. They are not counted here.');
    }
    if (r.lowest >= 0) pros.push(`Your money never runs out in the next ${months(r.horizon)}. The lowest point is ${money(r.lowest)}.`);
    if (!v.finance && v.price > 0) cons.push(`It takes ${money(v.price)} from your money at once.`);
    if (v.upkeep > 0) cons.push(`It adds ${money(v.upkeep)} to your costs every month.`);
    if (v.price > 0 && !v.finance && r.lowest < 0) consider.push(soon < 0 ? 'With these numbers you can’t pay it in full within 5 years.' : `The earliest month you could pay in full without running out is ${soon === 0 ? 'now' : 'month ' + soon}.`);
    if (v.price > 0 && safe > 0 && r.cushionMonths < v.cushion) consider.push(`Paying in full and keeping your ${v.cushion}-month emergency fund becomes possible from month ${safe}.`);
  }
  if (pot) {
    if (v.goal > 0 && r.doneMonth >= 0) pros.push(`You reach ${money(v.goal)} ${r.doneMonth ? 'in month ' + r.doneMonth : 'right away'}.`);
    if (v.put > 0) pros.push('You can stop or lower the monthly amount if things change.');
    if (v.put > 0) cons.push(`${money(v.put)} is no longer free each month${v.putMonths ? ` for ${months(v.putMonths)}` : ''}.`);
    if (v.lump > 0) cons.push(`${money(v.lump)} leaves your wallets today.`);
    if (v.ret !== 0) { consider.push('Check fees, taxes and how fast you can take the money out. They are not counted here.'); if (r.end.total > base.total) pros.push(`If the return happens, you end with ${money(r.end.total - base.total)} more than in cash.`); }
  } else if (!isBuy(v)) { pros.push('All your money stays available.'); cons.push('It does not grow.'); }
  if (v.put > 0 && r.monthlyLeft < 0) consider.push('You would have to dip into the money you already have to keep this up.');
  if (r.monthlyLeft >= 0 && r.shareLeft >= .2) pros.push(`${money(r.monthlyLeft)} is still free even in the tightest month.`);
  consider.push('Prices, income and spending are kept the same every month. Real months go up and down.');

  const G = guessesOf(d, s), assumptions = [...G].filter(k => relevant(v, k)).map(k => GUESS_TEXT[k]?.(v)).filter((x): x is string => !!x);
  if (v.emergency > 0) assumptions.push(`An emergency of ${money(v.emergency)} happens in month ${v.onceMonth}.`);
  if (v.bonus > 0) assumptions.push(`You receive ${money(v.bonus)} once, in month ${v.onceMonth}.`);
  if (r.lowest < 0) assumptions.push('Money below zero is shown as a shortage. Interest on borrowing to cover it is not counted.');
  const ends = `After ${months(r.horizon)} you would have ${money(r.end.total)}${r.end.owed > 0 ? ` and still owe ${money(r.end.owed)}` : ''}.`;
  const summary = (isBuy(v) ? (v.finance ? `${r.upfront > 0 ? `You pay ${money(r.upfront)} ${when}, then` : `You get it ${when} and pay`} ${money(r.payment)} a month for ${months(v.term)}. ` : v.price > 0 ? `You pay ${money(v.price)} ${when} and have ${money(r.after)} right after. ` : '') : pot ? (v.lump > 0 ? `You set aside ${money(v.lump)} today${v.put > 0 ? ', and ' : '. '}` : '') + (v.put > 0 ? `${v.lump > 0 ? '' : 'You set aside '}${money(v.put)} a month. ` : '') : 'You leave things as they are. ') + ends;
  return { summary, pros, cons, risks: r.flags.map(f => f.text), assumptions, consider };
}

// Does this number matter for this scenario?
export function relevant(v: Vars, k: VarKey): boolean {
  const g = VARS[k].group;
  if (g === 'money') return true;
  if (g === 'buy') return isBuy(v) && (k !== 'price' || v.price > 0);
  if (g === 'pay') return v.price > 0 && (k === 'finance' || v.finance);
  if (g === 'grow') return (v.lump > 0 || v.put > 0 || v.goal > 0) && (k !== 'goal' || v.goal > 0);
  return k === 'onceMonth' ? v.bonus > 0 || v.emergency > 0 : v[k] as number > 0;
}

export type Item = { s: Scenario; v: Vars; r: Result };
export function evaluateAll(d: Decision, change: (v: Vars) => Vars = v => v): Item[] {
  const list = d.scenarios.map(s => ({ s, v: change(resolve(d, s)) })), h = horizonOf(list.map(x => x.v));
  return list.map(x => ({ ...x, r: evaluate(x.v, h) }));
}

export type Insight = { key: string; title: string; text: string; scenario?: string };
export function insights(d: Decision, items: Item[]): Insight[] {
  if (!items.length) return [];
  const out: Insight[] = [], safe = items.filter(x => x.r.lowest >= 0 && x.r.doneMonth >= 0), pool = safe.length ? safe : items, kind = kindOf(d.category);
  const by = (l: Item[], f: (x: Item) => number) => [...l].sort((a, b) => f(a) - f(b) || a.r.riskScore - b.r.riskScore || b.r.lowest - a.r.lowest)[0];
  const done = (x: Item) => x.r.doneMonth < 0 ? 999 : x.r.doneMonth, never = (x: Item) => x.r.doneMonth < 0 ? 1 : 0;
  // Doing nothing is not an answer to "how soon" or "how cheap"
  const doing = pool.filter(x => isBuy(x.v) || x.v.lump > 0 || x.v.put > 0), act = doing.length ? doing : pool;
  const pick = { safe: () => by(pool, x => -x.r.safest), cheap: () => kind === 'buy' ? by(act, x => x.r.totalCost + x.v.upkeep * 12) : by(act, x => -x.r.end.total), soon: () => by(act, done), light: () => by(act, x => x.r.monthlyImpact + never(x) * 1e9) }[d.priority]();
  const why = { safe: `leaves you strongest at the lowest point, after subtracting what you still owe: ${money(pick.r.safest)}`, cheap: kind === 'buy' ? `has the lowest total cost: ${money(pick.r.totalCost)}` : `leaves you with the most after ${months(pick.r.horizon)}: ${money(pick.r.end.total)}`, soon: pick.r.doneMonth <= 0 ? 'is the soonest: right away' : `is the soonest: month ${pick.r.doneMonth}`, light: `takes the least from each month: ${money(pick.r.monthlyImpact)}` }[d.priority];
  out.push(safe.length
    ? { key: 'match', scenario: pick.s.id, title: 'Best match for your goal', text: `You chose “${PRIORITIES[d.priority]}”. Of the ${safe.length} scenario${safe.length > 1 ? 's' : ''} where your money doesn’t run out, “${pick.s.title}” ${why}.` }
    : { key: 'match', title: 'No scenario works yet', text: `With these numbers your money runs out in every scenario. “${by(items, x => x.r.shortBy).s.title}” comes closest, ${money(by(items, x => x.r.shortBy).r.shortBy)} short. Try waiting longer, a lower price or a smaller amount.` });
  const easy = by(act, x => -x.r.monthlyLeft);
  out.push({ key: 'easy', scenario: easy.s.id, title: 'Least monthly sacrifice', text: `“${easy.s.title}” leaves the most free in your tightest month: ${money(easy.r.monthlyLeft)}.` });
  const risky = by(items, x => -x.r.riskScore - Math.max(0, x.r.shortBy) / 1e9);
  out.push(risky.r.riskScore > 0 ? { key: 'risk', scenario: risky.s.id, title: 'Highest risk', text: `“${risky.s.title}”. ${risky.r.flags[0].text}` } : { key: 'risk', title: 'Highest risk', text: 'None of these scenarios raised a warning with the numbers you gave.' });
  if (safe.length) {
    const h = pick.r.horizon, a = breakingPoint(pick.v, 'income', h), b = breakingPoint(pick.v, 'spending', h), t: string[] = [];
    if (a !== null) t.push(`your income falls by more than ${whole(a)} a month`);
    if (b !== null) t.push(`your spending rises by more than ${whole(b)} a month`);
    const g = [...guessesOf(d, pick.s)].filter(k => relevant(pick.v, k) && GUESS_TEXT[k]).map(k => VARS[k].label.toLowerCase());
    out.push({ key: 'change', scenario: pick.s.id, title: 'What could change this', text: (t.length ? `“${pick.s.title}” stops working if ${t.join(', or if ')}, for the whole ${months(h)}.` : `“${pick.s.title}” holds up even if your spending triples or your income stops for ${months(h)}.`) + (g.length ? ` It also rests on numbers that are still guesses: ${g.join(', ')}.` : '') });
  }
  const v = resolve(d, null), left = v.income - v.spending - v.bills - v.debtPay, need = v.spending + v.bills + v.debtPay, think: string[] = [];
  if (left < 0) think.push(`You already spend ${money(-left)} more than you earn each month, before this decision.`);
  if (need > 0 && v.money / need < v.cushion) think.push(`You have ${(Math.max(0, v.money) / need).toFixed(1)} months of expenses saved now. Your target is ${v.cushion}.`);
  if (v.debtLeft > 0) think.push(`You still owe ${money(v.debtLeft)}${v.debtPay > 0 ? '' : ', and no monthly debt payment is counted here'}.`);
  think.push('Is this a need or a want, and would you still choose it in a month?');
  out.push({ key: 'think', title: 'Before you decide', text: think.join(' ') });
  return out;
}
export const DISCLAIMER = 'These are calculations from the numbers shown, not predictions or professional financial advice.';

// ----- checks used by the server before anything is stored -----
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
export function cleanVars(x: unknown): Partial<Vars> {
  const out: Record<string, number | boolean> = {};
  if (isObj(x)) for (const [k, val] of Object.entries(x)) {
    const f = Object.hasOwn(VARS, k) ? VARS[k as VarKey] : null; if (!f) continue;
    if (f.unit === 'yes') { out[k] = val === true; continue; }
    const n = Number(val); if (typeof val !== 'number' || !Number.isFinite(n) || n > f.max || n < (f.min ?? 0)) throw new Error(`${f.label} must be between ${f.min ?? 0} and ${f.max.toLocaleString('en-PH')}.`);
    out[k] = f.int ? Math.round(n) : n;
  }
  return out as Partial<Vars>;
}
export const cleanKeys = (x: unknown): VarKey[] => Array.isArray(x) ? [...new Set(x)].filter((k): k is VarKey => typeof k === 'string' && Object.hasOwn(VARS, k)) : [];
