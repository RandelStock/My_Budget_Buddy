import { CATEGORIES, cleanKeys, cleanVars, evaluateAll, insights, kindOf, PRIORITIES, resolve, type Category, type Decision, type Priority, type Scenario } from '../shared/decisions.ts';
import type { Result } from '../shared/engine.ts';
import { auth } from './auth.ts';
import { getVer, readBudget, writeBudget } from './budget.ts';
import { budgetContext } from './context.ts';
import { db, transaction } from './db.ts';
import { cents, isDate, localDate, num, str, UserError } from './util.ts';

type Row = Record<string, any>;
// What the screens show before you change them (see start() in budget.js)
const GOALS0 = [{ id: 31, n: 'Emergency fund', t: 3000, ic: '🛟', by: '' }], CATS0 = ['Food', 'Gas', 'Necessities', 'Bills', 'Transport', 'Health', 'Wants/Fun', 'Purchases', 'School', 'Other'];
const ID = /^[a-z0-9-]{6,40}$/i, MAX_SCENARIOS = 60;

export function simContext(token: unknown) { auth(token); return budgetContext(); }

function read(id: string): Decision | null {
  const r = db().prepare('SELECT * FROM decisions WHERE id = ?').get(id) as Row | undefined;
  if (!r) return null;
  const sc = db().prepare('SELECT * FROM scenarios WHERE decision_id = ? ORDER BY position').all(id) as Row[];
  return {
    id: r.id, title: r.title, description: r.description, category: r.category, priority: r.priority, timeline: r.timeline, source: r.source,
    base: JSON.parse(r.base), guesses: JSON.parse(r.guesses), chosen: r.chosen, applied: r.applied, created: r.created_at, updated: r.updated_at,
    scenarios: sc.map(s => ({ id: s.id, parent: s.parent_id, title: s.title, note: s.note, vars: JSON.parse(s.vars), guesses: JSON.parse(s.guesses), made: s.made, updated: s.updated_at })),
  };
}
const must = (id: unknown) => { const d = read(String(id)); if (!d) throw new UserError('That simulation no longer exists.'); return d; };

export function simList(token: unknown) {
  auth(token);
  const list = (db().prepare('SELECT * FROM decisions ORDER BY updated_at DESC').all() as Row[]).map(r => {
    const ins = JSON.parse(r.insights) as { key: string; scenario?: string }[], best = ins.find(i => i.key === 'match')?.scenario;
    const sc = db().prepare('SELECT id, title, result FROM scenarios WHERE decision_id = ? ORDER BY position').all(r.id) as Row[], b = sc.find(s => s.id === best);
    return { id: r.id as string, title: r.title as string, category: r.category as Category, updated: r.updated_at as string, count: sc.length, best: (b?.title ?? null) as string | null, risk: b ? (JSON.parse(b.result) as Result).risk : null, chosen: (sc.find(s => s.id === r.chosen)?.title ?? null) as string | null };
  });
  const branches = (db().prepare(`SELECT s.id, s.title, s.updated_at AS updated, s.decision_id AS decision, d.title AS decisionTitle, p.title AS parent, s.result, p.result AS parentResult
    FROM scenarios s JOIN decisions d ON d.id = s.decision_id JOIN scenarios p ON p.decision_id = s.decision_id AND p.id = s.parent_id ORDER BY s.updated_at DESC LIMIT 6`).all() as Row[])
    .map(({ result, parentResult, ...b }) => ({ ...b, diff: (JSON.parse(result) as Result).end.total - (JSON.parse(parentResult) as Result).end.total })) as { id: string; title: string; updated: string; decision: string; decisionTitle: string; parent: string; diff: number }[];
  return { list, branches };
}

export function simGet(token: unknown, id: unknown) { auth(token); return must(id); }

function clean(x: unknown): Decision {
  const d = (x && typeof x === 'object' ? x : {}) as Row, title = str(d.title, 120).trim();
  if (!ID.test(String(d.id))) throw new UserError('That simulation can’t be saved.');
  if (!title) throw new UserError('Give your decision a title first.');
  if (!Object.hasOwn(CATEGORIES, String(d.category)) || !Object.hasOwn(PRIORITIES, String(d.priority))) throw new UserError('Choose a category and what matters most.');
  if (!Array.isArray(d.scenarios) || d.scenarios.length > MAX_SCENARIOS) throw new UserError(`A simulation can have up to ${MAX_SCENARIOS} scenarios.`);
  const seen = new Set<string>(), vars = (v: unknown) => { try { return cleanVars(v); } catch (e) { throw new UserError((e as Error).message); } };
  const scenarios: Scenario[] = d.scenarios.map((s: Row) => {
    const parent = s?.parent == null ? null : String(s.parent);
    // Parents come first, so a loop is impossible
    if (!ID.test(String(s?.id)) || seen.has(s.id) || (parent && !seen.has(parent))) throw new UserError('These scenarios don’t fit together. Please refresh the page.');
    seen.add(s.id);
    return { id: s.id, parent, title: str(s.title, 120).trim() || 'Untitled scenario', note: str(s.note, 1000), vars: vars(s.vars), guesses: cleanKeys(s.guesses), made: s.made === 'me' ? 'me' : 'auto' };
  });
  const t = d.timeline == null ? null : Math.min(60, Math.max(1, Math.round(num(d.timeline)))) || null;
  const out: Decision = { id: d.id, title, description: str(d.description, 4000), category: d.category as Category, priority: d.priority as Priority, timeline: t, source: d.source === 'custom' ? 'custom' : 'budget', base: vars(d.base), guesses: cleanKeys(d.guesses), scenarios, chosen: seen.has(d.chosen) ? d.chosen : null };
  const b = resolve(out, null);
  if (kindOf(out.category) === 'save' ? !(b.goal > 0) : !(b.price > 0 || (b.upkeep > 0 && kindOf(out.category) === 'buy'))) throw new UserError('Enter the amount first.');
  return out;
}

