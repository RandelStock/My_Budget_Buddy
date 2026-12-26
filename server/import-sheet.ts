import { backup, db, transaction } from './db.ts';
import { readBudget, writeBudget } from './budget.ts';
import { readXlsx, type Cell } from './xlsx.ts';
import { cents, num, pesos, UserError } from './util.ts';

type Row = Record<string, any>;
const pid = (v: Cell) => parseInt(String(v).replace(/\D/g, ''), 10) || 0;   // "D001" -> 1

// Excel dates carry no time zone. This sheet showed one zone while the script saved midnight in another,
// so a date can appear a day early. `from` = the sheet's zone, `to` = the script's zone.
export function dateReader(from: string, to: string) {
  const parts = (t: number, zone: string) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(t).map(p => [p.type, p.value]));
  const wall = (t: number, zone: string) => { const p = parts(t, zone); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second); };
  return (v: Cell) => {
    if (typeof v !== 'number') { const s = String(v || ''); if (!s) return { d: '', midnight: true }; if (!/^\d{4}-\d\d-\d\d$/.test(s)) throw new UserError(`“${s}” is not a date I can read.`); return { d: s, midnight: true }; }
    const local = Math.round((v - 25569) * 86400) * 1000;
    let t = local; for (let i = 0; i < 3; i++) t += local - wall(t, from);
    const p = parts(t, to);
    return { d: `${p.year}-${p.month}-${p.day}`, midnight: p.hour + p.minute === '0000' };
  };
}
export const ZONES: [string, string][] = [['Asia/Manila', 'Asia/Manila'], ['America/Los_Angeles', 'Asia/Manila']];

export function parseWorkbook(bytes: Uint8Array) {
  const wb = readXlsx(bytes), need = ['Accounts', 'Transactions', 'Savings', 'Debts', 'Bills', 'Budget', 'Settings'];
  const missing = need.filter(n => !wb.has(n)); if (missing.length) throw new UserError(`This doesn’t look like the Budget Buddy workbook. Missing tabs: ${missing.join(', ')}.`);
  // Only the main tabs are read. Tabs like "Accounts - someone", Users and Profile Photos belong to other people or logins and are ignored.
  const rows = (n: string) => (wb.get(n) ?? []).slice(1).filter(r => r[0] !== '' && r[0] !== undefined).map(r => Array.from({ length: 13 }, (_, i) => r[i] ?? ''));
  const T = rows('Transactions'), H = rows('Holdings'), HD = rows('Holidays'), VS = rows('Value Snapshots');

  // These columns are always saved at midnight, so the right pair of time zones is the one where all of them land on midnight.
  const dated = [...T.map(r => r[1]), ...H.map(r => r[5]), ...HD.map(r => r[0]), ...VS.map(r => r[0])].filter(v => typeof v === 'number');
  const zone = ZONES.find(([f, t]) => { const rd = dateReader(f, t); return dated.every(v => rd(v).midnight); });
  if (!zone) throw new UserError('The dates in this file don’t line up with a time zone I know, so they could be a day off. Nothing was imported.');
  const read = dateReader(...zone), date = (v: Cell) => read(v).d;

  const warnings: string[] = [], debts = rows('Debts').map(r => ({ id: pid(r[0]), w: String(r[2]), a: num(r[4]), by: date(r[7]), on: date(r[1]) })), byId = new Map(debts.map(d => [d.id, d]));
  const tx = T.map(r => {
    const t: Row = { id: pid(r[0]), d: date(r[1]), ty: String(r[2]), cat: String(r[3]), ac: String(r[4]), a: num(r[6]), un: /^y/i.test(String(r[9])) ? 1 : 0, nt: String(r[11] || r[10] || '') };
    if (r[5]) t.to = String(r[5]); if (r[7]) t.fee = num(r[7]); if (r[8]) t.l = num(r[8]);
    if (t.ty === 'DebtPay' || t.ty === 'DebtIn') { const d = byId.get(pid(r[12])); if (d) t.cat = d.w; else warnings.push(`${r[0]} (${t.d}) is a debt record that isn’t linked to any debt. It still counts in the wallet, as in your sheet.`); }
    else if (r[12]) t.ref = String(r[12]);
    return t;
  });
  const st = Object.fromEntries(rows('Settings').map(r => [String(r[0]), r[1]])), J = (k: string, f: any) => st[k] === undefined || st[k] === '' ? f : JSON.parse(String(st[k]));
  const names = debts.map(d => d.w); if (new Set(names).size < names.length) warnings.push('Two debts have the same name, so their payments may be counted together.');
  const data = {
    accounts: rows('Accounts').map(r => ({ id: pid(r[0]), t: String(r[1]), n: String(r[3] || r[2]), open: num(r[4]), d: String(r[6]) })), debts, tx,
    sav: rows('Savings').map(r => ({ id: pid(r[0]), d: date(r[1]), a: num(r[2]), g: String(r[3]), ac: String(r[4]) })),
    bills: rows('Bills').map(r => ({ id: pid(r[0]), n: String(r[1]), a: num(r[3]), freq: String(r[4]), dd: date(r[6]), pd: date(r[8]) })),
    budget: Object.fromEntries(rows('Budget').map(r => [String(r[0]), num(r[1])])),
    hold: H.map(r => ({ id: pid(r[0]), n: String(r[1]), src: String(r[2]), est: num(r[3]), sold: r[4] === 'Sold', added: date(r[5]), soldFor: num(r[6]), soldOn: date(r[7]), q: num(r[9]) || 1, eb: num(r[10]) })),
    pay: { daily: num(st.dailyPay), rest: J('restDays', [0]), periods: J('periods', []), deds: J('deductions', []), hol: Object.fromEntries(HD.map(r => [date(r[0]), String(r[1])])) },
    prefs: J('prefs', {}), inc: { sources: J('sources', []), target: num(st.sellTarget), plans: J('plans', {}), hist: J('planHist', []), split: J('split', {}) },
    goals: J('goals', null), recur: J('recur', []), cats: J('cats', null), dpp: J('debtPlans', {}), vlog: J('valLog', []),
    vsnap: Object.fromEntries(VS.map(r => [date(r[0]), JSON.parse(String(r[5]))])),
  };
  // What the sheet itself calculated, used to check the result
  const sheet = {
    balances: new Map(rows('Accounts').filter(r => typeof r[5] === 'number').map(r => [pid(r[0]), cents(r[5])])),
    paid: new Map(rows('Debts').filter(r => typeof r[5] === 'number').map(r => [pid(r[0]), cents(r[5])])),
  };
  return { data, sheet, warnings, zone };
}

