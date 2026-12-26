'use client';
import { use, useEffect, useState } from 'react';
import { CATEGORIES, DISCLAIMER, evaluateAll, explain, insights, nothing, PRIORITIES, resolve, type Decision } from '../../../../shared/decisions.ts';
import { money, months, project, VARS, type VarKey } from '../../../../shared/engine.ts';
import { api } from '../../api.ts';
import { Future, SLOTS, slotColor, Timeline } from '../../charts.tsx';
import { Compare } from '../../compare.tsx';
import { changes, Details } from '../../scenario.tsx';
import { Header, Icon, Risk, showVar } from '../../ui.tsx';

const KEYS: VarKey[] = ['money', 'income', 'spending', 'bills', 'debtPay', 'debtLeft', 'cushion'];
export default function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params), [d, setD] = useState<Decision | null>(null), [err, setErr] = useState('');
  useEffect(() => { api('simGet', id).then(x => { document.title = `BeforeYouDo - ${x.title}`; setD(x); }, e => setErr(e.message)); }, [id]);
  if (!d) return <><Header /><main><p className={err ? 'error' : 'muted'}>{err || 'Loading…'}</p></main></>;
  const items = evaluateAll(d), base = resolve(d, null), groups = Array.from({ length: Math.ceil(items.length / 4) }, (_, i) => items.slice(i * 4, i * 4 + 4)), span = Math.max(12, items[0]?.r.horizon ?? 12), chosen = items.find(x => x.s.id === d.chosen);
  return <><Header><button className="btn sm" onClick={() => print()}><Icon n="print" />Save as PDF</button></Header>
    <p className="muted noprint center">In the window that opens, choose “Save as PDF” as the printer.</p>
    <main className="paper"><h1>{d.title}</h1><p className="muted">{CATEGORIES[d.category]} · {PRIORITIES[d.priority]}{d.timeline ? ` · in ${months(d.timeline)}` : ''} · Last changed {new Date(d.updated!).toLocaleDateString('en-PH', { dateStyle: 'long' })}</p>{d.description && <p>{d.description}</p>}
      {chosen && <p className="sum"><b>Decision:</b> {chosen.s.title}{d.applied && `. Added to the budget: ${d.applied}`}</p>}
      <section><h2>Numbers used</h2><p className="muted">{d.source === 'budget' ? 'Taken from Budget Buddy when this was made, and possibly adjusted by you.' : 'A made-up profile, not real records.'}</p><table className="mini"><tbody>{KEYS.map(k => <tr key={k}><th>{VARS[k].label}</th><td>{showVar(k, base[k])}</td></tr>)}{base.price > 0 && <tr><th>Amount of this decision</th><td>{money(base.price)}</td></tr>}{base.goal > 0 && <tr><th>Goal</th><td>{money(base.goal)}</td></tr>}</tbody></table></section>
      <section><h2>What the numbers say</h2>{insights(d, items).map(i => <p key={i.key}><b>{i.title}.</b> {i.text}</p>)}</section>
      {groups.map((g, n) => { const slots = [0, 1, 2, 3].map(i => g[i]?.s.id ?? null); return <section key={n} className="keep"><h2>Comparison{groups.length > 1 && ` ${n + 1} of ${groups.length}`}</h2><Compare items={items} slots={slots} /><h3>Total money over {months(span)}</h3><div className="scroll"><Future paper items={items} slots={slots} baseline={project(nothing(base))} metric="total" span={span} /></div><p className="legend">{g.map((x, i) => <span key={x.s.id}><i style={{ background: slotColor(i, true) }} />{SLOTS[i]} · {x.s.title}</span>)}<span><i style={{ background: '#8a8fa3' }} />If nothing changes</span></p></section>; })}
      {items.map(x => { const parent = items.find(y => y.s.id === x.s.parent); return <section key={x.s.id} className="keep"><h2>{x.s.title} <Risk level={x.r.risk} /></h2>{parent && <p className="muted">Alternate of “{parent.s.title}”: {changes(d, x.s).map(c => `${VARS[c.k].label} ${showVar(c.k, c.from)} → ${showVar(c.k, c.to)}`).join(', ')}</p>}<p>{x.s.note} {explain(d, x.s, x.v, x.r).summary}</p><Timeline v={x} /><Details d={d} item={x} /></section>; })}
      <section><h2>Before you act</h2><p>{DISCLAIMER} Income, spending and prices are kept the same every month. Taxes, inflation, fees and penalties are not counted unless you entered them.</p></section></main></>;
}
