'use client';
import { money, type Vars } from '../../shared/engine.ts';
import { Icon } from './ui.tsx';

// Temporary changes on top of every scenario. null means "leave it as it is".
export type WhatIf = { income: number; spending: number; money: number; price: number; emergency: number; down: number | null; rate: number | null; term: number | null };
export const NO_CHANGE: WhatIf = { income: 0, spending: 0, money: 0, price: 0, emergency: 0, down: null, rate: null, term: null };
export const active = (w: WhatIf) => JSON.stringify(w) !== JSON.stringify(NO_CHANGE);
export const applyWhatIf = (w: WhatIf) => (v: Vars): Vars => {
  const r2 = (n: number) => Math.round(n * 100) / 100, o = { ...v, income: Math.max(0, r2(v.income + w.income)), spending: Math.max(0, r2(v.spending + w.spending)), money: r2(v.money + w.money) };
  if (w.price && v.price > 0) o.price = r2(v.price * (1 + w.price / 100));
  if (w.emergency) o.emergency = v.emergency + w.emergency;
  if (v.finance) { if (w.down !== null) o.down = Math.min(w.down, o.price); if (w.rate !== null) o.rate = w.rate; if (w.term !== null) o.term = w.term; }
  return o;
};

export function Sliders({ w, set, base, financed, selected }: { w: WhatIf; set: (w: WhatIf) => void; base: Vars; financed: Vars | null; selected: { before: Vars; after: Vars } }) {
  const top = (n: number, least: number) => Math.max(least, Math.ceil(n / 1000) * 1000), I = top(base.income, 10000), S = top(base.spending, 10000), M = top(Math.max(Math.abs(base.money), base.price), 20000), E = top(Math.max(base.price, base.money), 20000);
  const sign = (n: number) => n === 0 ? 'as it is' : `${n > 0 ? '+' : '−'}${money(Math.abs(n))}`;
  const R = ({ k, label, min, max, step, show, value }: { k: keyof WhatIf; label: string; min: number; max: number; step: number; show: string; value: number }) => <label className={`slide ${w[k] ? 'changed' : ''}`}><span>{label}<b>{show}</b></span><input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} onChange={e => set({ ...w, [k]: Number(e.target.value) })} /></label>;
  const { before, after } = selected;
  return <div className="sliders">
    {R({ k: 'income', label: 'Monthly income', min: -I, max: I, step: 500, value: w.income, show: w.income ? `${sign(w.income)} = ${money(after.income)}` : sign(0) })}
    {R({ k: 'spending', label: 'Monthly spending', min: -S, max: S, step: 500, value: w.spending, show: w.spending ? `${sign(w.spending)} = ${money(after.spending)}` : sign(0) })}
    {R({ k: 'money', label: 'Money you have now', min: -M, max: M, step: 500, value: w.money, show: w.money ? `${sign(w.money)} = ${money(after.money)}` : sign(0) })}
    {before.price > 0 && R({ k: 'price', label: 'Price', min: -50, max: 50, step: 1, value: w.price, show: w.price ? `${w.price > 0 ? '+' : '−'}${Math.abs(w.price)}% = ${money(after.price)}` : sign(0) })}
    {R({ k: 'emergency', label: 'Emergency expense next month', min: 0, max: E, step: 500, value: w.emergency, show: w.emergency ? money(w.emergency) : 'none' })}
    {financed && <><p className="lbl"><Icon n="credit_card" /> Installment scenarios only</p>
      {R({ k: 'down', label: 'Down payment', min: 0, max: top(financed.price, 1000), step: 500, value: w.down ?? financed.down, show: w.down === null ? 'as it is' : money(w.down) })}
      {R({ k: 'rate', label: 'Interest per month', min: 0, max: 10, step: .1, value: w.rate ?? financed.rate, show: w.rate === null ? 'as it is' : `${w.rate}%` })}
      {R({ k: 'term', label: 'Monthly payments', min: 1, max: Math.max(60, financed.term), step: 1, value: w.term ?? financed.term, show: w.term === null ? 'as it is' : String(w.term) })}</>}
  </div>;
}