const DATA_TABLES = ['transactions', 'accounts', 'savings', 'debts', 'bills', 'budgets', 'holdings', 'holidays', 'value_snapshots', 'settings'];
export const hasRecords = () => (db().prepare('SELECT (SELECT COUNT(*) FROM accounts) + (SELECT COUNT(*) FROM transactions) AS n').get() as Row).n > 0;

// Imports, compares every total with the sheet, and undoes everything if anything differs
export function importWorkbook(bytes: Uint8Array, opts: { replace?: boolean; dryRun?: boolean } = {}) {
  const { data, sheet, warnings, zone } = parseWorkbook(bytes);
  const old = hasRecords();
  if (old && !opts.replace && !opts.dryRun) throw new UserError('This database already has records. To replace them with the workbook, run: npm run import -- <file> --replace');
  const saved = old && !opts.dryRun ? backup('before-import') : '';
  const DRY = Symbol();
  let report!: { counts: [string, number][]; checks: { name: string; sheet: number; app: number }[] };
  try {
    transaction(() => {
      DATA_TABLES.forEach(t => db().exec(`DELETE FROM ${t}`));
      writeBudget(data);
      const now = readBudget(), checks: typeof report.checks = [];
      const add = (name: string, s: number, a: number) => checks.push({ name, sheet: s, app: a });
      now.accounts.forEach(a => { if (sheet.balances.has(a.id)) add(`Wallet ${a.n}`, sheet.balances.get(a.id)!, cents(a.a)); });
      now.debts.forEach(d => { if (sheet.paid.has(d.id)) add(`Paid on debt ${d.w}`, sheet.paid.get(d.id)!, cents(d.paid)); });
      const total = (l: Row[], ty: string) => l.filter(t => t.ty === ty).reduce((s, t) => s + cents(t.a), 0);
      ['Income', 'Expense', 'Transfer', 'DebtPay', 'DebtIn'].forEach(ty => add(`All ${ty}`, total(data.tx, ty), total(now.tx, ty)));
      const counts = (['accounts', 'tx', 'sav', 'debts', 'bills', 'hold'] as const).map(k => { add(`Number of ${k}`, data[k].length * 100, now[k].length * 100); return [k, now[k].length] as [string, number]; });
      report = { counts, checks };
      const bad = checks.filter(c => c.sheet !== c.app);
      if (bad.length) throw new UserError('The totals don’t match your sheet, so nothing was imported:\n' + bad.map(c => `  ${c.name}: sheet ${pesos(c.sheet)}, app ${pesos(c.app)}`).join('\n'));
      if (opts.dryRun) throw DRY;
    });
  } catch (e) { if (e !== DRY) throw e; }
  return { ...report, warnings, zone, backup: saved, replaced: old };
}
