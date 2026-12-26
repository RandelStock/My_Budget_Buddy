'use client';
import { useEffect, useState } from 'react';
import type { Decision, Item } from '../../shared/decisions.ts';
import { money } from '../../shared/engine.ts';
import { api } from './api.ts';
import { Modal, Num } from './ui.tsx';

// Adds one real record, only after you check it and press the button
export function AddToBudget({ d, item, onClose, onDone }: { d: Decision; item: Item; onClose: () => void; onDone: (r: { applied: string; updated: string }) => void }) {
  const { v, r } = item, payNow = v.price > 0 && v.month === 0 && r.upfront > 0, [o, setO] = useState<Awaited<ReturnType<typeof api<'simApplyOptions'>>> | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [type, setType] = useState<'expense' | 'goal'>(payNow ? 'expense' : 'goal'), [name, setName] = useState(d.title.slice(0, 60)), [amount, setAmount] = useState(payNow ? r.upfront : v.goal || v.price || v.lump || v.put * v.putMonths), [account, setAccount] = useState(''), [category, setCategory] = useState('Purchases'), [date, setDate] = useState(''), [by, setBy] = useState('');
  const load = () => api('simApplyOptions').then(x => { setO(x); setDate(p => p || x.today); setAccount(p => p || x.accounts[0]?.name || ''); setCategory(p => x.categories.includes(p) ? p : 'Other'); const m = v.month || r.doneMonth; if (m > 0) { const [Y, M, D] = x.today.split('-').map(Number), last = new Date(Y, M - 1 + m + 1, 0).getDate(), t = new Date(Y, M - 1 + m, Math.min(D, last)); setBy(p => p || `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`); } }, e => setErr(e.message));
  useEffect(() => { load(); }, []);
  const go = async () => { setBusy(true); setErr(''); try { onDone(await api('simApply', d.id, item.s.id, type === 'expense' ? { type, name, amount, account, category, date } : { type, name, amount, by }, o!.ver)); } catch (e) { setErr((e as Error).message); load(); } setBusy(false); };
  const bal = o?.accounts.find(a => a.name === account)?.balance;
  return <Modal title="Add this to your real budget?" onClose={onClose}>
    <p className="muted">This is the only step that changes your real records. It adds one {type === 'expense' ? 'expense' : 'savings goal'} and nothing else.</p>
    <div className="chips">{([['expense', 'I paid for it'], ['goal', 'Save for it']] as const).map(([k, t]) => <button key={k} className={`chip ${type === k ? 'on' : ''}`} aria-pressed={type === k} onClick={() => setType(k)}>{t}</button>)}</div>
    {!o ? <p>{err || 'Loading…'}</p> : <><label className="field">{type === 'expense' ? 'Note' : 'Goal name'}<input value={name} maxLength={60} onChange={e => setName(e.target.value)} /></label>
      <label className="field">Amount<Num k="price" value={amount} onChange={setAmount} />{type === 'expense' && v.finance && <small>This is the down payment. Record each installment in Budget Buddy when you pay it.</small>}</label>
      {type === 'expense' ? <div className="two"><label className="field">Wallet<select value={account} onChange={e => setAccount(e.target.value)}>{o.accounts.map(a => <option key={a.name}>{a.name}</option>)}</select>{bal !== undefined && <small>Has {money(bal)}</small>}</label><label className="field">Category<select value={category} onChange={e => setCategory(e.target.value)}>{o.categories.map(c => <option key={c}>{c}</option>)}</select></label><label className="field">Date<input type="date" max={o.today} value={date} onChange={e => setDate(e.target.value)} /></label></div>
        : <label className="field">Target date (optional)<input type="date" value={by} onChange={e => setBy(e.target.value)} /></label>}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="actions"><button className="btn" disabled={busy || !(amount > 0)} onClick={go}>{type === 'expense' ? `Add ${money(amount)} expense` : 'Add savings goal'}</button><button className="btn ghost" onClick={onClose}>Cancel</button></div></>}
  </Modal>;
}
