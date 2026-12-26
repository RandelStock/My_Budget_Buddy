'use client';
import { useState } from 'react';
import { evaluate, money, VAR_KEYS, VARS, type VarKey, type Vars } from '../../shared/engine.ts';
import { explain, guessesOf, kindOf, relevant, resolve, type Decision, type Item, type Scenario } from '../../shared/decisions.ts';
import { newId } from './api.ts';
import { Icon, inMonth, Modal, Num, Risk, showVar, Tag } from './ui.tsx';

export const changes = (d: Decision, s: Scenario) => { const p = resolve(d, d.scenarios.find(x => x.id === s.parent) ?? null), v = resolve(d, s); return (Object.keys(s.vars) as VarKey[]).filter(k => v[k] !== p[k]).map(k => ({ k, from: p[k], to: v[k] })); };
const diffText = (n: number) => n === 0 ? 'no change' : `${money(Math.abs(n))} ${n > 0 ? 'more' : 'less'}`;

export function Diff({ d, item, items }: { d: Decision; item: Item; items: Item[] }) {
  const p = items.find(x => x.s.id === item.s.parent); if (!p) return null;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return <div className="diff"><p className="lbl">Compared with “{p.s.title}”</p>
    <ul>{changes(d, item.s).map(c => <li key={c.k}><Tag kind="yours" /> {VARS[c.k].label}: {showVar(c.k, c.from)} → <b>{showVar(c.k, c.to)}</b></li>)}
      <li><Tag kind="calc" /> Lowest point: <b>{diffText(r2(item.r.lowest - p.r.lowest))}</b></li>
      <li><Tag kind="calc" /> Free in the tightest month: <b>{diffText(r2(item.r.monthlyLeft - p.r.monthlyLeft))}</b></li>
      <li><Tag kind="calc" /> Money at the end: <b>{diffText(r2(item.r.end.total - p.r.end.total))}</b></li>
      {item.r.risk !== p.r.risk && <li>Risk: {p.r.risk} → <b>{item.r.risk}</b></li>}</ul></div>;
}

export function Details({ d, item }: { d: Decision; item: Item }) {
  const e = explain(d, item.s, item.v, item.r), B = ({ t, l, i }: { t: string; l: string[]; i: string }) => l.length ? <div><h4><Icon n={i} />{t}</h4><ul>{l.map(x => <li key={x}>{x}</li>)}</ul></div> : null;
  return <div className="details"><B t="Good" i="check_circle" l={e.pros} /><B t="Not so good" i="close" l={e.cons} /><B t="Risks" i="warning" l={e.risks.length ? e.risks : ['No warning with these numbers.']} /><B t="Assumptions" i="help" l={e.assumptions.length ? e.assumptions : ['Only your own numbers were used.']} /><B t="Think about" i="lightbulb" l={e.consider} /></div>;
}

export function Card({ d, item, items, onEdit, onBranch, onDelete }: { d: Decision; item: Item; items: Item[]; onEdit: () => void; onBranch: () => void; onDelete: () => void }) {
  const { s, v, r } = item, e = explain(d, s, v, r), parent = items.find(x => x.s.id === s.parent), [open, setOpen] = useState(false);
  return <article className="card scen"><div className="shead"><h3>{s.title}</h3><Risk level={r.risk} /></div>
    {parent && <p className="lbl"><Icon n="call_split" /> Alternate of “{parent.s.title}”</p>}
    <p className="muted">{s.note}</p><p>{e.summary}</p>
    <dl className="stats"><div><dt>Needed at once</dt><dd>{money(r.upfront)}</dd></div><div><dt>Money you start with</dt><dd>{money(v.money)}</dd></div><div><dt>Lowest point</dt><dd className={r.lowest < 0 ? 'neg' : ''}>{money(r.lowest)}</dd></div><div><dt>Free each month, tightest</dt><dd className={r.monthlyLeft < 0 ? 'neg' : ''}>{money(r.monthlyLeft)}</dd></div>
      <div><dt>{v.goal > 0 ? 'Goal reached' : 'You have it'}</dt><dd>{v.goal > 0 || v.price > 0 || v.upkeep > 0 ? inMonth(r.doneMonth) : '—'}</dd></div><div><dt>Money after {r.horizon} months</dt><dd className={r.end.total < 0 ? 'neg' : ''}>{money(r.end.total)}</dd></div></dl>
    {open && <Details d={d} item={item} />}
    <div className="actions"><button className="btn ghost sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide details' : 'Pros, cons and risks'}</button><button className="btn ghost sm" onClick={onBranch}><Icon n="call_split" />What if…</button><button className="iconbtn" aria-label={`Edit ${s.title}`} onClick={onEdit}><Icon n="edit" /></button><button className="iconbtn" aria-label={`Delete ${s.title}`} onClick={onDelete}><Icon n="delete" /></button></div></article>;
}

