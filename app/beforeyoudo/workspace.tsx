'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, descendants, DISCLAIMER, evaluateAll, generate, insights, kindOf, nothing, PRIORITIES, resolve, type Category, type Decision, type Priority, type Scenario } from '../../shared/decisions.ts';
import { money, months, project, VARS, type VarKey, type Vars } from '../../shared/engine.ts';
import { api, newId } from './api.ts';
import { Future, HORIZONS, METRICS, SLOTS, slotColor, Timeline, useSlots, type Metric } from './charts.tsx';
import { Compare } from './compare.tsx';
import { AddToBudget } from './finish.tsx';
import { Card, Details, Diff, Editor, Tree, type EditMode } from './scenario.tsx';
import { CAT_ICON, Confirm, Header, Icon, Num, Risk, Tag } from './ui.tsx';
import { active, applyWhatIf, NO_CHANGE, Sliders, type WhatIf } from './whatif.tsx';

const STEPS = ['Describe', 'Your numbers', 'Scenarios', 'Explore', 'Compare', 'Insights', 'Finish'];
type Ctx = Awaited<ReturnType<typeof api<'simContext'>>>;
const MONEY: [VarKey, keyof Ctx['facts']][] = [['money', 'wallets'], ['income', 'income'], ['spending', 'spending'], ['bills', 'bills'], ['debtPay', 'debtPay'], ['debtLeft', 'debtLeft']];
const blank = (): Decision => ({ id: newId(), title: '', description: '', category: 'purchase', priority: 'safe', timeline: null, source: 'budget', base: { rate: 3, term: 12, ret: 4, cushion: 3 }, guesses: ['rate', 'term', 'ret'], scenarios: [], chosen: null });
const fromBudget = (d: Decision, c: Ctx): Decision => ({ ...d, source: 'budget', base: { ...d.base, ...Object.fromEntries(MONEY.map(([k, f]) => [k, c.facts[f].value])) }, guesses: [...d.guesses.filter(k => !MONEY.some(m => m[0] === k)), ...MONEY.filter(([k, f]) => (k === 'income' || k === 'debtPay') && c.facts[f].guess).map(m => m[0])] });

