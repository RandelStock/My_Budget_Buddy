import { auth } from './auth.ts';
import { backup, db, transaction } from './db.ts';
import { cents, isDate, localDate, num, pesos, shortDate, str, UserError } from './util.ts';

type Row = Record<string, any>;
const all = (sql: string) => db().prepare(sql).all() as Row[];
const COLORS = ['t-sky', 't-mint', 't-lav', 't-butter'];
const version = () => (db().prepare("SELECT value FROM meta WHERE key = 'version'").get() as Row | undefined)?.value ?? '0';

export function getVer(token: unknown) { auth(token); return version(); }

// Everything the screens need, in the shape they already use
export function getData(token: unknown) {
  const me = auth(token);
  return { ...readBudget(), me: { u: me.username, name: me.name }, ver: version() };
}

export function readBudget() {
  const month = localDate().slice(0, 7);
  const debts: Row[] = all('SELECT d.*, p.paid FROM debts d JOIN debt_payments p USING (id) ORDER BY position').map(d => ({ id: d.id, w: d.lender, a: pesos(d.amount), paid: pesos(d.paid), by: d.due_on }));
  const byId = new Map(debts.map(d => [d.id, d]));
  const tx = all('SELECT * FROM transactions ORDER BY position').map(r => {
    const t: Row = { id: r.id, d: r.date, ty: r.type, cat: r.category, ac: r.account, a: pesos(r.amount), un: r.unplanned, nt: r.note };
    if (r.to_account) t.to = r.to_account;
    if (r.fee) t.fee = pesos(r.fee);
    if (r.liters) t.l = r.liters;
    const d = r.debt_id != null && byId.get(r.debt_id);
    if (d) { t.cat = d.w; if (r.type === 'DebtIn') d.tx = t.id; } else if (r.ref) t.ref = r.ref;
    return t;
  });
  const s: Record<string, any> = Object.fromEntries(all('SELECT * FROM settings').map(r => [r.key, JSON.parse(r.value)]));
  return {
    accounts: all('SELECT a.*, b.balance FROM accounts a JOIN account_balances b USING (id) ORDER BY position').map((a, i) => ({ id: a.id, t: a.type, n: a.name, open: pesos(a.opening), a: pesos(a.balance), d: a.number, c: COLORS[i % 4] })),
    tx, debts,
    sav: all('SELECT * FROM savings ORDER BY position').map(r => ({ id: r.id, d: r.date, a: pesos(r.amount), g: r.goal, ac: r.account })),
    bills: all('SELECT * FROM bills ORDER BY position').map(b => ({ id: b.id, n: b.name, a: pesos(b.amount), freq: b.frequency, due: shortDate(b.due_on), paid: b.paid_on.startsWith(month), dd: b.due_on, pd: b.paid_on })),
    budget: Object.fromEntries(all('SELECT * FROM budgets ORDER BY position').map(b => [b.category, pesos(b.monthly_limit)])),
    pay: { daily: num(s.dailyPay), rest: s.restDays ?? null, periods: s.periods ?? null, deds: s.deductions ?? null, hol: Object.fromEntries(all('SELECT * FROM holidays ORDER BY date').map(h => [h.date, h.note])) },
    prefs: s.prefs ?? {},
    hold: all('SELECT * FROM holdings ORDER BY position').map(h => ({ id: h.id, n: h.name, src: h.source, est: pesos(h.estimate), sold: !!h.sold, added: h.added_on, soldFor: pesos(h.sold_for), soldOn: h.sold_on, q: h.quantity || 1, eb: h.elvebred })),
    inc: { sources: s.sources ?? null, target: s.sellTarget ?? null, plans: s.plans ?? {}, hist: s.planHist ?? [], split: s.split ?? null },
    goals: s.goals ?? null, recur: s.recur ?? [], cats: s.cats ?? null, dpp: s.debtPlans ?? {}, vlog: s.valLog ?? [],
    vsnap: Object.fromEntries(all('SELECT * FROM value_snapshots ORDER BY date').map(v => [v.date, JSON.parse(v.data)])),
  };
}

const ids = (items: Row[]) => {
  if (!Array.isArray(items)) throw new UserError('That data could not be read. Nothing was saved.');
  const seen = new Set<number>();
  items.forEach(x => { if (!Number.isSafeInteger(x?.id) || seen.has(x.id)) throw new UserError('Two records share a number. Nothing was saved. Please refresh the page.'); seen.add(x.id); });
  return seen;
};
const day = (v: unknown, what: string) => { if (!isDate(v)) throw new UserError(`${what} has a date I can’t read. Nothing was saved.`); return v; };
const dayOr = (v: unknown, what: string) => v ? day(v, what) : '';

// Makes a table match the list the screen sent: adds, updates, and removes what is gone
function sync(table: string, items: Row[], cols: (x: Row) => Record<string, string | number | null>) {
  const keep = ids(items), d = db();
  const del = d.prepare(`DELETE FROM ${table} WHERE id = ?`);
  (d.prepare(`SELECT id FROM ${table}`).all() as Row[]).forEach(r => { if (!keep.has(r.id)) del.run(r.id); });
  items.forEach((x, i) => {
    const o = { id: x.id, position: i, ...cols(x) }, k = Object.keys(o);
    d.prepare(`INSERT INTO ${table} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${k.slice(1).map(c => `${c} = excluded.${c}`).join(',')}`).run(...Object.values(o));
  });
}

// Keeps the last 14 payday plans and up to 30 extra-money plans
function prunePlans(p: Row = {}) {
  const K = Object.keys(p), x = K.filter(k => k[0] === 'x').sort((a, b) => String(p[b].x?.d).localeCompare(String(p[a].x?.d))).slice(0, 30);
  return Object.fromEntries([...K.filter(k => k[0] !== 'x').sort().slice(-14), ...x].map(k => [k, p[k]]));
}