type Quick = [string, (v: Vars) => Partial<Vars>];
const QUICK: Quick[] = [['Income drops ₱5,000', v => ({ income: Math.max(0, v.income - 5000) })], ['Expenses rise ₱3,000', v => ({ spending: v.spending + 3000 })], ['I receive ₱10,000', () => ({ bonus: 10000, onceMonth: 1 })], ['A ₱10,000 emergency', () => ({ emergency: 10000, onceMonth: 1 })], ['Wait 3 months longer', v => ({ month: Math.min(60, v.month + 3) })]];
const GROUPS: [string, (typeof VARS)[VarKey]['group']][] = [['Your money', 'money'], ['What you pay for', 'buy'], ['Installments or loan', 'pay'], ['Setting money aside', 'grow'], ['A surprise', 'once']];

export type EditMode = { mode: 'new' } | { mode: 'edit' | 'branch'; id: string; start?: Partial<Vars> };
export function Editor({ d, edit, onSave, onClose }: { d: Decision; edit: EditMode; onSave: (s: Scenario) => void; onClose: () => void }) {
  const src = edit.mode === 'new' ? null : d.scenarios.find(s => s.id === edit.id)!, parent = edit.mode === 'edit' ? d.scenarios.find(s => s.id === src!.parent) ?? null : src;
  const from = resolve(d, parent), kind = kindOf(d.category), isNew = edit.mode === 'new';
  const [v, setV] = useState<Vars>({ ...resolve(d, src), ...(isNew && kind === 'invest' ? { price: 0, lump: from.price } : {}), ...(edit.mode === 'branch' ? edit.start : {}) });
  const [title, setTitle] = useState(edit.mode === 'edit' ? src!.title : ''), [note, setNote] = useState(edit.mode === 'edit' ? src!.note : ''), [quick, setQuick] = useState(''), [touched, setTouched] = useState<VarKey[]>([]);
  const set = (x: Partial<Vars>) => { setV(o => ({ ...o, ...x })); setTouched(t => [...new Set([...t, ...Object.keys(x) as VarKey[]])]); };
  const diff = VAR_KEYS.filter(k => v[k] !== from[k]), r = evaluate(v), old = evaluate(from), guess = edit.mode === 'edit' ? guessesOf(d, src!) : new Set<VarKey>();
  const auto = diff.length ? diff.map(k => k === 'bonus' ? `Receive ${money(v.bonus)}` : k === 'emergency' ? `${money(v.emergency)} emergency` : k === 'onceMonth' ? '' : `${VARS[k].label} ${showVar(k, v[k])}`).filter(Boolean).slice(0, 2).join(', ') : '';
  const save = () => onSave({
    id: edit.mode === 'edit' ? src!.id : newId(), parent: parent?.id ?? null, title: title.trim() || auto || 'My scenario', note: note.trim(), made: edit.mode === 'edit' ? src!.made : 'me',
    vars: Object.fromEntries(diff.map(k => [k, v[k]])), guesses: edit.mode === 'edit' ? src!.guesses.filter(k => !touched.includes(k) && diff.includes(k)) : [],
  });
  return <Modal title={edit.mode === 'branch' ? `What if… for “${src!.title}”` : isNew ? 'New scenario' : 'Edit scenario'} onClose={onClose}>
    {edit.mode === 'branch' && <><p className="muted">Change anything. The original stays as it is, and you will see the difference.</p><div className="chips">{QUICK.filter(([t]) => kind === 'buy' || !t.startsWith('Wait')).map(([t, f]) => <button key={t} className={`chip ${quick === t ? 'on' : ''}`} aria-pressed={quick === t} onClick={() => { const x = f(from); setV({ ...from, ...x }); setQuick(t); setTitle(t); }}>{t}</button>)}</div></>}
    <label className="field">Title<input value={title} maxLength={120} placeholder={auto || 'For example: Buy a second-hand one'} onChange={e => setTitle(e.target.value)} /></label>
    <label className="field">Description<textarea rows={2} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
    {GROUPS.filter(([, g]) => !(g === 'pay' && !(v.price > 0)) && !(g === 'grow' && kind === 'buy' && !relevant(v, 'lump') && !isNew)).map(([t, g]) => { const ks = VAR_KEYS.filter(k => VARS[k].group === g && !(g === 'pay' && k !== 'finance' && !v.finance)); return <details key={g} className="vgroup" open={(isNew ? g === 'buy' || g === 'pay' : ks.some(k => diff.includes(k))) || (kind !== 'buy' && g === 'grow')}><summary>{t}{ks.some(k => diff.includes(k)) && <span className="tag yours">Changed</span>}</summary>
      <div className="vars">{ks.map(k => { const f = VARS[k]; return f.unit === 'yes' ? <label key={k} className="check"><input type="checkbox" checked={!!v[k]} onChange={e => set({ [k]: e.target.checked })} />{f.label}</label> : <label key={k} className={`field ${diff.includes(k) ? 'changed' : ''}`}><span>{f.label} {guess.has(k) && !touched.includes(k) && <Tag kind="guess" />}</span><Num k={k} value={v[k] as number} onChange={n => set({ [k]: n })} /><small>{diff.includes(k) && parent ? `Was ${showVar(k, from[k])}` : f.help ?? ''}</small></label>; })}</div></details>; })}
    <div className="preview" aria-live="polite"><Risk level={r.risk} /> Lowest point <b className={r.lowest < 0 ? 'neg' : ''}>{money(r.lowest)}</b>{parent && diff.length > 0 && <span className="muted"> (was {money(old.lowest)})</span>} · Free each month <b className={r.monthlyLeft < 0 ? 'neg' : ''}>{money(r.monthlyLeft)}</b></div>
    <div className="actions"><button className="btn" disabled={edit.mode === 'branch' && !diff.length} onClick={save}>{edit.mode === 'edit' ? 'Save changes' : edit.mode === 'branch' ? 'Create alternate reality' : 'Add scenario'}</button><button className="btn ghost" onClick={onClose}>Cancel</button></div>
  </Modal>;
}