export function Workspace({ id }: { id: string }) {
  const [d, setD] = useState<Decision | null>(null), [ctx, setCtx] = useState<Ctx | null>(null), [step, setStep] = useState(1), [err, setErr] = useState(''), [status, setStatus] = useState('');
  const [edit, setEdit] = useState<EditMode | null>(null), [ask, setAsk] = useState<{ title: string; text: string; yes: string; run: () => void } | null>(null), [adding, setAdding] = useState(false);
  const [sel, setSel] = useState(''), [w, setW] = useState<WhatIf>(NO_CHANGE), [metric, setMetric] = useState<Metric>('total'), [span, setSpan] = useState(12), [full, setFull] = useState('');
  const seen = useRef<string | null>(null), saved = useRef(''), latest = useRef<Decision | null>(null), queue = useRef<Promise<unknown>>(Promise.resolve()), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  latest.current = d;

  const key = (x: Decision) => { const { updated, created, applied, scenarios, ...rest } = x; return JSON.stringify([rest, scenarios.map(({ updated: _, ...s }) => s)]); };
  useEffect(() => {
    (async () => {
      try {
        const c = await api('simContext'); setCtx(c);
        if (id === 'new') setD(fromBudget(blank(), c));
        else { const x = await api('simGet', id); seen.current = x.updated!; saved.current = key(x); setD(x); setStep(Number(location.hash.slice(1)) || (x.scenarios.length ? 4 : 3)); }
      } catch (e) { setErr((e as Error).message); }
    })();
  }, [id]);

  // Saves one after the other, so an older version can never land on top of a newer one
  const save = () => { clearTimeout(timer.current); return queue.current = queue.current.then(async () => {
    const x = latest.current; if (!x || key(x) === saved.current) return true;
    const k = key(x); setStatus('Saving…');
    try { const r = await api('simSave', x, seen.current); seen.current = r.updated; saved.current = k; setStatus('Saved'); setErr(''); if (location.pathname.endsWith('/new')) history.replaceState(null, '', `/beforeyoudo/${x.id}${location.hash}`); return true; }
    catch (e) { setStatus('Not saved'); setErr((e as Error).message.replace(/^CONFLICT: /, '')); return false; }
  }); };
  const dirty = d ? key(d) !== saved.current : false, stored = !!seen.current;
  useEffect(() => { if (dirty && stored) { timer.current = setTimeout(save, 700); return () => clearTimeout(timer.current); } });
  useEffect(() => { const f = (e: BeforeUnloadEvent) => { if (latest.current && seen.current && key(latest.current) !== saved.current) e.preventDefault(); }; addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, []);

  const plain = useMemo(() => d ? evaluateAll(d) : [], [d]), items = useMemo(() => d && active(w) ? evaluateAll(d, applyWhatIf(w)) : plain, [d, w, plain]);
  const { slots, toggle } = useSlots(items.map(x => x.s.id));
  if (!d) return <><Header /><main>{err ? <p className="error" role="alert">{err} <a href="/beforeyoudo">Back to your simulations</a></p> : <p className="muted">Loading…</p>}</main></>;

  const kind = kindOf(d.category), amountKey: VarKey = kind === 'save' ? 'goal' : 'price', base = resolve(d, null), left = Math.round((base.income - base.spending - base.bills - base.debtPay) * 100) / 100;
  const up = (x: Partial<Decision>) => setD(o => ({ ...o!, ...x })), setBase = (k: VarKey, v: number | boolean) => setD(o => ({ ...o!, base: { ...o!.base, [k]: v }, guesses: o!.guesses.filter(g => g !== k) }));
  const ready = d.title.trim() && ((base[amountKey] as number) > 0 || (kind === 'buy' && base.upkeep > 0)), can = (n: number) => n === 1 || (n === 2 && !!ready) || (n === 3 && !!ready && stored) || (n > 3 && !!ready && d.scenarios.length > 0);
  const go = (n: number) => { setStep(n); history.replaceState(null, '', '#' + n); scrollTo({ top: 0 }); };
  const next = async () => {
    if (step === 2) { if (!d.scenarios.length) { const x = { ...d, scenarios: generate(d, newId) }; latest.current = x; setD(x); } if (!await save()) return; }
    go(step + 1);
  };
  const setCategory = (c: Category) => {
    const k: VarKey = kindOf(c) === 'save' ? 'goal' : 'price', run = () => setD(o => { const b: Partial<Vars> = { ...o!.base }, a = b[amountKey] as number | undefined; delete b.goal; delete b.price; if (a) (b as Record<string, number>)[k] = a; return { ...o!, category: c, base: b, scenarios: [], chosen: null }; });
    if (c === d.category) return; d.scenarios.length ? setAsk({ title: 'Change the category?', text: 'Scenarios depend on the category, so the ones you have, with their alternates, will be removed. New ones are made in step 3.', yes: 'Change and remove', run }) : run();
  };
  const again = () => { const run = () => setD(o => ({ ...o!, scenarios: generate(o!, newId), chosen: null })); d.scenarios.length ? setAsk({ title: 'Start scenarios over?', text: `This removes all ${d.scenarios.length} scenarios, including your own and their alternates, and makes new ones from steps 1 and 2.`, yes: 'Start over', run }) : run(); };
  const put = (s: Scenario) => { setD(o => { const at = o!.scenarios.findIndex(x => x.id === s.id); return { ...o!, scenarios: at < 0 ? [...o!.scenarios, s] : o!.scenarios.map(x => x.id === s.id ? s : x) }; }); setSel(s.id); setEdit(null); setW(NO_CHANGE); };
  const remove = (s: Scenario) => { const gone = [s.id, ...descendants(d, s.id)]; setAsk({ title: 'Delete this scenario?', text: gone.length > 1 ? `“${s.title}” and its ${gone.length - 1} alternate${gone.length > 2 ? 's' : ''} will be removed.` : `“${s.title}” will be removed.`, yes: 'Delete', run: () => setD(o => ({ ...o!, scenarios: o!.scenarios.filter(x => !gone.includes(x.id)), chosen: gone.includes(o!.chosen ?? '') ? null : o!.chosen })) }); };

  const cur = items.find(x => x.s.id === sel) ?? items[0], before = cur && plain.find(x => x.s.id === cur.s.id)!, chosen = plain.find(x => x.s.id === d.chosen);
  const keep = () => { const x: Partial<Vars> = {}; (Object.keys(cur.v) as VarKey[]).forEach(k => { if (cur.v[k] !== before.v[k]) (x as Record<string, unknown>)[k] = cur.v[k]; }); setEdit({ mode: 'branch', id: cur.s.id, start: x }); };
  const pick = <div className="chips pick" role="group" aria-label="Scenarios to show, up to 4">{items.map(x => { const i = slots.indexOf(x.s.id); return <button key={x.s.id} className={`chip ${i >= 0 ? 'on' : ''}`} aria-pressed={i >= 0} disabled={i < 0 && slots.every(Boolean)} title={i < 0 && slots.every(Boolean) ? 'Turn one off first. Up to 4 fit.' : ''} onClick={() => toggle(x.s.id)}>{i >= 0 && <i style={{ background: slotColor(i) }}>{SLOTS[i]}</i>}{x.s.title}</button>; })}</div>;
  const F = ({ k, label }: { k: VarKey; label?: string }) => <label className="field" key={k}><span>{label ?? VARS[k].label} {d.guesses.includes(k) && <Tag kind="guess" />}</span><Num k={k} value={base[k] as number} onChange={n => setBase(k, n)} /></label>;

  return <><Header><span className="status" role="status">{status}</span></Header><main>
    <nav className="steps" aria-label="Steps"><ol>{STEPS.map((t, i) => <li key={t}><button disabled={!can(i + 1)} aria-current={step === i + 1 ? 'step' : undefined} onClick={() => go(i + 1)}><i>{i + 1}</i>{t}</button></li>)}</ol></nav>
    {err && <p className="error" role="alert">{err} {stored && dirty && <button className="link" onClick={save}>Try again</button>}</p>}

    {step === 1 && <section className="card narrow"><h1>What are you thinking about?</h1>
      <label className="field">Your decision<input autoFocus value={d.title} maxLength={120} placeholder="For example: Buy a laptop worth ₱60,000" onChange={e => up({ title: e.target.value })} onBlur={() => { const m = d.title.match(/(?:₱|php|p)\s?(\d[\d,]*(?:\.\d+)?)(k\b)?/i); if (m && !base[amountKey]) setBase(amountKey, Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1)); }} /></label>
      <label className="field">Tell me more (optional)<textarea rows={3} maxLength={4000} value={d.description} placeholder="Why now? What are you unsure about?" onChange={e => up({ description: e.target.value })} /></label>
      <fieldset><legend>Category</legend><div className="chips">{(Object.keys(CATEGORIES) as Category[]).map(c => <button key={c} className={`chip ${d.category === c ? 'on' : ''}`} aria-pressed={d.category === c} onClick={() => setCategory(c)}><Icon n={CAT_ICON[c]} />{CATEGORIES[c]}</button>)}</div></fieldset>
      <div className="two">{F({ k: amountKey, label: kind === 'save' ? 'How much do you want to save?' : kind === 'invest' ? 'How much would you invest?' : 'How much does it cost?' })}
        <label className="field"><span>When? (optional)</span><select value={d.timeline ?? ''} onChange={e => up({ timeline: Number(e.target.value) || null })}><option value="">Not sure</option>{[1, 2, 3, 4, 5, 6, 9, 12, 18, 24, 36, 48, 60].map(n => <option key={n} value={n}>In {months(n)}</option>)}</select>{d.scenarios.length > 0 && <small>To use a new timeline, start scenarios over in step 3.</small>}</label>
        {kind === 'buy' && F({ k: 'upkeep', label: 'Monthly cost after (optional)' })}{kind === 'invest' && F({ k: 'ret' })}</div>
      {kind === 'buy' && <details className="vgroup" open={d.category === 'loan'}><summary>Installment or loan offer</summary><p className="muted">Used by the scenarios that pay monthly. Replace the guesses with the real offer when you have it.</p><div className="two">{F({ k: 'down' })}{F({ k: 'rate' })}{F({ k: 'term' })}</div><label className="check"><input type="checkbox" checked={base.addon} onChange={e => setBase('addon', e.target.checked)} />{VARS.addon.label}</label></details>}
      <fieldset><legend>What matters most to you?</legend><div className="chips">{(Object.keys(PRIORITIES) as Priority[]).map(p => <button key={p} className={`chip ${d.priority === p ? 'on' : ''}`} aria-pressed={d.priority === p} onClick={() => up({ priority: p })}>{p === 'cheap' && kind !== 'buy' ? 'End with the most money' : PRIORITIES[p]}</button>)}</div></fieldset></section>}

    {step === 2 && <div className="cols"><section className="card"><h1>Is this your situation?</h1>
      <div className="chips"><button className={`chip ${d.source === 'budget' ? 'on' : ''}`} aria-pressed={d.source === 'budget'} onClick={() => ctx && setD(fromBudget(d, ctx))}>Use my Budget Buddy</button><button className={`chip ${d.source === 'custom' ? 'on' : ''}`} aria-pressed={d.source === 'custom'} onClick={() => d.source !== 'custom' && setD({ ...d, source: 'custom', base: { ...d.base, ...Object.fromEntries(MONEY.map(([k]) => [k, 0])) }, guesses: d.guesses.filter(k => !MONEY.some(m => m[0] === k)) })}>Use a made-up profile</button></div>
      <p className="muted">{d.source === 'budget' ? 'These come from your records. You can change them here without changing your budget.' : 'Enter any numbers. Nothing is taken from your records.'}</p>
      <div className="facts">{MONEY.map(([k, f]) => { const fact = ctx?.facts[f], same = d.source === 'budget' && fact && base[k] === fact.value; return <label key={k} className="field"><span>{VARS[k].label}</span><Num k={k} value={base[k] as number} onChange={n => setBase(k, n)} /><small>{same ? <>{fact.how}{fact.guess && <> <Tag kind="guess" /></>}</> : d.source === 'budget' && fact ? <>Changed. Your budget says {money(fact.value)}.</> : VARS[k].help ?? ''}</small></label>; })}
        <label className="field"><span>{VARS.cushion.label}</span><Num k="cushion" value={base.cushion} onChange={n => setBase('cushion', n)} /><small>{VARS.cushion.help}</small></label></div>
      {d.source === 'budget' && ctx && <div className="actions">{ctx.facts.saved.value > 0 && base.money === ctx.facts.wallets.value && <button className="btn ghost sm" onClick={() => setBase('money', Math.round((base.money + ctx.facts.saved.value) * 100) / 100)}>Also count {money(ctx.facts.saved.value)} saved for goals</button>}{MONEY.some(([k, f]) => base[k] !== ctx.facts[f].value) && <button className="btn ghost sm" onClick={() => setD(fromBudget(d, ctx))}>Use today’s numbers from my budget</button>}</div>}
      <p className={`sum ${left < 0 ? 'bad' : ''}`}><Tag kind="calc" /> {left >= 0 ? <>You have <b>{money(left)}</b> left each month.</> : <>You spend <b>{money(-left)}</b> more than you earn each month. Every scenario will get worse over time.</>}</p></section>
      {ctx && d.source === 'budget' && <section className="card"><h2>From your records</h2>{ctx.notes.length > 0 && <ul className="notes">{ctx.notes.map(n => <li key={n}>{n}</li>)}</ul>}
        {ctx.top.length > 0 && <><h3>Where your money goes</h3><table className="mini"><tbody>{ctx.top.map(t => <tr key={t.name}><th>{t.name}</th><td>{money(t.perMonth)} a month</td></tr>)}</tbody></table></>}
        {ctx.budgets.length > 0 && <><h3>Your budget limits</h3><table className="mini"><tbody>{ctx.budgets.map(t => <tr key={t.name}><th>{t.name}</th><td>{money(t.perMonth)} of {money(t.limit)}{t.perMonth > t.limit && ' · over'}</td></tr>)}</tbody></table></>}
        {ctx.goals.length > 0 && <><h3>Your savings goals</h3><table className="mini"><tbody>{ctx.goals.map(t => <tr key={t.name}><th>{t.name}</th><td>{money(t.saved)} of {money(t.target)}</td></tr>)}</tbody></table></>}</section>}</div>}

    {step === 3 && <section><div className="hrow"><div><h1>Your possible futures</h1><p className="muted">Made from your numbers with fixed rules. Edit them, or add your own.</p></div><div className="actions"><button className="btn sm" onClick={() => setEdit({ mode: 'new' })}><Icon n="add" />Add my own</button><button className="btn ghost sm" onClick={again}>{d.scenarios.length ? 'Start over' : 'Make scenarios'}</button></div></div>
      <div className="cards">{plain.map(x => <Card key={x.s.id} d={d} item={x} items={plain} onEdit={() => setEdit({ mode: 'edit', id: x.s.id })} onBranch={() => setEdit({ mode: 'branch', id: x.s.id })} onDelete={() => remove(x.s)} />)}</div></section>}

    {step === 4 && cur && <section><h1>Explore different futures</h1>
      <div className="card"><h2>Decision tree</h2><p className="muted">Tap a scenario to look at it. Use <Icon n="call_split" /> to create an alternate reality.</p><Tree d={d} items={items} selected={cur.s.id} onSelect={setSel} onBranch={x => setEdit({ mode: 'branch', id: x })} /></div>
      <div className="explore"><div className="card"><h2>What if…</h2><p className="muted">Move a slider. Every scenario is recalculated.</p>
        <Sliders w={w} set={setW} base={base} financed={plain.find(x => x.v.finance)?.v ?? null} selected={{ before: before.v, after: cur.v }} />
        {active(w) && <div className="actions"><button className="btn sm" onClick={keep}><Icon n="call_split" />Keep for “{cur.s.title}”</button><button className="btn ghost sm" onClick={() => setW(NO_CHANGE)}>Reset</button></div>}</div>
        <div className="card"><div className="hrow"><div className="seg" role="group" aria-label="What to show">{(Object.keys(METRICS) as Metric[]).map(m => <button key={m} aria-pressed={metric === m} onClick={() => setMetric(m)}>{METRICS[m][0]}</button>)}</div><div className="seg" role="group" aria-label="How far ahead">{HORIZONS.map(([m, t]) => <button key={m} aria-pressed={span === m} onClick={() => setSpan(m)}>{t}</button>)}</div></div>
          {active(w) && <p className="banner"><Icon n="tune" /> Showing your slider changes. They are not saved.</p>}
          <Future items={items} slots={slots} baseline={project(nothing(applyWhatIf({ ...w, emergency: 0 })(base)))} metric={metric} span={span} />{pick}<p className="lbl">The dotted grey line is what happens if you change nothing.</p></div></div>
      <div className="card"><div className="shead"><h2>{cur.s.title}</h2><Risk level={cur.r.risk} /></div>{active(w) && <p>Lowest point: {money(before.r.lowest)} → <b className={cur.r.lowest < 0 ? 'neg' : ''}>{money(cur.r.lowest)}</b>. Free in the tightest month: {money(before.r.monthlyLeft)} → <b className={cur.r.monthlyLeft < 0 ? 'neg' : ''}>{money(cur.r.monthlyLeft)}</b>.</p>}
        <Diff d={d} item={plain.find(x => x.s.id === cur.s.id)!} items={plain} /><h3>Timeline <Tag kind="calc" /></h3><Timeline v={cur} /><Details d={d} item={cur} />
        <div className="actions"><button className="btn ghost sm" onClick={() => setEdit({ mode: 'edit', id: cur.s.id })}><Icon n="edit" />Edit</button><button className="btn ghost sm" onClick={() => setEdit({ mode: 'branch', id: cur.s.id })}><Icon n="call_split" />What if…</button><button className="btn ghost sm" onClick={() => remove(cur.s)}><Icon n="delete" />Delete</button></div></div></section>}

    {step === 5 && <section><h1>Compare outcomes</h1><div className="card"><p className="muted">Choose up to 4.</p>{pick}<Compare items={plain} slots={slots} /></div></section>}

    {step === 6 && <section><h1>What the numbers say</h1><p className="muted">You said what matters most is “{PRIORITIES[d.priority]}”. You can change that in step 1.</p><div className="cards">{insights(d, plain).map(i => <article key={i.key} className={`card ins ins-${i.key}`}><h2><Icon n={{ match: 'flag', easy: 'savings', risk: 'warning', change: 'tune', think: 'lightbulb' }[i.key] ?? 'insights'} />{i.title}</h2><p>{i.text}</p>{i.scenario && <button className="btn ghost sm" onClick={() => { setSel(i.scenario!); setFull(full === i.key ? '' : i.key); }}>{full === i.key ? 'Hide' : 'Show why'}</button>}{full === i.key && i.scenario && <Details d={d} item={plain.find(x => x.s.id === i.scenario)!} />}</article>)}</div><p className="foot">{DISCLAIMER}</p></section>}

    {step === 7 && <section className="card narrow"><h1>Your decision</h1><p>Your simulation is saved by itself. Have you decided?</p>
      <div className="options" role="radiogroup" aria-label="Your choice">{[null, ...plain].map(x => <label key={x?.s.id ?? 'none'} className={(d.chosen ?? null) === (x?.s.id ?? null) ? 'on' : ''}><input type="radio" name="chosen" disabled={!!d.applied} checked={(d.chosen ?? null) === (x?.s.id ?? null)} onChange={() => up({ chosen: x?.s.id ?? null })} />{x?.s.title ?? 'Not yet, I’m still thinking'}{x && <Risk level={x.r.risk} />}</label>)}</div>
      {d.applied ? <p className="sum"><Icon n="check_circle" /> Added to your budget: {d.applied}</p> : chosen && <div className="actions"><button className="btn ghost" onClick={async () => { if (await save()) setAdding(true); }}><Icon n="add" />Add it to my real budget…</button></div>}
      <div className="actions"><button className="btn" onClick={async () => { if (await save()) location.href = `/beforeyoudo/${d.id}/report`; }}><Icon n="print" />Open report (PDF)</button><a className="btn ghost" href="/beforeyoudo">All simulations</a></div><p className="foot">{DISCLAIMER}</p></section>}

    <div className="bottom">{step > 1 ? <button className="btn ghost" onClick={() => go(step - 1)}><Icon n="arrow_back" />Back</button> : <a className="btn ghost" href="/beforeyoudo">Cancel</a>}{step < 7 && <button className="btn" disabled={step === 1 ? !ready : step === 3 && !d.scenarios.length} onClick={next}>{step === 2 && !d.scenarios.length ? 'Create scenarios' : 'Next: ' + STEPS[step]}<Icon n="arrow_forward" /></button>}</div></main>
    {edit && <Editor key={JSON.stringify(edit)} d={d} edit={edit} onSave={put} onClose={() => setEdit(null)} />}
    {ask && <Confirm {...ask} onYes={ask.run} onClose={() => setAsk(null)} />}
    {adding && chosen && <AddToBudget d={d} item={chosen} onClose={() => setAdding(false)} onDone={r => { seen.current = r.updated; setD({ ...d, applied: r.applied }); setAdding(false); }} />}</>;
}