export function saveAll(token: unknown, d: Row, ver: unknown) {
  auth(token);
  if (!d || typeof d !== 'object') throw new UserError('Nothing to save.');
  try { backup(); } catch (e) { console.warn('Daily backup failed:', (e as Error).message); }
  return transaction(() => {
    if (ver != null && String(ver) !== version()) throw new UserError('CONFLICT: Your budget was changed on another device.');
    return { ver: writeBudget(d) };
  });
}

// Writes only the sections that were sent. Call it inside a transaction.
export function writeBudget(d: Row) {
  const q = db();
  if (d.accounts) sync('accounts', d.accounts, a => ({ type: str(a.t), name: str(a.n), opening: cents(a.open), number: str(a.d) }));
  if (d.debts) {
    const was = new Map(all('SELECT id, borrowed_on FROM debts').map(r => [r.id, r.borrowed_on]));
    sync('debts', d.debts, x => ({ lender: str(x.w), amount: cents(x.a), borrowed_on: was.get(x.id) ?? (isDate(x.on) ? x.on : localDate()), due_on: dayOr(x.by, 'A debt') }));
  }
  if (d.sav) sync('savings', d.sav, s => ({ date: day(s.d, 'A savings entry'), amount: cents(s.a), goal: str(s.g), account: str(s.ac) }));
  if (d.tx) {
    const debtOf = new Map(all('SELECT id, lender FROM debts').map(r => [r.lender, r.id]));
    sync('transactions', d.tx, t => {
      const debt = t.ty === 'DebtPay' || t.ty === 'DebtIn';
      if (!['Income', 'Expense', 'Transfer', 'DebtPay', 'DebtIn'].includes(t.ty)) throw new UserError('A record has an unknown type. Nothing was saved.');
      return { date: day(t.d, 'A record'), type: t.ty, category: str(t.cat), account: str(t.ac), to_account: str(t.to), amount: cents(t.a), fee: cents(t.fee), liters: num(t.l), unplanned: t.un ? 1 : 0, note: str(t.nt, 2000), ref: debt ? '' : str(t.ref), debt_id: debt ? debtOf.get(t.cat) ?? null : null };
    });
  }
  if (d.bills) sync('bills', d.bills, b => ({ name: str(b.n), amount: cents(b.a), frequency: str(b.freq) || 'Monthly', due_on: dayOr(b.dd, 'A bill'), paid_on: dayOr(b.pd, 'A bill') }));
  if (d.budget) {
    q.exec('DELETE FROM budgets');
    Object.entries(d.budget).forEach(([c, v], i) => q.prepare('INSERT INTO budgets VALUES (?, ?, ?)').run(str(c), i, cents(v)));
  }
  if (d.hold) sync('holdings', d.hold, h => ({ name: str(h.n), source: str(h.src), estimate: cents(h.est), sold: h.sold ? 1 : 0, added_on: day(h.added || localDate(), 'A holding'), sold_for: h.sold ? cents(h.soldFor) : 0, sold_on: h.sold ? dayOr(h.soldOn, 'A holding') : '', quantity: Math.max(1, num(h.q) || 1), elvebred: num(h.eb) }));
  if (d.pay && d.prefs && d.inc) {   // settings are always sent together
    const p = d.pay, c = d.inc;
    const set: Row = { dailyPay: num(p.daily), restDays: p.rest ?? [0], periods: p.periods ?? [], deductions: p.deds ?? [], prefs: d.prefs, sources: c.sources ?? [], sellTarget: num(c.target), plans: prunePlans(c.plans), planHist: (c.hist ?? []).slice(0, 40), split: c.split ?? {}, goals: d.goals, recur: d.recur?.map((x: Row) => ({ ...x, done: (x.done ?? []).slice(-60) })), cats: d.cats, debtPlans: d.dpp, valLog: d.vlog?.slice(-365) };
    Object.entries(set).forEach(([k, v]) => { if (v !== undefined) q.prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); });
    q.exec('DELETE FROM holidays');
    Object.entries(p.hol ?? {}).forEach(([k, v]) => q.prepare('INSERT INTO holidays VALUES (?, ?)').run(day(k, 'A no-pay day'), str(v)));
  }
  if (d.vsnap) {
    q.exec('DELETE FROM value_snapshots');
    Object.keys(d.vsnap).filter(isDate).sort().slice(-365).forEach(k => q.prepare('INSERT INTO value_snapshots VALUES (?, ?)').run(k, JSON.stringify(d.vsnap[k])));
  }
  const v = String(Math.max(Date.now(), num(version()) + 1));
  q.prepare("INSERT INTO meta VALUES ('version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(v);
  return v;
}

export function getPhotos(token: unknown) { auth(token); return Object.fromEntries(all('SELECT * FROM photos').map(r => [r.kind, r.data])); }
export function savePhoto(token: unknown, kind: unknown, data: unknown) {
  auth(token);
  const v = String(data || '');
  if (kind !== 'p' && kind !== 'c') throw new UserError('Unknown photo type.');
  if (v && !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v)) throw new UserError('That picture can’t be used. Try a JPG or PNG.');
  if (v.length > 180_000) throw new UserError('That picture is too big. Try a smaller one.');
  if (v) db().prepare('INSERT INTO photos VALUES (?, ?) ON CONFLICT(kind) DO UPDATE SET data = excluded.data').run(kind, v);
  else db().prepare('DELETE FROM photos WHERE kind = ?').run(kind);
  return true;
}