export function Tree({ d, items, selected, onSelect, onBranch }: { d: Decision; items: Item[]; selected: string; onSelect: (id: string) => void; onBranch: (id: string) => void }) {
  const Node = ({ x }: { x: Item }) => { const kids = items.filter(y => y.s.parent === x.s.id); return <li><div className={`node ${x.r.risk} ${selected === x.s.id ? 'on' : ''}`}><button aria-pressed={selected === x.s.id} onClick={() => onSelect(x.s.id)}><b>{x.s.title}</b><span>{x.s.parent ? changes(d, x.s).slice(0, 2).map(c => `${VARS[c.k].label} ${showVar(c.k, c.to)}`).join(' · ') || 'Same numbers' : `Lowest ${money(x.r.lowest)}`}</span><Risk level={x.r.risk} /></button><button className="iconbtn" aria-label={`Create an alternate of ${x.s.title}`} title="What if…" onClick={() => onBranch(x.s.id)}><Icon n="call_split" /></button></div>{kids.length > 0 && <ul>{kids.map(k => <Node key={k.s.id} x={k} />)}</ul>}</li>; };
  return <div className="scroll tree"><div className="node rootnode"><Icon n="flag" /><b>{d.title}</b></div><ul>{items.filter(x => !x.s.parent).map(x => <Node key={x.s.id} x={x} />)}</ul></div>;
}