// Saves the whole simulation. The server calculates the stored results itself.
export function simSave(token: unknown, x: unknown, seenUpdate: unknown) {
  auth(token);
  const d = clean(x), items = evaluateAll(d), ins = insights(d, items), now = new Date().toISOString(), q = db();
  return transaction(() => {
    const old = read(d.id);
    if (old && old.updated !== seenUpdate) throw new UserError('CONFLICT: This simulation was changed in another tab. Refresh the page to see the newest version.');
    if (!old && seenUpdate) throw new UserError('That simulation no longer exists.');
    q.prepare(`INSERT INTO decisions (id, title, description, category, priority, timeline, source, base, guesses, insights, chosen, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description, category=excluded.category, priority=excluded.priority, timeline=excluded.timeline, source=excluded.source, base=excluded.base, guesses=excluded.guesses, insights=excluded.insights, chosen=excluded.chosen, updated_at=excluded.updated_at`)
      .run(d.id, d.title, d.description, d.category, d.priority, d.timeline, d.source, JSON.stringify(d.base), JSON.stringify(d.guesses), JSON.stringify(ins), d.chosen ?? null, now, now);
    const was = new Map(old?.scenarios.map(s => [s.id, s]));
    q.prepare('DELETE FROM scenarios WHERE decision_id = ?').run(d.id);
    items.forEach(({ s, r }, i) => {
      const o = was.get(s.id), same = o && JSON.stringify([o.title, o.note, o.vars]) === JSON.stringify([s.title, s.note, s.vars]);
      q.prepare('INSERT INTO scenarios VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(d.id, s.id, s.parent, i, s.title, s.note, s.made, JSON.stringify(s.vars), JSON.stringify(s.guesses), JSON.stringify(r), same ? o.updated! : now);
    });
    return { updated: now };
  });
}

export function simDelete(token: unknown, id: unknown) { auth(token); return db().prepare('DELETE FROM decisions WHERE id = ?').run(String(id)).changes > 0; }

export function simApplyOptions(token: unknown) {
  auth(token);
  const b = readBudget();
  return { ver: getVer(token), today: localDate(), accounts: b.accounts.map(a => ({ name: a.n, balance: a.a })), categories: [...new Set<string>([...(Array.isArray(b.cats) ? b.cats : CATS0), 'Other'])].filter(c => typeof c === 'string'), goals: ((b.goals ?? GOALS0) as Row[]).map(g => String(g.n)) };
}

// The only place where BeforeYouDo touches real records. It runs after you confirm, and adds exactly one thing.
export function simApply(token: unknown, id: unknown, scenario: unknown, what: unknown, ver: unknown) {
  auth(token);
  const w = (what && typeof what === 'object' ? what : {}) as Row;
  return transaction(() => {
    const d = must(id), s = d.scenarios.find(x => x.id === scenario), b = readBudget(), amount = cents(w.amount) / 100;
    if (!s) throw new UserError('That scenario no longer exists.');
    if (d.applied) throw new UserError('This decision was already added to your budget.');
    if (String(ver) !== getVer(token)) throw new UserError('Your budget changed a moment ago. Please check the details again.');
    if (!(amount > 0) || amount > 1e9) throw new UserError('Enter an amount above zero.');
    let applied: string;
    if (w.type === 'expense') {
      const a = b.accounts.find(x => x.n === w.account);
      if (!a) throw new UserError('Choose a wallet.');
      if (!isDate(w.date) || w.date > localDate()) throw new UserError('Choose a date that is not in the future.');
      if (cents(a.a) < cents(amount)) throw new UserError(`${a.n} doesn’t have enough money for that.`);
      const next = Math.max(100, ...b.tx.map(t => t.id)) + 1, category = str(w.category, 80) || 'Other';
      writeBudget({ tx: [...b.tx, { id: next, d: w.date, ty: 'Expense', cat: category, ac: a.n, a: amount, un: 0, nt: str(w.name, 200) || d.title }] });
      applied = `Expense of ₱${amount.toLocaleString('en-PH')} from ${a.n}, ${w.date}`;
    } else if (w.type === 'goal') {
      const n = str(w.name, 60).trim(), goals = (b.goals ?? GOALS0) as Row[];
      if (!n) throw new UserError('Name the goal.');
      if (goals.some(g => String(g.n).toLowerCase() === n.toLowerCase())) throw new UserError('You already have a goal with that name.');
      if (w.by && !isDate(w.by)) throw new UserError('Choose a date for the goal.');
      const { pay, prefs, inc } = b;
      writeBudget({ pay, prefs, inc, goals: [...goals, { id: Math.max(100, ...goals.map(g => num(g.id))) + 1, n, t: amount, by: w.by || '', ic: '🎯' }] });
      applied = `Savings goal “${n}” of ₱${amount.toLocaleString('en-PH')}`;
    } else throw new UserError('Choose what to add.');
    const now = new Date().toISOString();
    db().prepare('UPDATE decisions SET chosen = ?, applied = ?, updated_at = ? WHERE id = ?').run(s.id, applied, now, d.id);
    return { applied, updated: now };
  });
}
