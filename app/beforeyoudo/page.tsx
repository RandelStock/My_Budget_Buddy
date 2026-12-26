'use client';
import { useEffect, useState } from 'react';
import { CATEGORIES } from '../../shared/decisions.ts';
import { money } from '../../shared/engine.ts';
import { api } from './api.ts';
import { CAT_ICON, Confirm, Header, Icon, Risk, when } from './ui.tsx';

type Data = { ctx: Awaited<ReturnType<typeof api<'simContext'>>>; sims: Awaited<ReturnType<typeof api<'simList'>>> };
export default function Home() {
  const [data, setData] = useState<Data | null>(null), [err, setErr] = useState(''), [del, setDel] = useState<{ id: string; title: string } | null>(null);
  const load = () => Promise.all([api('simContext'), api('simList')]).then(([ctx, sims]) => setData({ ctx, sims }), e => setErr(e.message));
  useEffect(() => { load(); }, []);
  const f = data?.ctx.facts, out = f ? f.spending.value + f.bills.value + f.debtPay.value : 0, left = f ? Math.round((f.income.value - out) * 100) / 100 : 0;
  const notes = data && f ? [
    ...(f.income.value > 0 || out > 0 ? [left >= 0 ? `About ${money(left)} is left each month after spending, bills and debts.` : `You spend about ${money(-left)} more than your regular income each month.`] : ['Add records in Budget Buddy to see your numbers here.']),
    ...(out > 0 ? [`Your wallets would cover about ${(Math.max(0, f.wallets.value) / out).toFixed(1)} months of expenses.`] : []),
    ...(data.ctx.top[0] ? [`Your biggest spending is ${data.ctx.top[0].name}: about ${money(data.ctx.top[0].perMonth)} a month.`] : []), ...data.ctx.notes] : [];
  return <><Header /><main>
    <section className="welcome"><div><h1>Every decision creates a different future.</h1><p>Know Your Numbers. Explore Your Options. Decide Before You Do.</p><a className="btn big" href="/beforeyoudo/new"><Icon n="add" />New simulation</a></div></section>
    {err && <p className="error" role="alert">{err}</p>}
    {!data ? !err && <p className="muted">Reading your budget…</p> : <>
      <section className="tiles" aria-label="Your numbers">{([['Available balance', f!.wallets], ['Saved for goals', f!.saved], ['Monthly income', f!.income], ['Monthly expenses', { value: Math.round(out * 100) / 100, how: 'Spending, bills and debt payments' }]] as const).map(([t, x]) => <div className="card tile" key={t}><span>{t}</span><b className={x.value < 0 ? 'neg' : ''}>{money(x.value)}</b><small>{x.how}</small></div>)}</section>
      <div className="cols"><section className="card"><h2>Your simulations</h2>{data.sims.list.length ? <ul className="list">{data.sims.list.map(s => <li key={s.id}><a href={`/beforeyoudo/${s.id}`}><Icon n={CAT_ICON[s.category]} /><span><b>{s.title}</b><small>{CATEGORIES[s.category]} · {s.count} scenario{s.count === 1 ? '' : 's'} · {when(s.updated)}</small><small>{s.chosen ? `You chose: ${s.chosen}` : s.best ? `Best match: ${s.best}` : s.count ? 'No scenario works yet' : 'Not finished'}</small></span>{s.risk && <Risk level={s.risk} />}</a><button className="iconbtn" aria-label={`Delete ${s.title}`} onClick={() => setDel(s)}><Icon n="delete" /></button></li>)}</ul> : <p className="muted">Nothing here yet. Start with something you are thinking about, like a new phone, a trip or a loan.</p>}</section>
        <div><section className="card"><h2>What I notice</h2><ul className="notes">{notes.map(n => <li key={n}>{n}</li>)}</ul></section>
          <section className="card"><h2>Latest alternate realities</h2>{data.sims.branches.length ? <ul className="list">{data.sims.branches.map(b => <li key={b.decision + b.id}><a href={`/beforeyoudo/${b.decision}#4`}><Icon n="call_split" /><span><b>{b.title}</b><small>{b.decisionTitle} · from “{b.parent}”</small><small>{b.diff === 0 ? 'Ends with the same money' : `Ends with ${money(Math.round(Math.abs(b.diff) * 100) / 100)} ${b.diff > 0 ? 'more' : 'less'}`}</small></span></a></li>)}</ul> : <p className="muted">When you try a “What if…” on a scenario, it appears here.</p>}</section></div></div></>}
    <p className="foot"><Icon n="lock" /> Simulations are kept apart from your real records and never change them.</p></main>
    {del && <Confirm title="Delete this simulation?" text={`“${del.title}” and all its scenarios will be removed. Your real budget is not affected.`} yes="Delete" onYes={() => api('simDelete', del.id).then(load, e => setErr(e.message))} onClose={() => setDel(null)} />}</>;
}
